import { strict as assert } from "node:assert";
import { X509Certificate } from "node:crypto";
import { test } from "node:test";
import { assertPortableResources, pgPassLine, productionBackupConnection, assertProductionMigrationConnection, verifiedBackupReceipt } from "../scripts/wavekb-database-backup.mjs";
import * as backupDiagnostics from "../scripts/wavekb-database-backup.mjs";

const ref = "odmtxwlnlvwldrjttyqu";
const uri = `postgresql://postgres.${ref}:fixture%2Bpassword@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=prefer&options=override`;

test("the temporary backup pins the reviewed Supabase database trust anchor", () => {
  assert.equal(typeof backupDiagnostics.SUPABASE_DATABASE_CA_PEM, "string");
  const cert = new X509Certificate(backupDiagnostics.SUPABASE_DATABASE_CA_PEM);
  assert.equal(cert.fingerprint256.replaceAll(":", ""), "807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA");
  assert.equal(cert.ca, true);
  assert.equal(cert.verify(cert.publicKey), true);
});

test("portable tool failures expose only a fixed reason, never source output", () => {
  for (const [stderr, signal, expected] of [
    ["toomanyrequests: You have reached your unauthenticated pull rate limit", null, "registry-rate-limit"],
    ["pq: certificate verify failed for disabled source example", null, "tls-verification"],
    ["refused because a fixture-only password appeared in stderr", null, "command-failed"],
    ["", "SIGKILL", "process-killed"],
    ["OCI runtime create failed: invalid rootfs: directory not found", null, "container-start"],
  ]) {
    assert.equal(backupDiagnostics.classifyBackupToolFailure?.(stderr, signal), expected);
  }
});

test("restore reports the receiver failure even if the encrypted stream breaks, without relaying stderr", async () => {
  assert.equal(typeof backupDiagnostics.transferBackupStream, "function");
  const sender = [process.execPath, ["-e", "process.stdout.on('error', () => process.exit(2)); process.stdout.write(Buffer.alloc(1024 * 1024));"]];
  const receiver = [process.execPath, ["-e", "process.stderr.write('pg_restore: error: could not execute query: ERROR: role \"private-fixture-value\" does not exist\x5cn', () => process.exit(1));"]];
  await assert.rejects(backupDiagnostics.transferBackupStream("Isolated archive restore", sender, receiver), (error) => {
    assert.match(error.message, /destination:missing-role/);
    assert.doesNotMatch(error.message, /private-fixture-value|could not execute query/);
    return true;
  });
});

test("restore encapsulates role identities without placing arbitrary names in SQL syntax", () => {
  assert.equal(typeof backupDiagnostics.restoreRolesSql, "function");
  const names = JSON.stringify(["dashboard_user", 'reporting"); role']);
  const sql = backupDiagnostics.restoreRolesSql(names);
  assert.ok(sql.includes(Buffer.from(names, "utf8").toString("hex")));
  assert.doesNotMatch(sql, /dashboard_user|reporting/);
  for (const invalid of ["garbled", "null", "[5]", '[""]', JSON.stringify(["a\u0000b"]), JSON.stringify(["评".repeat(22)])]) {
    assert.throws(() => backupDiagnostics.restoreRolesSql(invalid), /invalid archive role dependencies/);
  }
});

test("the backup can reach only the configured production project with authenticated TLS and a read-only default", () => {
  const result = productionBackupConnection(uri, "/etc/ssl/certs/ca-certificates.crt");
  assert.deepEqual(result, {
    PGHOST: "aws-0-ap-southeast-1.pooler.supabase.com", PGPORT: "5432", PGUSER: `postgres.${ref}`, PGPASSWORD: "fixture+password", PGDATABASE: "postgres",
    PGSSLMODE: "verify-full", PGSSLROOTCERT: "/etc/ssl/certs/ca-certificates.crt", PGCONNECT_TIMEOUT: "10", PGOPTIONS: "-c default_transaction_read_only=on",
  });
  for (const invalid of [uri.replace(ref, "another-project"), uri.replace("5432", "6543"), uri.replace("supabase.com", "supabase.com.invalid"), uri.replace("/postgres?", "/other?"), uri.replace("fixture%2Bpassword", "%00"), "postgresql://prod:password@127.0.0.1/postgres"]) {
    assert.throws(() => productionBackupConnection(invalid, "/etc/ssl/certs/ca-certificates.crt"), { message: "invalid production backup connection" });
  }
});

test("the existing migration connection may not override the checked backup database target", () => {
  const base = uri.split("?")[0];
  assert.doesNotThrow(() => assertProductionMigrationConnection(`${base}?sslmode=require`));
  assert.throws(() => assertProductionMigrationConnection(`${base}?host=unrelated.invalid`), /ambiguous/);
  assert.throws(() => assertProductionMigrationConnection(`${base}?dbname=another`), /ambiguous/);
  assert.throws(() => assertProductionMigrationConnection(base.replace(ref, "another-project")), /invalid/);
});

test("the transient tool runner fails before touching production if the host lacks safe headroom", () => {
  const limits = { arch: "x64", availableMemoryMiB: 817, freeDiskMiB: 21077 };
  assert.doesNotThrow(() => assertPortableResources(limits));
  assert.throws(() => assertPortableResources({ ...limits, availableMemoryMiB: 600 }), /insufficient/);
  assert.throws(() => assertPortableResources({ ...limits, freeDiskMiB: 1024 }), /insufficient/);
  assert.throws(() => assertPortableResources({ ...limits, arch: "arm64" }), /architecture/);
});

test("source password is confined to an exact pgpass entry with literal escaping", () => {
  const params = productionBackupConnection(uri.replace("fixture%2Bpassword", "one%3Atwo%5Cthree"), "/etc/ssl/certs/ca-certificates.crt");
  assert.equal(pgPassLine(params), `aws-0-ap-southeast-1.pooler.supabase.com:5432:postgres:postgres.${ref}:one\\:two\\\\three\n`);
  assert.throws(() => pgPassLine({ ...params, PGPASSWORD: "one\n*:*:any:any:two" }), /invalid/);
});

test("only a same-release archive independently restored to the old marker can unlock the migration", () => {
  const expectedSha = "a".repeat(40);
  const receipt = { releaseSha: expectedSha, createdAt: "2026-11-29T14:00:00.000Z", sourceSchema: "202611270005", restoredSchema: "202611270005", archiveDigest: "b".repeat(64), recipient: "age1qg3dyea0v7ya0cxxzj0fm8", restoreVerified: true };
  const now = new Date("2026-11-29T14:30:00.000Z");
  const valid = (candidate = receipt, sha = expectedSha, time = now, recipient = receipt.recipient) => verifiedBackupReceipt(candidate, sha, time, recipient);
  assert.equal(valid(), true);
  assert.equal(valid({ ...receipt, restoreVerified: false }), false);
  assert.equal(valid({ ...receipt, restoredSchema: "202611290007" }), false);
  assert.equal(valid({ ...receipt, archiveDigest: null }), false);
  assert.equal(valid(receipt, "c".repeat(40)), false);
  assert.equal(valid(receipt, expectedSha, new Date("2026-11-29T13:59:00Z")), false);
  assert.equal(valid(receipt, expectedSha, new Date("2026-11-30T14:00:01Z")), false);
  assert.equal(valid(receipt, expectedSha, now, "age1someotherpublickey"), false);
});
