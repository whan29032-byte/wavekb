import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { accessSync, constants, createReadStream, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statfsSync, writeFileSync } from "node:fs";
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
const ROLE_DEPENDENCIES_SQL = `
  select coalesce(json_agg(rolname order by rolname), '[]'::json)
  from (
    select distinct r.rolname
    from pg_catalog.pg_shdepend d
    join pg_catalog.pg_roles r on r.oid = d.refobjid
    where d.dbid = (select oid from pg_catalog.pg_database where datname = current_database())
      and d.refclassid = 'pg_catalog.pg_authid'::regclass and d.deptype in ('o', 'a', 'i', 'r')
  ) as referenced_roles`;
const SHA = /^[a-f0-9]{40}$/;
const IMAGE = /^(?:docker\.io\/)?supabase\/postgres@sha256:[a-f0-9]{64}$/;
const AGE_RECIPIENT = /^age1[a-z0-9]+$/;
const DOCKER = ["--host=unix:///var/run/docker.sock"];
const PINNED_POSTGRES_17 = "supabase/postgres@sha256:ac581882596ed0e46937ea6dd53a627d09f53e005d7264c2082a7ff7b62eaaca";
let portable = null;

// Public Supabase PostgreSQL trust anchor. This is not a credential and is
// mounted only for libpq's verify-full check, never installed system-wide.
// https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
export const SUPABASE_DATABASE_CA_PEM = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----
`;

export function assertPortableResources({ arch, availableMemoryMiB, freeDiskMiB }) {
  if (arch !== "x64") throw new Error("unsupported temporary backup architecture");
  if (!(availableMemoryMiB >= 650) || !(freeDiskMiB >= 12288)) throw new Error("insufficient host headroom for a temporary backup");
}

export function pgPassLine(connection) {
  const fields = [connection.PGHOST, connection.PGPORT, connection.PGDATABASE, connection.PGUSER, connection.PGPASSWORD];
  if (fields.some((field) => typeof field !== "string" || !field || /[\x00\r\n]/.test(field)) || fields.slice(0, -1).includes("*")) throw new Error("invalid backup passfile entry");
  return `${fields.map((field) => field.replace(/[\\:]/g, "\\$&")).join(":")}\n`;
}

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

export function classifyBackupToolFailure(stderr, signal, status) {
  const details = typeof stderr === "string" ? stderr : "";
  if (signal === "SIGKILL" || status === 137) return "process-killed";
  if (status === 124) return "command-timeout";
  if (/toomanyrequests|too many requests|pull rate limit/i.test(details)) return "registry-rate-limit";
  if (/no space left on device|disk quota exceeded/i.test(details)) return "scratch-space";
  if (/certificate verify failed|certificate verification failed|x509:|certificate does not match host name/i.test(details)) return "tls-verification";
  if (/password authentication failed|no password supplied|no pgpass file/i.test(details)) return "source-authentication";
  if (/oci runtime create failed|invalid rootfs|failed to mount/i.test(details)) return "container-start";
  if (/no such host|temporary failure in name resolution|could not translate host name|server misbehaving/i.test(details)) return "dns";
  if (/i\/o timeout|connection timed out|context deadline exceeded|network is unreachable|connection refused|unexpected eof/i.test(details)) return "network-connection";
  if (/pull access denied|unauthorized: authentication required/i.test(details)) return "registry-access";
  if (/(?:role|user) [^\r\n]+ does not exist/i.test(details)) return "missing-role";
  if (/extension [^\r\n]+ is not available|extension [^\r\n]+ has no installation script/i.test(details)) return "missing-extension";
  if (/schema [^\r\n]+ already exists/i.test(details)) return "duplicate-schema";
  if (/unrecognized configuration parameter/i.test(details)) return "unsupported-setting";
  if (/unsupported version [^\r\n]+ in file header|input file does not appear to be a valid archive/i.test(details)) return "archive-format";
  if (/duplicate key value violates|violates foreign key constraint|violates check constraint/i.test(details)) return "restore-constraint";
  if (/permission denied|operation not permitted/i.test(details)) return "host-permission";
  return "command-failed";
}

function command(program, args, env = process.env, silent = false, timeout = 30_000) {
  const privateDocker = portable && program === join(portable.dockerDir, "docker");
  try { return execFileSync(program, args, { encoding: "utf8", env, stdio: ["ignore", silent ? "ignore" : "pipe", privateDocker ? "pipe" : "ignore"], timeout })?.trim(); }
  catch (error) {
    if (privateDocker && portable.synthetic && error.stderr) console.error(String(error.stderr).slice(-4000));
    const reason = privateDocker ? ` [${classifyBackupToolFailure(error.stderr, error.signal, error.status)}]` : "";
    throw new Error(`${program} failed in backup workflow${reason}`);
  }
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

export function restoreRolesSql(json) {
  const invalid = () => new Error("invalid archive role dependencies");
  let names;
  try { names = JSON.parse(json); } catch { throw invalid(); }
  if (!Array.isArray(names) || names.length > 128 || names.some((name) => typeof name !== "string" || !name ||
      Buffer.byteLength(name, "utf8") > 63 || /[\x00-\x1f\x7f]/.test(name))) throw invalid();
  // Keep the untrusted identifiers out of SQL literals/syntax. This statement
  // is executed only inside a network-isolated throwaway restore instance.
  const encoded = Buffer.from(JSON.stringify([...new Set(names)]), "utf8").toString("hex");
  return `do $wavekb_restore_roles$
  declare role_name text;
  begin
    for role_name in
      select value from pg_catalog.jsonb_array_elements_text(
        pg_catalog.convert_from(pg_catalog.decode('${encoded}', 'hex'), 'UTF8')::jsonb)
    loop
      if not exists (select 1 from pg_catalog.pg_roles where rolname = role_name) then
        execute pg_catalog.format('create role %I nologin nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls', role_name);
      end if;
    end loop;
  end
  $wavekb_restore_roles$;`;
}

function dockerEnvironment() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^DOCKER_|^PG|^WAVEKB_BACKUP_/.test(key)));
  // The reviewed static distribution supplies its own runtime helpers. Do not
  // let a temporary daemon run host tools that can change host security policy.
  if (portable) env.PATH = portable.dockerDir;
  return env;
}

function dockerInvocation(args) {
  return [portable ? join(portable.dockerDir, "docker") : "docker", [...(portable ? [`--host=unix://${portable.socket}`] : DOCKER), ...args], dockerEnvironment()];
}

function dockerCommand(args, silent = false, timeout = 30_000) {
  return command(...dockerInvocation(args), silent, timeout);
}

function ageTool(program) {
  return portable ? join(portable.ageDir, program) : program;
}

function backupHostHeadroom() {
  const text = readFileSync("/proc/meminfo", "utf8");
  const value = (label) => Math.floor(Number(text.match(new RegExp(`^${label}:\\s+([0-9]+)\\s+kB$`, "m"))?.[1]) / 1024);
  const fs = statfsSync("/var/tmp", { bigint: true });
  return { arch: process.arch, availableMemoryMiB: value("MemAvailable"), totalMemoryMiB: value("MemTotal"), freeDiskMiB: Number(fs.bsize * fs.bavail / 1048576n) };
}

export function probeBackupHost() {
  try {
    if (process.platform !== "linux" || process.getuid?.() !== 0) throw new Error("backup host requires the production deployment identity");
    const os = readFileSync("/etc/os-release", "utf8");
    const fields = [...os.matchAll(/^(ID|VERSION_ID)="?([a-zA-Z0-9._-]+)"?$/gm)].map((match) => match[2]);
    const headroom = backupHostHeadroom();
    const tools = ["unshare", "nsenter", "runc", "crun", "podman", "containerd", "curl", "gzip", "tar", "apt-get", "systemd-run"];
    const available = tools.filter((program) => ["/usr/bin", "/usr/sbin", "/bin", "/sbin"].some((base) => {
      try { accessSync(join(base, program), constants.X_OK); return true; } catch { return false; }
    }));
    console.log(JSON.stringify({ os: fields.join(" "), ...headroom, tools: available }));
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

function backupStreamExit(child) {
  let stderr = "";
  child.stderr?.on("data", (chunk) => { stderr = (stderr + chunk.toString()).slice(-8192); });
  return new Promise((resolve) => {
    child.once("error", () => resolve("process-start"));
    child.once("close", (code, signal) => resolve(code === 0 ? null : classifyBackupToolFailure(stderr, signal, code)));
  });
}

export async function transferBackupStream(stage, from, to) {
  const a = spawn(from[0], from[1], { env: from[2], stdio: ["ignore", "pipe", "pipe"] });
  const b = spawn(to[0], to[1], { env: to[2], stdio: ["pipe", "ignore", "pipe"] });
  const completed = Promise.allSettled([backupStreamExit(a), backupStreamExit(b), pipeline(a.stdout, b.stdin)]);
  let force;
  const deadline = setTimeout(() => {
    a.kill(); b.kill();
    force = setTimeout(() => { a.kill("SIGKILL"); b.kill("SIGKILL"); }, 5000);
  }, 600_000);
  try {
    // A destination failure often closes the pipe first. Wait for both exit
    // statuses and report only fixed reasons, not SQL or connection stderr.
    const [source, destination, stream] = await completed;
    const failures = [
      destination.value && `destination:${destination.value}`,
      source.value && `source:${source.value}`,
    ].filter(Boolean);
    if (failures.length) throw new Error(`${stage} failed [${failures.join(", ")}]`);
    if (stream.status === "rejected") throw new Error(`${stage} stream failed`);
  } finally { clearTimeout(deadline); clearTimeout(force); a.kill(); b.kill(); }
}

async function digest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

const PORTABLE_ASSETS = [
  { archive: "docker.tgz", url: "https://download.docker.com/linux/static/stable/x86_64/docker-29.10.1.tgz", sha: "061642059fa7f2ed9b2f04a327a951cff4249585cf04b2661c2a6539197c9962" },
  { archive: "age.tgz", url: "https://api.github.com/repos/FiloSottile/age/releases/assets/535541903", sha: "cbe24006683f8eb669266162894b9a522a1af52f2665fbc63a4bb032ed26ac10" },
];

async function removePortableDirectory(path) {
  // A stopped container runtime can leave nested mounts under its private
  // exec root. Never remove either temporary directory while still mounted.
  const stillMounted = () => readFileSync("/proc/self/mountinfo", "utf8").split("\n").some((line) => {
    const mount = line.split(" ")[4] ?? "";
    return mount === path || mount.startsWith(`${path}/`);
  });
  for (let attempt = 0; attempt < 6 && stillMounted(); attempt++) {
    try { command("/usr/bin/umount", ["--recursive", "--", path], process.env, true, 4000); }
    catch { if (attempt < 5) await wait(1000); }
  }
  if (stillMounted()) throw new Error("temporary backup mounts require inspection before retry");
  rmSync(path, { recursive: true, force: true });
}

function startPortableService(program, args, synthetic) {
  const child = spawn("/usr/bin/timeout", ["-k", "30", "1500", program, ...args],
    { env: dockerEnvironment(), stdio: ["ignore", "ignore", synthetic ? "inherit" : "ignore"] });
  const stopped = new Promise((resolve) => { child.once("error", resolve); child.once("close", resolve); });
  return { child, stopped };
}

async function waitForPortableService(service, check) {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (service.child.exitCode !== null || service.child.signalCode !== null) break;
    try { check(); return true; } catch { await wait(1000); }
  }
  return false;
}

async function stopPortableService(service) {
  if (!service) return;
  service.child.kill("SIGTERM");
  const finished = await Promise.race([service.stopped.then(() => true), wait(35_000, null, { ref: false }).then(() => false)]);
  if (!finished) throw new Error("temporary runtime cleanup requires inspection");
}

async function withPortableTools(image, use, synthetic = false) {
  if (process.platform !== "linux" || process.getuid?.() !== 0 || image !== PINNED_POSTGRES_17) throw new Error("invalid temporary backup host or image");
  assertPortableResources(backupHostHeadroom());
  if (statfsSync("/run").type !== 0x01021994) throw new Error("the credential directory is not backed by RAM");
  if (readlinkSync("/proc/self/ns/mnt") === readlinkSync("/proc/1/ns/mnt") || command("/usr/bin/findmnt", ["-n", "-o", "PROPAGATION", "/"]) !== "private") {
    throw new Error("temporary backup requires a private non-propagating mount namespace");
  }
  const cgroup = readFileSync("/proc/self/cgroup", "utf8").trim().replace(/^0::/, "");
  if (!/^\/system\.slice\/wavekb-backup-[a-z0-9-]+\.scope$/.test(cgroup)) throw new Error("temporary backup must run in its own resource scope");
  const cgroupFiles = `/sys/fs/cgroup${cgroup}`;
  const memoryMax = Number(readFileSync(join(cgroupFiles, "memory.max"), "utf8").trim());
  const swapMax = readFileSync(join(cgroupFiles, "memory.swap.max"), "utf8").trim();
  const [quota, period] = readFileSync(join(cgroupFiles, "cpu.max"), "utf8").trim().split(" ").map(Number);
  if (!(memoryMax > 0 && memoryMax <= 608 * 1048576) || swapMax !== "0" || !(quota > 0 && quota / period <= 0.6)) throw new Error("temporary backup resource caps are not active");
  if (readdirSync("/var/tmp").some((name) => /^wavekb-tools-[a-zA-Z0-9]{6}$/.test(name))) throw new Error("a prior temporary backup workspace requires inspection before retry");
  // cgroup v2 requires an empty parent before enabling child controllers.
  if (readFileSync(join(cgroupFiles, "cgroup.procs"), "utf8").trim() !== String(process.pid)) throw new Error("unexpected process in temporary backup scope");
  const supervisor = join(cgroupFiles, "supervisor");
  mkdirSync(supervisor);
  writeFileSync(join(supervisor, "cgroup.procs"), String(process.pid));
  if (readFileSync(join(cgroupFiles, "cgroup.procs"), "utf8").trim()) throw new Error("backup scope could not isolate its supervisor");
  writeFileSync(join(cgroupFiles, "cgroup.subtree_control"), "+cpu +memory +pids");
  process.umask(0o077);
  const anchor = mkdtempSync("/var/tmp/wavekb-tools-");
  const work = join(anchor, "volume");
  const control = mkdtempSync("/run/wavekb-tools-");
  let runtime;
  let daemon;
  let operationError;
  const terminate = () => { daemon?.child.kill("SIGTERM"); runtime?.child.kill("SIGTERM"); };
  process.once("SIGTERM", terminate);
  process.once("SIGHUP", terminate);
  process.once("SIGINT", terminate);
  try {
    mkdirSync(work, { mode: 0o700 });
    const boundedVolume = join(anchor, "storage.ext4");
    command("/usr/bin/fallocate", ["--length", "6G", boundedVolume], process.env, true);
    command("/usr/sbin/mkfs.ext4", ["-Fq", boundedVolume], process.env, true);
    command("/usr/bin/mount", ["-o", "loop,nosuid,nodev", boundedVolume, work], process.env, true);
    // The loop device retains the inode; namespace expiry cannot strand 6 GiB.
    rmSync(boundedVolume);
    command("/usr/bin/mount", ["-t", "tmpfs", "-o", "size=64m,mode=0700,nosuid,nodev", "tmpfs", control], process.env, true);
    for (const { archive, url, sha } of PORTABLE_ASSETS) {
      const file = join(work, archive);
      command("/usr/bin/curl", ["--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https", "--max-time", "240",
        "--header", "Accept: application/octet-stream", "--output", file, url], process.env, true, 250_000);
      if (await digest(file) !== sha) throw new Error("temporary tool did not match its reviewed SHA-256");
      command("/usr/bin/tar", ["--extract", "--gzip", "--file", file, "--directory", work, "--no-same-owner", "--no-same-permissions"], process.env, true);
      rmSync(file);
    }
    portable = { dockerDir: join(work, "docker"), ageDir: join(work, "age"), socket: join(control, "docker.sock"), control, cgroup, synthetic };
    const tool = (name) => join(portable.dockerDir, name);
    for (const executable of [tool("dockerd"), tool("docker"), tool("containerd"), tool("ctr"), ageTool("age"), ageTool("age-keygen")]) accessSync(executable, constants.X_OK);
    // Never let dockerd discover the host's default containerd socket. Its
    // runtime would be outside this mount namespace and resource scope.
    const runtimeSocket = join(control, "containerd.sock");
    const runtimeConfig = join(control, "containerd.toml");
    writeFileSync(runtimeConfig, [
      "version = 2",
      `root = ${JSON.stringify(join(work, "containerd"))}`,
      `state = ${JSON.stringify(join(control, "containerd"))}`,
      'disabled_plugins = ["io.containerd.grpc.v1.cri", "io.containerd.cri.v1.images", "io.containerd.cri.v1.runtime", "io.containerd.nri.v1.nri"]',
      "[grpc]", `address = ${JSON.stringify(runtimeSocket)}`, 'tcp_address = ""',
      "[ttrpc]", `address = ${JSON.stringify(runtimeSocket + ".ttrpc")}`,
      "[debug]", 'address = ""', "[metrics]", 'address = ""', "",
    ].join("\n"), { mode: 0o600, flag: "wx" });
    runtime = startPortableService(tool("containerd"), ["--config", runtimeConfig], synthetic);
    if (!await waitForPortableService(runtime, () => {
      if (!lstatSync(runtimeSocket).isSocket()) throw new Error("invalid private runtime socket");
      command(tool("ctr"), ["--address", runtimeSocket, "version"], dockerEnvironment(), true, 2000);
    })) throw new Error("the private backup container runtime could not start");

    const isolatedConfig = join(control, "daemon.json");
    writeFileSync(isolatedConfig, JSON.stringify({ features: { "containerd-snapshotter": false } }), { mode: 0o600, flag: "wx" });
    daemon = startPortableService(tool("dockerd"), ["--config-file", isolatedConfig, "--containerd", runtimeSocket,
      "--host", `unix://${portable.socket}`, "--group", "root", "--data-root", join(work, "data"), "--exec-root", join(control, "exec"),
      "--pidfile", join(control, "docker.pid"), "--storage-driver", "overlay2", "--bridge=none", "--iptables=false", "--ip6tables=false", "--ip-forward=false",
      "--exec-opt", "native.cgroupdriver=cgroupfs", "--cgroup-parent", cgroup, "--max-concurrent-downloads", "1",
      "--ip-masq=false", "--userland-proxy=false", "--log-driver=none", "--containerd-namespace", "wavekb-backup", "--containerd-plugins-namespace", "wavekb-backup-plugins"], synthetic);
    const ready = await waitForPortableService(daemon, () => dockerCommand(["version", "--format={{.Server.Version}}"], true, 2000));
    if (!ready) throw new Error("the temporary backup runtime could not start");
    if (dockerCommand(["info", "--format={{.Driver}} {{.CgroupDriver}}"]) !== "overlay2 cgroupfs") {
      throw new Error("the temporary backup runtime did not honor the reviewed disk and cgroup configuration");
    }
    console.log("Temporary backup runtime ready; no host services were installed.");
    console.log("Loading the pinned PostgreSQL image into the temporary runtime.");
    dockerCommand(["image", "pull", image], true, 300_000);
    console.log("Pinned PostgreSQL image is ready.");
    return await use();
  } catch (error) {
    operationError = error;
    throw error;
  } finally {
    process.removeListener("SIGTERM", terminate);
    process.removeListener("SIGHUP", terminate);
    process.removeListener("SIGINT", terminate);
    try {
      const cleanupErrors = [];
      for (const service of [daemon, runtime]) {
        try { await stopPortableService(service); } catch (error) { cleanupErrors.push(error); }
      }
      if (cleanupErrors.length) throw cleanupErrors[0];
      // The caller runs in a private mount namespace and owns both paths.

      for (const path of [control, work]) {
        try { await removePortableDirectory(path); }
        catch (error) { cleanupErrors.push(error); }
      }
      if (!cleanupErrors.length) rmSync(anchor, { recursive: true, force: true });
      else throw cleanupErrors[0];
    } catch (error) {
      if (!operationError) throw error;
      console.error("Temporary backup cleanup also failed; inspect its private scope before retry.");
    } finally {
      portable = null;
    }
  }
}

function sourceClient(params, image) {
  if (!portable) return (program, args) => [program, args, params];
  const pass = join(portable.control, "pgpass");
  writeFileSync(pass, pgPassLine(params), { mode: 0o600, flag: "wx" });
  const env = Object.entries(params).filter(([key]) => /^PG/.test(key) && key !== "PGPASSWORD" && key !== "PGSSLROOTCERT").flatMap(([key, value]) => ["--env", `${key}=${value}`]);
  return (program, args) => dockerInvocation(["run", "--rm", "--pull=never", "--network=host", "--read-only", "--user=0:0", "--cap-drop=ALL", "--security-opt=no-new-privileges",
    "--security-opt=apparmor=unconfined",
    "--log-driver=none", "--memory=160m", "--memory-swap=160m", "--cpus=0.5", "--pids-limit=32",
    "--mount", `type=bind,src=${pass},dst=/run/wavekb-pgpass,readonly`, "--env", "PGPASSFILE=/run/wavekb-pgpass",
    "--mount", `type=bind,src=${params.PGSSLROOTCERT},dst=/run/wavekb-ca.crt,readonly`, "--env", "PGSSLROOTCERT=/run/wavekb-ca.crt", ...env,
    "--entrypoint=timeout", image, "-k", "5", program === "pg_dump" ? "560" : "20", program, ...args]);
}

function writePortableDatabaseCA() {
  if (!portable) throw new Error("a private backup workspace is required for the database certificate");
  const path = join(portable.control, "supabase-postgres-ca.crt");
  writeFileSync(path, SUPABASE_DATABASE_CA_PEM, { mode: 0o600, flag: "wx" });
  return path;
}

async function withIsolatedDatabase(image, sourceMajor, use, synthetic = false) {
  if (!IMAGE.test(image)) throw new Error("an exact reviewed Supabase Postgres image digest is required");
  const entrypoint = JSON.parse(dockerCommand(["image", "inspect", "--format", "{{json .Config.Entrypoint}}", image]));
  if (entrypoint?.length !== 1 || !["docker-entrypoint.sh", "/usr/local/bin/docker-entrypoint.sh"].includes(entrypoint[0])) throw new Error("restore image uses an unknown entrypoint");
  const imageCommand = JSON.parse(dockerCommand(["image", "inspect", "--format", "{{json .Config.Cmd}}", image]));
  if (!Array.isArray(imageCommand) || imageCommand[0] !== "postgres") throw new Error("restore image uses an unknown PostgreSQL startup command");
  // Only a synthetic, credential-free fixture may expose database startup logs.
  const observability = synthetic ? ["--log-driver=local"] : ["--rm", "--log-driver=none"];
  const limits = portable ? ["--memory=416m", "--memory-swap=416m", "--cpus=0.5", "--oom-score-adj=500", "--security-opt=apparmor=unconfined"] : ["--memory=1536m", "--memory-swap=1536m", "--cpus=1"];
  const pgTuning = portable ? ["-c", "shared_buffers=32MB", "-c", "maintenance_work_mem=32MB", "-c", "max_parallel_workers=0", "-c", "autovacuum=off"] : [];
  // A throwaway password for this scratch cluster only. Supabase's init SQL
  // uses password authentication locally even with no network attached.
  const disposablePassword = randomBytes(24).toString("hex");
  const container = dockerCommand(["create", "--pull=never", "--network=none", ...observability, ...limits, "--pids-limit=256",
    "--tmpfs", `/var/lib/postgresql/data:rw,nosuid,nodev,mode=0700,size=${portable ? 268435456 : 1073741824}`, "--env", "PGDATA=/var/lib/postgresql/data",
    "--env", "POSTGRES_USER=supabase_admin", "--env", "POSTGRES_DB=postgres",
    "--env", `POSTGRES_PASSWORD=${disposablePassword}`, "--env", `PGPASSWORD=${disposablePassword}`, "--entrypoint=timeout", image,
    "-k", "15", "780", entrypoint[0], ...imageCommand, ...pgTuning, "-c", "listen_addresses=127.0.0.1", "-c", "logging_collector=off", "-c", "log_destination=stderr"]);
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
    if (portable) {
      const pid = dockerCommand(["inspect", "--format={{.State.Pid}}", container]);
      const child = /^[1-9][0-9]*$/.test(pid) ? readFileSync(`/proc/${pid}/cgroup`, "utf8").trim().replace(/^0::/, "") : "";
      const bounded = child.startsWith(`${portable.cgroup}/`) && Number(readFileSync(`/sys/fs/cgroup${child}/memory.max`, "utf8").trim());
      if (!(bounded > 0 && bounded <= 416 * 1048576)) {
        throw new Error("the isolated recovery process is not under the temporary resource limits");
      }
    }
    const targetMajor = Number(dockerCommand(exec("psql", "-XAt", "-U", "supabase_admin", "-d", "postgres", "-c", "show server_version_num"))) / 10_000;
    if (Math.floor(targetMajor) !== sourceMajor) throw new Error("backup restore database has a different PostgreSQL major");
    return await use(container, exec);
  } catch (error) {
    if (synthetic) {
      const [program, args, env] = dockerInvocation(["logs", "--tail", "60", container]);
      spawnSync(program, args, { env, stdio: ["ignore", "inherit", "inherit"], timeout: 5000 });
    }
    throw error;
  } finally {
    try { dockerCommand(["rm", "--force", "--volumes", container], true); }
    catch { /* --rm and the container-local expiry also clean up on worker interruption */ }
  }
}

async function isolatedRestore(archive, image, sourceMajor, roleSetupSql, identity = ARCHIVE_KEY, check = VERIFY_SQL, synthetic = false) {
  return withIsolatedDatabase(image, sourceMajor, async (container, exec) => {
    dockerCommand(exec("psql", "-Xq", "-U", "supabase_admin", "--set=ON_ERROR_STOP=1", "-d", "postgres", "-c", roleSetupSql), true);
    dockerCommand(exec("createdb", "--username=supabase_admin", "--template=template0", "wavekb_restore_check"));
    console.log("Isolated PostgreSQL is ready to verify the encrypted archive.");
    await transferBackupStream("Isolated archive restore", [ageTool("age"), ["--decrypt", "--identity", identity, archive]], dockerInvocation(["exec", "-i", "-u", "postgres", container,
      "pg_restore", "--username=supabase_admin", "--exit-on-error", "--single-transaction", "--dbname=wavekb_restore_check"]));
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
    let roleSetupSql;
    command(ageTool("age-keygen"), ["--output", identity], process.env, true);
    const recipient = command(ageTool("age-keygen"), ["-y", identity]);
    await withIsolatedDatabase(image, major, async (_container, exec) => {
      dockerCommand(exec("createdb", "--username=supabase_admin", "--template=template0", "wavekb_fixture_source"));
      const fixture = `
        CREATE TABLE public.profiles (id int PRIMARY KEY);
        CREATE TABLE public.mentor_orders (id int PRIMARY KEY);
        CREATE TABLE public.membership_orders (id int PRIMARY KEY);
        CREATE ROLE wavekb_fixture_archive_owner NOLOGIN;
        CREATE ROLE wavekb_fixture_archive_reader NOLOGIN;
        INSERT INTO public.profiles VALUES (5);
        INSERT INTO public.mentor_orders VALUES (7);
        INSERT INTO public.membership_orders VALUES (11);
        ALTER TABLE public.mentor_orders OWNER TO wavekb_fixture_archive_owner;
        GRANT SELECT ON public.membership_orders TO wavekb_fixture_archive_reader;
        GRANT SELECT ON public.membership_orders TO postgres;
        ALTER TABLE public.membership_orders ENABLE ROW LEVEL SECURITY;
        CREATE SCHEMA auth AUTHORIZATION supabase_admin;
        CREATE TABLE auth.wavekb_fixture_users (id int PRIMARY KEY);
        INSERT INTO auth.wavekb_fixture_users VALUES (13);
        CREATE FUNCTION public.wavekb_schema_version() RETURNS text LANGUAGE sql STABLE AS 'select ''202611270005''::text';
      `;
      dockerCommand(exec("psql", "-Xq", "-U", "supabase_admin", "--set=ON_ERROR_STOP=1", "-d", "wavekb_fixture_source", "-c", fixture), true);
      roleSetupSql = restoreRolesSql(dockerCommand(exec("psql", "-XAt", "-U", "supabase_admin", "--set=ON_ERROR_STOP=1", "-d", "wavekb_fixture_source", "-c", ROLE_DEPENDENCIES_SQL)));
      await transferBackupStream("Synthetic encrypted archive creation", dockerInvocation(exec("pg_dump", "-U", "supabase_admin", "--format=custom", "wavekb_fixture_source")),
        [ageTool("age"), ["--recipient", recipient, "--output", archive]]);
    }, true);
    await isolatedRestore(archive, image, major, roleSetupSql, identity, `${VERIFY_SQL}
      and (select sum(id) from public.profiles) = 5
      and (select sum(id) from public.mentor_orders) = 7
      and (select sum(id) from public.membership_orders) = 11
      and (select sum(id) from auth.wavekb_fixture_users) = 13
      and (select relrowsecurity from pg_class where oid = 'public.membership_orders'::regclass)
      and (select pg_get_userbyid(relowner) from pg_class where oid = 'public.mentor_orders'::regclass) = 'wavekb_fixture_archive_owner'
      and has_table_privilege('wavekb_fixture_archive_reader', 'public.membership_orders', 'select')
      and not (select rolcanlogin from pg_roles where rolname = 'wavekb_fixture_archive_reader')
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
  for (const program of (portable ? [ageTool("age"), ageTool("age-keygen")] : ["age", "age-keygen", "psql", "pg_dump", "docker"])) command(program, ["--version"], process.env, true);
  const publicEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG|^WAVEKB_BACKUP_/.test(key)));
  const source = sourceEnvironment(dbUrl, portable ? writePortableDatabaseCA() : caPath);
  const client = sourceClient(source, image);
  const query = (sql) => command(...client("psql", ["-XAtw", "--set=ON_ERROR_STOP=1", "-c", sql]));
  console.log("Checking the authenticated read-only source connection and its schema.");
  if (query(VERIFY_SQL) !== BEFORE) throw new Error("unexpected source database schema");
  const version = Number(query("show server_version_num"));
  if (!Number.isInteger(version) || version < 150_000) throw new Error("source PostgreSQL version could not be verified");
  const roleSetupSql = restoreRolesSql(query(ROLE_DEPENDENCIES_SQL));
  if (portable) {
    const size = Number(query("select pg_database_size(current_database())"));
    if (!Number.isSafeInteger(size) || size <= 0 || size > 115 * 1048576) throw new Error("production database exceeds the safe same-host restore capacity");
    console.log(`Source size ${Math.ceil(size / 1048576)} MiB is within the temporary recovery limit.`);
    if (backupHostHeadroom().availableMemoryMiB < 350) throw new Error("production host no longer has enough memory reserve");
  }
  dockerCommand(["image", "inspect", "--format", "{{.Id}}", image]);
  privateDirectory(BACKUPS);
  privateDirectory(KEY_DIR);
  try { privateLocation(ARCHIVE_KEY, "file"); } catch (error) {
    if (error.code !== "ENOENT") throw error;
    command(ageTool("age-keygen"), ["--output", ARCHIVE_KEY], publicEnv, true);
    privateLocation(ARCHIVE_KEY, "file");
  }
  const recipient = command(ageTool("age-keygen"), ["-y", ARCHIVE_KEY], publicEnv);
  if (!AGE_RECIPIENT.test(recipient)) throw new Error("invalid backup recipient");
  const createdAt = new Date().toISOString();
  const name = `${releaseSha}-${randomBytes(8).toString("hex")}`;
  const pending = `${BACKUPS}/${name}.partial`;
  const archive = `${BACKUPS}/${name}.pgdump.age`;
  try {
    await transferBackupStream("Encrypted archive creation", client("pg_dump", ["--format=custom", "--no-password", "--lock-wait-timeout=5000"]), [ageTool("age"), ["--recipient", recipient, "--output", pending], publicEnv]);
    privateLocation(pending, "file");
    console.log("Encrypted archive written on the production host; verifying it by isolated restore.");
    const restoredSchema = await isolatedRestore(pending, image, Math.floor(version / 10_000), roleSetupSql);
    const receipt = { releaseSha, createdAt, sourceSchema: BEFORE, restoredSchema, archiveDigest: await digest(pending), keyDigest: await digest(ARCHIVE_KEY), recipient, restoreVerified: true, archive };
    if (!verifiedBackupReceipt(receipt, releaseSha, new Date(), recipient)) throw new Error("backup receipt failed verification");
    renameSync(pending, archive);
    writeFileSync(`${BACKUPS}/${name}.json`, `${JSON.stringify(receipt)}\n`, { mode: 0o600, flag: "wx" });
    return name;
  } finally { rmSync(pending, { force: true }); }
}

// The production runner appends a tiny sealed invocation to this module over
// pinned SSH. The production connection is never an argument or file on disk.
export async function runProductionBackup(args) {
  try { console.log(`Backup restored and verified: ${await backup(args)}`); }
  catch (error) { console.error(error?.code ? "backup failed on the production host" : error.message); process.exitCode = 1; }
}

export async function runPortableBackup(args) {
  try { console.log(`Backup restored and verified: ${await withPortableTools(args.image, () => backup(args))}`); }
  catch (error) { console.error(error?.code ? "temporary backup failed on the production host" : error.message); process.exitCode = 1; }
}

export async function runPortableSyntheticRestore({ image, major }) {
  await withPortableTools(image, async () => {
    // Exercise the exact production client mount/UID and binary without
    // connecting to any database or using production credentials.
    const client = sourceClient({
      PGHOST: "fixture-source.invalid", PGPORT: "5432", PGDATABASE: "postgres", PGUSER: "fixture_role", PGPASSWORD: "fixture-only",
      PGSSLMODE: "verify-full", PGSSLROOTCERT: writePortableDatabaseCA(),
    }, image);
    command(...client("test", ["-r", "/run/wavekb-pgpass"]));
    command(...client("test", ["-r", "/run/wavekb-ca.crt"]));
    const version = command(...client("pg_dump", ["--version"]));
    if (!version?.startsWith(`pg_dump (PostgreSQL) ${major}.`)) throw new Error("temporary backup client has the wrong PostgreSQL major");
    await runSyntheticRestore({ image, major });
  }, true);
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
    if (!verifiedBackupReceipt(receipt, releaseSha, new Date(), receipt.recipient) || receipt.archive !== archive ||
      typeof receipt.keyDigest !== "string" || await digest(ARCHIVE_KEY) !== receipt.keyDigest) throw new Error("backup receipt or key does not match this release");
    privateLocation(archive, "file");
    if (await digest(archive) !== receipt.archiveDigest) throw new Error("backup archive verification failed");
    console.log("Verified encrypted database backup matches the release.");
  } catch (error) { console.error(error?.code ? "backup receipt could not be verified" : error.message); process.exitCode = 1; }
}
