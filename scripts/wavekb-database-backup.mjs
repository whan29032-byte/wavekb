import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { accessSync, constants, createReadStream, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { pipeline } from "node:stream/promises";

const REF = "odmtxwlnlvwldrjttyqu";
const BEFORE = "202611270005";
const BACKUPS = "/var/backups/wavekb-database";
const KEY_DIR = "/var/lib/wavekb-database-backup";
const ARCHIVE_KEY = `${KEY_DIR}/backup.agekey`;
const VERIFY_SQL = "select public.wavekb_schema_version() where to_regclass('public.profiles') is not null and to_regclass('public.mentor_orders') is not null and to_regclass('public.membership_orders') is not null";
const SHA = /^[a-f0-9]{40}$/;
const IMAGE = /^(?:docker\.io\/)?supabase\/postgres@sha256:[a-f0-9]{64}$/;
const AGE_RECIPIENT = /^age1[a-z0-9]+$/;
const DOCKER = ["--host=unix:///var/run/docker.sock"];

export function productionBackupConnection(raw, caPath) {
  const invalid = () => new Error("invalid production backup connection");
  let url;
  try { url = new URL(raw); } catch { throw invalid(); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || url.pathname !== "/postgres" || (url.port && url.port !== "5432") || !url.password) throw invalid();
  const direct = url.hostname === `db.${REF}.supabase.co` && url.username === "postgres";
  const viaPooler = /^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) && url.username === `postgres.${REF}`;
  if (!direct && !viaPooler) throw invalid();
  let password;
  try { password = decodeURIComponent(url.password); } catch { throw invalid(); }
  if (/[\x00\r\n]/.test(password)) throw invalid();
  return { PGHOST: url.hostname, PGPORT: "5432", PGUSER: url.username, PGPASSWORD: password, PGDATABASE: "postgres",
    PGSSLMODE: "verify-full", PGSSLROOTCERT: caPath, PGCONNECT_TIMEOUT: "10", PGOPTIONS: "-c default_transaction_read_only=on" };
}

export function verifiedBackupReceipt(receipt, releaseSha, now, recipient) {
  const created = Date.parse(receipt?.createdAt);
  const age = now.getTime() - created;
  return SHA.test(releaseSha) && receipt?.releaseSha === releaseSha &&
    receipt.restoreVerified === true && receipt.sourceSchema === BEFORE && receipt.restoredSchema === BEFORE &&
    typeof recipient === "string" && AGE_RECIPIENT.test(recipient) && receipt.recipient === recipient &&
    typeof receipt.archiveDigest === "string" && /^[a-f0-9]{64}$/.test(receipt.archiveDigest) && age >= 0 && age <= 86_400_000;
}

export function assertProductionMigrationConnection(raw) {
  productionBackupConnection(raw, "/etc/ssl/certs/ca-certificates.crt");
  const url = new URL(raw);
  for (const key of url.searchParams.keys()) {
    if (!["sslmode", "sslrootcert", "connect_timeout", "application_name"].includes(key)) throw new Error("ambiguous production migration connection");
  }
}

function command(program, args, env = process.env, silent = false) {
  try { return execFileSync(program, args, { encoding: "utf8", env, stdio: ["ignore", silent ? "ignore" : "pipe", "ignore"], timeout: 30_000 })?.trim(); }
  catch { throw new Error(`${program} failed in backup workflow`); }
}

function privateLocation(path, kind) {
  const st = lstatSync(path);
  if (st.uid !== 0 || (st.mode & 0o077) !== 0 || (kind === "directory" ? !st.isDirectory() : !st.isFile())) throw new Error("unsafe backup path ownership or permissions");
}

function privateDirectory(path) {
  try { mkdirSync(path, { mode: 0o700 }); } catch (error) { if (error.code !== "EEXIST") throw error; }
  privateLocation(path, "directory");
}

function sourceEnvironment(dbUrl, caPath) {
  // Avoid libpq fallback/config or inherited variables changing the verified connection target.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG|^WAVEKB_BACKUP_/.test(key)));
  return { ...env, ...productionBackupConnection(dbUrl, caPath) };
}

function dockerEnvironment() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^DOCKER_|^PG|^WAVEKB_BACKUP_/.test(key)));
}

function dockerCommand(args, silent = false) {
  return command("docker", [...DOCKER, ...args], dockerEnvironment(), silent);
}

export function probeBackupHost() {
  try {
    if (process.platform !== "linux" || process.getuid?.() !== 0) throw new Error("backup host requires the production deployment identity");
    const os = readFileSync("/etc/os-release", "utf8");
    const fields = [...os.matchAll(/^(ID|VERSION_ID)="?([a-zA-Z0-9._-]+)"?$/gm)].map((match) => match[2]);
    const free = readFileSync("/proc/meminfo", "utf8").match(/^MemAvailable:\s+([0-9]+)\s+kB$/m);
    const total = readFileSync("/proc/meminfo", "utf8").match(/^MemTotal:\s+([0-9]+)\s+kB$/m);
    const fs = statfsSync("/var/tmp", { bigint: true });
    const freeDiskMiB = Number(fs.bsize * fs.bavail / 1048576n);
    const tools = ["unshare", "nsenter", "runc", "crun", "podman", "containerd", "curl", "gzip", "tar", "apt-get", "systemd-run"];
    const available = tools.filter((program) => ["/usr/bin", "/usr/sbin", "/bin", "/sbin"].some((base) => {
      try { accessSync(join(base, program), constants.X_OK); return true; } catch { return false; }
    }));
    console.log(JSON.stringify({ os: fields.join(" "), arch: process.arch, availableMemoryMiB: free ? Math.floor(Number(free[1]) / 1024) : null,
      totalMemoryMiB: total ? Math.floor(Number(total[1]) / 1024) : null, freeDiskMiB, tools: available }));
  } catch (error) {
    console.error(error?.code ? "backup host capability probe failed" : error.message);
    process.exitCode = 1;
  }
}

export function probeProductionBackup({ dbUrl, caPath }) {
  try {
    if (process.getuid?.() !== 0) throw new Error("backup probe requires the production deployment identity");
    let available = true;
    for (const program of ["age", "age-keygen", "psql", "pg_dump", "docker"]) {
      let present = false;
      try { command(program, ["--version"], process.env, true); present = true; } catch { /* read-only capability probe */ }
      available &&= present;
      console.log(`${program}: ${present ? "available" : "unavailable"}`);
    }
    const env = sourceEnvironment(dbUrl, caPath);
    if (command("psql", ["-XAtw", "--set=ON_ERROR_STOP=1", "-c", VERIFY_SQL], env) !== BEFORE) throw new Error("unexpected source database schema");
    const version = Number(command("psql", ["-XAtw", "--set=ON_ERROR_STOP=1", "-c", "show server_version_num"], env));
    if (!Number.isInteger(version) || version < 150_000) throw new Error("source PostgreSQL version could not be verified");
    console.log(`Verified source marker and TLS; PostgreSQL major: ${Math.floor(version / 10_000)}`);
    if (!available) throw new Error("backup preflight requires the missing server tools");
    dockerCommand(["version", "--format={{.Server.Version}}"]);
  } catch (error) {
    console.error(error?.code ? "backup capability probe failed" : error.message);
    process.exitCode = 1;
  }
}

function status(child, program) {
  return new Promise((resolve, reject) => {
    child.once("error", () => reject(new Error(`${program} could not start`)));
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`${program} failed`)));
  });
}

async function transfer(from, to) {
  const a = spawn(from[0], from[1], { env: from[2], stdio: ["ignore", "pipe", "ignore"] });
  const b = spawn(to[0], to[1], { env: to[2], stdio: ["pipe", "ignore", "ignore"] });
  const completed = Promise.all([status(a, from[0]), status(b, to[0]), pipeline(a.stdout, b.stdin)]);
  const deadline = setTimeout(() => { a.kill(); b.kill(); }, 600_000);
  try { await completed; } finally { clearTimeout(deadline); a.kill(); b.kill(); }
}

async function digest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function withIsolatedDatabase(image, sourceMajor, use, synthetic = false) {
  if (!IMAGE.test(image)) throw new Error("an exact reviewed Supabase Postgres image digest is required");
  const entrypoint = JSON.parse(dockerCommand(["image", "inspect", "--format", "{{json .Config.Entrypoint}}", image]));
  if (entrypoint?.length !== 1 || !["docker-entrypoint.sh", "/usr/local/bin/docker-entrypoint.sh"].includes(entrypoint[0])) throw new Error("restore image uses an unknown entrypoint");
  const imageCommand = JSON.parse(dockerCommand(["image", "inspect", "--format", "{{json .Config.Cmd}}", image]));
  if (!Array.isArray(imageCommand) || imageCommand[0] !== "postgres") throw new Error("restore image uses an unknown PostgreSQL startup command");
  // Only a synthetic, credential-free fixture may expose database startup logs.
  const observability = synthetic ? ["--log-driver=local"] : ["--rm", "--log-driver=none"];
  // A throwaway password for this scratch cluster only. Supabase's init SQL
  // uses password authentication locally even with no network attached.
  const disposablePassword = randomBytes(24).toString("hex");
  const container = dockerCommand(["create", "--pull=never", "--network=none", ...observability, "--memory=1536m", "--memory-swap=1536m", "--cpus=1", "--pids-limit=256",
    "--tmpfs", "/var/lib/postgresql/data:rw,nosuid,nodev,mode=0700,size=1073741824", "--env", "PGDATA=/var/lib/postgresql/data",
    "--env", "POSTGRES_USER=supabase_admin", "--env", "POSTGRES_DB=postgres",
    "--env", `POSTGRES_PASSWORD=${disposablePassword}`, "--env", `PGPASSWORD=${disposablePassword}`, "--entrypoint=timeout", image,
    "-k", "15", "780", entrypoint[0], ...imageCommand, "-c", "listen_addresses=127.0.0.1", "-c", "logging_collector=off", "-c", "log_destination=stderr"]);
  if (!/^[a-f0-9]{64}$/.test(container)) throw new Error("could not verify isolated restore container identity");
  const exec = (...args) => ["exec", "-u", "postgres", container, ...args];
  try {
    dockerCommand(["start", container], true);
    let ready = false;
    for (let tries = 0; tries < 45; tries++) {
      // The entrypoint's temporary initdb server only listens on a Unix socket.
      try { dockerCommand(exec("pg_isready", "-h", "127.0.0.1", "-U", "supabase_admin", "-d", "postgres")); ready = true; break; }
      catch {
        try { if (dockerCommand(["inspect", "--format={{.State.Running}}", container]) !== "true") break; } catch { break; }
        await wait(2_000);
      }
    }
    if (!ready) throw new Error("isolated restore database did not start");
    const targetMajor = Number(dockerCommand(exec("psql", "-XAt", "-U", "supabase_admin", "-d", "postgres", "-c", "show server_version_num"))) / 10_000;
    if (Math.floor(targetMajor) !== sourceMajor) throw new Error("backup restore database has a different PostgreSQL major");
    return await use(container, exec);
  } catch (error) {
    if (synthetic) spawnSync("docker", [...DOCKER, "logs", "--tail", "60", container], { env: dockerEnvironment(), stdio: ["ignore", "inherit", "inherit"], timeout: 5000 });
    throw error;
  } finally {
    try { dockerCommand(["rm", "--force", "--volumes", container], true); }
    catch { /* --rm and the container-local expiry also clean up on worker interruption */ }
  }
}

async function isolatedRestore(archive, image, sourceMajor, identity = ARCHIVE_KEY, check = VERIFY_SQL, synthetic = false) {
  return withIsolatedDatabase(image, sourceMajor, async (container, exec) => {
    dockerCommand(exec("createdb", "--username=supabase_admin", "--template=template0", "wavekb_restore_check"));
    await transfer(["age", ["--decrypt", "--identity", identity, archive]], ["docker", [...DOCKER, "exec", "-i", "-u", "postgres", container, "pg_restore", "--username=supabase_admin", "--exit-on-error", "--single-transaction", "--dbname=wavekb_restore_check"], dockerEnvironment()]);
    const restored = dockerCommand(exec("psql", "-XAt", "-U", "supabase_admin", "--set=ON_ERROR_STOP=1", "-d", "wavekb_restore_check", "-c", check));
    if (restored !== BEFORE) throw new Error("isolated restore did not recover the expected schema and tables");
    return restored;
  }, synthetic);
}

// Standalone fixture uses only newly generated rows and throwaway credentials.
export async function runSyntheticRestore({ image, major }) {
  if (![15, 17].includes(major) || !IMAGE.test(image)) throw new Error("invalid synthetic restore image");
  const work = mkdtempSync(join(tmpdir(), "wavekb-restore-fixture-"));
  try {
    const identity = join(work, "fixture.agekey");
    const archive = join(work, "fixture.pgdump.age");
    command("age-keygen", ["--output", identity], process.env, true);
    const recipient = command("age-keygen", ["-y", identity]);
    await withIsolatedDatabase(image, major, async (_container, exec) => {
      dockerCommand(exec("createdb", "--username=supabase_admin", "--template=template0", "wavekb_fixture_source"));
      const fixture = `
        CREATE TABLE public.profiles (id int PRIMARY KEY);
        CREATE TABLE public.mentor_orders (id int PRIMARY KEY);
        CREATE TABLE public.membership_orders (id int PRIMARY KEY);
        INSERT INTO public.profiles VALUES (5);
        INSERT INTO public.mentor_orders VALUES (7);
        INSERT INTO public.membership_orders VALUES (11);
        GRANT SELECT ON public.membership_orders TO postgres;
        ALTER TABLE public.membership_orders ENABLE ROW LEVEL SECURITY;
        CREATE SCHEMA auth AUTHORIZATION supabase_admin;
        CREATE TABLE auth.wavekb_fixture_users (id int PRIMARY KEY);
        INSERT INTO auth.wavekb_fixture_users VALUES (13);
        CREATE FUNCTION public.wavekb_schema_version() RETURNS text LANGUAGE sql STABLE AS 'select ''202611270005''::text';
      `;
      // Role names in fixtures must be supplied by both Supabase images.
      dockerCommand(exec("psql", "-Xq", "-U", "supabase_admin", "--set=ON_ERROR_STOP=1", "-d", "wavekb_fixture_source", "-c", fixture), true);
      await transfer(["docker", [...DOCKER, ...exec("pg_dump", "-U", "supabase_admin", "--format=custom", "wavekb_fixture_source")], dockerEnvironment()],
        ["age", ["--recipient", recipient, "--output", archive]]);
    }, true);
    await isolatedRestore(archive, image, major, identity, `${VERIFY_SQL}
      and (select sum(id) from public.profiles) = 5
      and (select sum(id) from public.mentor_orders) = 7
      and (select sum(id) from public.membership_orders) = 11
      and (select sum(id) from auth.wavekb_fixture_users) = 13
      and (select relrowsecurity from pg_class where oid = 'public.membership_orders'::regclass)
      and has_table_privilege('postgres', 'public.membership_orders', 'select')`, true);
    console.log("Synthetic dump, authenticated encryption, and isolated recovery passed.");
  } finally {
    rmSync(join(work, "fixture.agekey"), { force: true });
    rmSync(join(work, "fixture.pgdump.age"), { force: true });
    rmSync(work, { force: true, recursive: true });
  }
}

async function backup({ releaseSha, image, dbUrl, caPath }) {
  if (!SHA.test(releaseSha) || !IMAGE.test(image) || process.getuid?.() !== 0) throw new Error("backup requires a pinned release, pinned restore image, and server administrator");
  process.umask(0o077);
  for (const program of ["age", "age-keygen", "psql", "pg_dump", "docker"]) command(program, ["--version"], process.env, true);
  const publicEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG|^WAVEKB_BACKUP_/.test(key)));
  const source = sourceEnvironment(dbUrl, caPath);
  if (command("psql", ["-XAtw", "--set=ON_ERROR_STOP=1", "-c", VERIFY_SQL], source) !== BEFORE) throw new Error("unexpected source database schema");
  const version = Number(command("psql", ["-XAtw", "--set=ON_ERROR_STOP=1", "-c", "show server_version_num"], source));
  if (!Number.isInteger(version) || version < 150_000) throw new Error("source PostgreSQL version could not be verified");
  dockerCommand(["image", "inspect", "--format", "{{.Id}}", image]);
  privateDirectory(BACKUPS);
  privateDirectory(KEY_DIR);
  try { privateLocation(ARCHIVE_KEY, "file"); } catch (error) {
    if (error.code !== "ENOENT") throw error;
    command("age-keygen", ["--output", ARCHIVE_KEY], publicEnv, true);
    privateLocation(ARCHIVE_KEY, "file");
  }
  const recipient = command("age-keygen", ["-y", ARCHIVE_KEY], publicEnv);
  if (!AGE_RECIPIENT.test(recipient)) throw new Error("invalid backup recipient");
  const createdAt = new Date().toISOString();
  const name = `${releaseSha}-${randomBytes(8).toString("hex")}`;
  const pending = `${BACKUPS}/${name}.partial`;
  const archive = `${BACKUPS}/${name}.pgdump.age`;
  try {
    await transfer(["pg_dump", ["--format=custom", "--no-password", "--lock-wait-timeout=5000"], source], ["age", ["--recipient", recipient, "--output", pending], publicEnv]);
    privateLocation(pending, "file");
    const restoredSchema = await isolatedRestore(pending, image, Math.floor(version / 10_000));
    const receipt = { releaseSha, createdAt, sourceSchema: BEFORE, restoredSchema, archiveDigest: await digest(pending), recipient, restoreVerified: true, archive };
    if (!verifiedBackupReceipt(receipt, releaseSha, new Date(), recipient)) throw new Error("backup receipt failed verification");
    renameSync(pending, archive);
    writeFileSync(`${BACKUPS}/${name}.json`, `${JSON.stringify(receipt)}\n`, { mode: 0o600, flag: "wx" });
    console.log(`Backup restored and verified: ${name}`);
  } finally { rmSync(pending, { force: true }); }
}

// The production runner appends a tiny sealed invocation to this module over
// pinned SSH. The production connection is never an argument or file on disk.
export async function runProductionBackup(args) {
  try { await backup(args); }
  catch (error) { console.error(error?.code ? "backup failed on the production host" : error.message); process.exitCode = 1; }
}

export async function confirmProductionBackup(releaseSha, receiptId) {
  try {
    if (!SHA.test(releaseSha) || !/^[a-f0-9]{40}-[a-f0-9]{16}$/.test(receiptId) || !receiptId.startsWith(`${releaseSha}-`) || process.getuid?.() !== 0) throw new Error("invalid backup receipt identity");
    privateLocation(BACKUPS, "directory");
    const metadata = `${BACKUPS}/${receiptId}.json`;
    privateLocation(metadata, "file");
    const receipt = JSON.parse(readFileSync(metadata, "utf8"));
    const archive = `${BACKUPS}/${receiptId}.pgdump.age`;
    privateLocation(ARCHIVE_KEY, "file");
    const recipient = command("age-keygen", ["-y", ARCHIVE_KEY]);
    if (!verifiedBackupReceipt(receipt, releaseSha, new Date(), recipient) || receipt.archive !== archive) throw new Error("backup receipt or key does not match this release");
    privateLocation(archive, "file");
    if (await digest(archive) !== receipt.archiveDigest) throw new Error("backup archive verification failed");
    console.log("Verified encrypted database backup matches the release.");
  } catch (error) { console.error(error?.code ? "backup receipt could not be verified" : error.message); process.exitCode = 1; }
}
