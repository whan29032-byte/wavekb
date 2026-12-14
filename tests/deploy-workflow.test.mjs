import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { createYouTubeDatabase } from "./helpers/youtube-sync-database.mjs";

// Reuse ESLint's already-installed YAML parser; no new runtime dependency.
const webRequire = createRequire(new URL("../apps/web/package.json", import.meta.url));
const yaml = createRequire(webRequire.resolve("eslint"))("js-yaml");
const workflow = yaml.load(fs.readFileSync(new URL("../.github/workflows/deploy-next-production.yml", import.meta.url), "utf8"));
const steps = workflow.jobs["build-and-deploy"].steps;
const backendWorkflow = yaml.load(fs.readFileSync(new URL("../.github/workflows/deploy-backend-production.yml", import.meta.url), "utf8"));
const backendSteps = backendWorkflow.jobs["migrate-and-deploy"].steps;
const backupWorkflow = yaml.load(fs.readFileSync(new URL("../.github/workflows/backup-database-production.yml", import.meta.url), "utf8"));
const backupSteps = backupWorkflow.jobs.backup.steps;
const backupFixture = yaml.load(fs.readFileSync(new URL("../.github/workflows/verify-database-backup.yml", import.meta.url), "utf8"));
const fixtureSteps = [...backupFixture.jobs["synthetic-restore"].steps, ...backupFixture.jobs["portable-restore"].steps];
const diagnosticWorkflow = yaml.load(fs.readFileSync(new URL("../.github/workflows/diagnose-next-production.yml", import.meta.url), "utf8"));
const diagnosticSteps = diagnosticWorkflow.jobs.diagnose.steps;
const mailWorkflow = yaml.load(fs.readFileSync(new URL("../.github/workflows/verify-mentor-email-delivery.yml", import.meta.url), "utf8"));
const mailSteps = mailWorkflow.jobs["verify-mail"].steps;
const releaseVerificationWorkflowPath = new URL("../.github/workflows/verify-release.yml", import.meta.url);
const verificationWorkflow = yaml.load(fs.readFileSync(releaseVerificationWorkflowPath, "utf8"));
const publicVerificationWorkflow = yaml.load(fs.readFileSync(new URL("../.github/workflows/deploy-static-production.yml", import.meta.url), "utf8"));
const discordConfigurationWorkflow = yaml.load(fs.readFileSync(new URL("../.github/workflows/configure-discord-production.yml", import.meta.url), "utf8"));
const verificationSteps = verificationWorkflow.jobs.verify.steps;
const publicVerificationSteps = publicVerificationWorkflow.jobs.verify.steps;
const discordConfigurationSteps = discordConfigurationWorkflow.jobs["configure-discord"].steps;

test("persistent candidate runs owned standalone SQLite browser and worker gates before upload", () => {
  const upload = steps.findIndex((step) => step.id === "upload");
  const fixture = steps.findIndex((step) => step.env?.TLINE_E2E_FIXTURE === "1");
  assert.ok(fixture >= 0 && fixture < upload);
  assert.equal(steps[fixture].env.TLINE_E2E_STANDALONE, "1");
  assert.equal(steps[fixture].env.PLAYWRIGHT_BASE_URL, undefined);
  assert.match(steps[fixture].run, /e2e\/tline.acceptance.spec.ts/);
  assert.ok(!/--workers=2/.test(steps[fixture].run));
  assert.ok(steps.findIndex((step) => /tline:worker:smoke/.test(step.run ?? "")) < upload);
  const probe = steps.findIndex((step) => /scripts\/probe-tline-runtime.mjs/.test(step.run ?? ""));
  assert.ok(probe >= 0 && probe < upload);
  assert.match(steps[probe].run, /ssh -i/);
  assert.ok(!steps[probe].env.TLINE_API_KEY, "runtime preflight never receives provider secret");
});

test("every emitted workflow shell program parses before a runner can execute it", () => {
  for (const step of [...steps, ...backendSteps, ...backupSteps, ...fixtureSteps, ...diagnosticSteps, ...mailSteps, ...verificationSteps, ...publicVerificationSteps, ...discordConfigurationSteps].filter((item) => item.run)) {
    const result = spawnSync("bash", ["-n"], { input: step.run, encoding: "utf8" });
    assert.equal(result.status, 0, `${step.name}: ${result.stderr}`);
  }
});

test("the actual production gate requires a verified receipt and seven minutes of safe Edge on the first Academy cutover", () => {
  const guard = backendSteps.find((step) => step.name.startsWith("Verify recovery-only mentor Edge"));
  const sha = "a".repeat(40);
  const probes = `
curl() {
  case "$*" in
    *wavekb_schema_version*) printf '"%s"\\n' "$FIXTURE_SCHEMA" ;;
    *mentor-checkout*) echo 'edge-probe' >&2; test "$FIXTURE_EDGE" = true || return 22; printf 'x-wavekb-mentor-checkout: recovery-only-v1\\r\\n' ;;
    *) return 22 ;;
  esac
}
ssh() { command cat > /dev/null; echo 'receipt-verified' >&2; test "$FIXTURE_RECEIPT" = true; }
sleep() { echo "drain-$1" >&2; }
`;
  const run = (overrides = {}) => spawnSync("bash", ["-c", probes + guard.run], { encoding: "utf8", env: {
    ...process.env, GITHUB_SHA: sha, GITHUB_OUTPUT: "/dev/null", ACADEMY_BACKUP_VERIFIED: "true", ACADEMY_BACKUP_RECEIPT: `${sha}-${"b".repeat(16)}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture-key",
    FIXTURE_SCHEMA: "202611270005", FIXTURE_EDGE: "true", FIXTURE_RECEIPT: "true", DEPLOY_USER: "deploy", DEPLOY_HOST: "unused.invalid", ...overrides,
  } });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stderr.match(/receipt-verified/g)?.length, 1);
  assert.equal(first.stderr.match(/edge-probe/g)?.length, 8);
  assert.equal(first.stderr.match(/drain-60/g)?.length, 7);
  for (const failure of [
    { ACADEMY_BACKUP_RECEIPT: "" }, { FIXTURE_RECEIPT: "false" }, { FIXTURE_EDGE: "false" }, { FIXTURE_SCHEMA: "202611270004" },
    { GITHUB_SHA: "invalid" }, { DEPLOY_USER: "invalid user" }, { FIXTURE_SCHEMA: "202612140002" },
  ]) {
    assert.notEqual(run(failure).status, 0, JSON.stringify(failure));
  }
  for (const marker of ["202611290007", "202612140001"]) {
    const rerun = run({ FIXTURE_SCHEMA: marker, ACADEMY_BACKUP_VERIFIED: "false", ACADEMY_BACKUP_RECEIPT: "" });
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.equal(rerun.stderr.trim(), "edge-probe");
  }
});

test("full book and real image completion gates run before upload and before finalizing production without retries", () => {
  const upload = steps.findIndex((step) => step.id === "upload");
  const finalize = steps.findIndex((step) => /Finalize only/.test(step.name));
  const local = steps.findIndex((step) => /Verify local critical browser journeys/.test(step.name));
  const live = steps.findIndex((step) => /Verify production version and read-only browser journeys/.test(step.name));
  assert.ok(local >= 0 && local < upload && live > upload && live < finalize);
  for (const index of [local, live]) {
    for (const file of ["eleventh-edition-reading", "core-book-illustrations", "book-reading-navigation", "knowledge-reading-content", "natural-law-illustrations", "knowledge-image-delivery"]) {
      assert.ok(steps[index].run.includes(`e2e/${file}.spec.ts`), `Missing ${file} completion gate`);
    }
    assert.match(steps[index].run, /--workers=2 --retries=0/);
    assert.match(steps[index].run, /e2e\/reading-image-worker\.spec\.ts/);
  }
  assert.match(steps[live].run, /--grep 'real first-visit reading-worker delivery' --workers=2 --retries=0/);
});

test("candidate owns its actual Node process, validates the exact SHA and retains failed browser evidence", () => {
  const local = steps.find((step) => /Verify local critical browser journeys/.test(step.name));
  assert.match(local.run, /node apps\/web\/\.next\/standalone\/apps\/web\/server\.js[^\n]* &/);
  assert.match(local.run, /kill -0 "\$candidate_pid"/);
  assert.match(local.run, /assert\.equal\(health\.deployment, process\.env\.DEPLOYMENT_VERSION\)/);
  assert.match(local.run, /tail -n 200 \/tmp\/wavekb-candidate-acceptance\.log/);
  assert.match(local.run, /wait "\$candidate_pid"/);
  assert.match(local.run, /e2e\/navigation\.spec\.ts e2e\/book-navigation-hydration\.spec\.ts --workers=2 --retries=0/);
  const evidence = steps.find((step) => /Preserve failed local browser evidence/.test(step.name));
  assert.equal(evidence.if, "failure()");
  assert.equal(evidence.uses, "actions/upload-artifact@v4");
  assert.equal(evidence.with["retention-days"], 3);
  assert.match(evidence.with.path, /apps\/web\/test-results\//);
  assert.match(evidence.with.path, /wavekb-candidate-acceptance\.log/);
  assert.doesNotMatch(JSON.stringify(evidence), /secrets\.|\.env|\.sqlite/);
  const live = steps.find((step) => /Verify production version and read-only browser journeys/.test(step.name));
  assert.doesNotMatch(live.run, /book-navigation-hydration/);
});

test("YouTube worker is optional, secret-free in deployment and covered by rollback", () => {
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const contracts = backendSteps.find((step) => /Verify gateway and deployment contracts/.test(step.name));
  assert.match(contracts.run, /youtube-sync-postgres\.test\.mjs/);
  assert.match(contracts.run, /youtube-policy-consent-postgres\.test\.mjs/);
  assert.match(activation.run, /units=\([^)]*elliott-wave-youtube-sync\.service/);
  assert.match(activation.run, /try-restart elliott-wave-youtube-sync\.service \|\| true/);
  assert.match(activation.run, /is-active elliott-wave-youtube-sync\.service/);
  const unit = fs.readFileSync(new URL("../deployment/systemd/elliott-wave-youtube-sync.service", import.meta.url), "utf8");
  assert.match(unit, /ExecStart=\/usr\/bin\/node src\/youtube-sync-worker\.ts/);
  assert.match(unit, /ProtectSystem=strict/);
  assert.match(unit, /DynamicUser=yes/);
  assert.doesNotMatch(JSON.stringify(backendSteps), /YOUTUBE_OAUTH_CLIENT_SECRET|YOUTUBE_TOKEN_MASTER_KEY/);
});

test("private research activation is opt-in, validated before restart and exactly rolled back", () => {
  const inputs = (backendWorkflow.on ?? backendWorkflow.true).workflow_dispatch.inputs;
  assert.equal(inputs.private_research.default, "preserve");
  assert.deepEqual(inputs.private_research.options, ["preserve", "enable", "disable"]);
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const contracts = backendSteps.find((step) => /Verify gateway and deployment contracts/.test(step.name));
  assert.match(contracts.run, /hermes-theory-artifact\.test\.mjs/);
  assert.match(contracts.run, /hermes-private-research-postgres\.test\.mjs/);
  assert.match(activation.run, /case "\$PRIVATE_RESEARCH" in preserve\|enable\|disable/);
  assert.match(activation.run, /if test "\$PRIVATE_RESEARCH" != preserve/);
  assert.match(activation.run, /configure-runtime\.ts[\s\S]*--env-file \/etc\/elliott-wave\/gateway\.env[\s\S]*--backup-file "\$\{backup_root\}\/gateway\.env"/);
  assert.match(activation.run, /install -m 0600 "\$\{backup_root\}\/gateway\.env" "\$environment_rollback"/);
  assert.match(activation.run, /mv -Tf "\$environment_rollback" \/etc\/elliott-wave\/gateway\.env/);
  assert.doesNotMatch(activation.run, /cp[^\n]*gateway\.env[^\n]* \/etc\/elliott-wave\/gateway\.env/);
  const invocation = activation.run.indexOf('sudo /usr/bin/node -- "${release_dir}/src/research/configure-runtime.ts"');
  const candidateRestart = activation.run.lastIndexOf("sudo systemctl restart elliott-wave-gateway.service");
  assert.ok(invocation > activation.run.indexOf("trap rollback ERR") && invocation < candidateRestart);
  assert.doesNotMatch(activation.run, /MEMBERSHIP_MANAGED_AI_ENABLED|AI_SECRET_MASTER_KEY|DEEPSEEK_API_KEY/);
});

test("managed AI activation is separately opt-in, shares the owned env and restores the original worker state", () => {
  const inputs = (backendWorkflow.on ?? backendWorkflow.true).workflow_dispatch.inputs;
  assert.equal(inputs.managed_ai.default, "preserve");
  assert.deepEqual(inputs.managed_ai.options, ["preserve", "enable", "disable"]);
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  assert.equal(activation.env.MANAGED_AI, "${{ inputs.managed_ai }}");
  assert.match(activation.run, /case "\$MANAGED_AI" in preserve\|enable\|disable/);
  assert.match(activation.run, /MANAGED_AI='\$\{MANAGED_AI\}' bash -s/);
  assert.match(activation.run, /if test "\$PRIVATE_RESEARCH" != preserve \|\| test "\$MANAGED_AI" != preserve/);
  assert.match(activation.run, /runtime_arguments=\(--managed-ai "\$MANAGED_AI"\)/);
  assert.match(activation.run, /--backup-file "\$\{backup_root\}\/gateway\.env" "\$\{runtime_arguments\[@\]\}"/);
  assert.match(activation.run, /case "\$worker_state" in active\) worker_was_active=1 ;; inactive\) worker_was_active=0/);
  assert.match(activation.run, /if test "\$MANAGED_AI" = enable \|\| test "\$worker_was_active" -eq 1; then\n\s*sudo systemctl restart elliott-wave-ai-worker\.service/);
  assert.match(activation.run, /if test "\$MANAGED_AI" = enable \|\| test "\$worker_was_active" -eq 1; then\n\s*test "\$\(sudo systemctl is-active elliott-wave-ai-worker\.service\)" = active\n\s*elif sudo systemctl is-active --quiet elliott-wave-ai-worker\.service; then/);
  assert.match(activation.run, /worker_restored=0[\s\S]*if sudo systemctl start elliott-wave-ai-worker\.service && sudo systemctl is-active --quiet elliott-wave-ai-worker\.service; then worker_restored=1; fi[\s\S]*if sudo systemctl stop elliott-wave-ai-worker\.service && ! sudo systemctl is-active --quiet elliott-wave-ai-worker\.service; then worker_restored=1; fi/);
  assert.match(activation.run, /if test "\$worker_restored" -eq 1; then sudo rm -f "\$pause_marker"; fi/);
  assert.doesNotMatch(activation.run, /systemctl (?:enable|disable)(?: --now)? elliott-wave-ai-worker\.service/);
  for (const name of ["elliott-wave-gateway.service", "elliott-wave-ai-worker.service"]) {
    const unit = fs.readFileSync(new URL(`../deployment/systemd/${name}`, import.meta.url), "utf8");
    assert.match(unit, /^EnvironmentFile=\/etc\/elliott-wave\/gateway\.env$/m);
  }
});

test("multi-exchange trading cutover is explicit, fail-closed and covered by exact environment rollback", () => {
  const inputs = (backendWorkflow.on ?? backendWorkflow.true).workflow_dispatch.inputs;
  for (const input of ["trading_cutover", "trading_provider_binance", "trading_provider_okx", "trading_provider_bybit", "trading_provider_bitget", "trading_provider_exness"]) {
    assert.equal(inputs[input].default, "preserve");
    assert.deepEqual(inputs[input].options, ["preserve", "enable", "disable"]);
  }
  const contracts = backendSteps.find((step) => /Verify gateway and deployment contracts/.test(step.name));
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  assert.equal(inputs.trading_public_strategies.default, "preserve");
  assert.deepEqual(inputs.trading_public_strategies.options, ["preserve", "enable", "disable"]);
  assert.equal(activation.env.TRADING_PUBLIC_STRATEGIES, "${{ inputs.trading_public_strategies }}");
  assert.match(activation.run, /TRADING_PUBLIC_STRATEGIES_ENABLED/);
  assert.match(activation.run, /health\.features\?\.trading_public_strategies/);
  assert.match(contracts.run, /multi-exchange-trading-postgres\.test\.mjs/);
  assert.match(contracts.run, /trading-release-preflight\.test\.mjs/);
  assert.match(contracts.run, /public-strategy-snapshots-postgres\.test\.mjs/);
  assert.match(contracts.run, /trading-release-preflight\.mjs --static/);
  assert.equal(activation.env.TRADING_CUTOVER, "${{ inputs.trading_cutover }}");
  assert.match(activation.run, /for trading_action in "\$TRADING_CUTOVER" "\$TRADING_BINANCE" "\$TRADING_OKX" "\$TRADING_BYBIT" "\$TRADING_BITGET" "\$TRADING_EXNESS"/);
  for (const [provider, input] of [["BINANCE", "binance"], ["OKX", "okx"], ["BYBIT", "bybit"], ["BITGET", "bitget"], ["EXNESS", "exness"]]) {
    assert.equal(activation.env[`TRADING_${provider}`], `\${{ inputs.trading_provider_${input} }}`);
  }
  assert.match(activation.run, /TRADING_WORKBENCH_V2_ENABLED/);
  for (const provider of ["BINANCE", "OKX", "BYBIT", "BITGET", "EXNESS"]) {
    assert.match(activation.run, new RegExp(`TRADING_PROVIDER_${provider}_ENABLED`));
  }
  assert.match(activation.run, /install -m 0600 \/etc\/elliott-wave\/gateway\.env "\$\{backup_root\}\/gateway\.env"/);
  assert.match(activation.run, /mv -Tf "\$environment_rollback" \/etc\/elliott-wave\/gateway\.env/);
  assert.match(activation.run, /release-preflight\.mjs" --runtime-file/);
  assert.match(activation.run, /trading-runtime-observation\.json/);
  assert.equal(activation.env.EXPECTED_SCHEMA_VERSION, "${{ steps.database_schema.outputs.marker }}");
  assert.match(activation.run, /expectedSchemaVersion: schemaVersion, schemaVersion/);
  assert.doesNotMatch(activation.run, /test "\$rollback_sha" != "\$RELEASE_SHA"/);
  assert.match(activation.run, /sameCodeRollback: releaseSha === rollbackTarget/);
  assert.match(activation.run, /enabled-state[\s\S]*active-state/);
  assert.match(activation.run, /case "\$trading_enabled_state"[\s\S]*systemctl enable[\s\S]*systemctl disable/);
  assert.match(activation.run, /case "\$trading_active_state"[\s\S]*systemctl start[\s\S]*systemctl stop/);
  assert.doesNotMatch(activation.run, /api[_-]?key|secret[_-]?key|private[_-]?key/i);
});

test("web release follows the Gateway-owned cutover and requires authenticated trading acceptance", () => {
  const contracts = steps.find((step) => /Verify the release candidate/.test(step.name));
  const local = steps.find((step) => /Verify local critical browser journeys/.test(step.name));
  const packageStep = steps.find((step) => /Package the accepted standalone application/.test(step.name));
  const production = steps.find((step) => /required authenticated trading workbench acceptance/.test(step.name));
  assert.match(contracts.run, /trading-release-preflight\.mjs --static/);
  assert.equal(workflow.env.TRADING_WORKBENCH_V2_ENABLED, undefined);
  assert.match(local.run, /e2e\/trading-workbench\.spec\.ts/);
  assert.doesNotMatch(packageStep.run, /TRADING_WORKBENCH_V2_DEFAULT|TRADING_WORKBENCH_V2_ENABLED/);
  assert.match(production.run, /e2e\/trading-workbench\.spec\.ts/);
  assert.equal(production.if, undefined);
  assert.equal(production.env.TRADING_LIVE_ACCEPTANCE, "1");
  assert.equal(production.env.E2E_POSTING_IDENTIFIER, "${{ secrets.E2E_POSTING_IDENTIFIER }}");
});

test("the activation updates public sharing independently and accepts the gateway's matching flag", (t) => {
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  assert.equal((backendWorkflow.on ?? backendWorkflow.true).workflow_dispatch.inputs.trading_fill_chart_scope?.default, "preserve");
  assert.equal(activation.env.TRADING_FILL_CHART_SCOPE, "${{ inputs.trading_fill_chart_scope }}");
  const update = activation.run.match(/"\$TRADING_PUBLIC_STRATEGIES" <<'NODE'\n([\s\S]*?)\nNODE/)?.[1];
  const verify = activation.run.match(/if curl [^\n]*\/health \| \/usr\/bin\/node -e '\n([\s\S]*?)\n\s*' "\$RELEASE_SHA" "\$public_strategies_enabled"/)?.[1];
  assert.ok(update);
  assert.ok(verify);

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "wavekb-public-flag-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const envFile = path.join(temp, "gateway.env");
  const privateSettings = "TRADING_WORKBENCH_V2_ENABLED=false\nTRADING_FILL_CHART_ENABLED=true\nTRADING_PROVIDER_BINANCE_ENABLED=true\n";
  fs.writeFileSync(envFile, privateSettings);
  for (const [action, flag] of [["enable", "true"], ["disable", "false"]]) {
    const change = spawnSync(process.execPath, ["--input-type=module", "-", envFile,
      "preserve", ...Array(6).fill("preserve"), action], { encoding: "utf8", input: update });
    assert.equal(change.status, 0, change.stderr);
    assert.equal(fs.readFileSync(envFile, "utf8"), `${privateSettings}TRADING_PUBLIC_STRATEGIES_ENABLED=${flag}\n`);
  }

  for (const [scope, enable, pilot] of [["12345", "true", "12345"], ["all", "true", ""], ["disabled", "false", ""]]) {
    const change = spawnSync(process.execPath, ["--input-type=module", "-", envFile,
      scope, ...Array(7).fill("preserve")], { encoding: "utf8", input: update });
    assert.equal(change.status, 0, change.stderr);
    const applied = fs.readFileSync(envFile, "utf8");
    assert.match(applied, new RegExp(`^TRADING_FILL_CHART_ENABLED=${enable}$`, "m"));
    assert.match(applied, new RegExp(`^TRADING_FILL_CHART_PILOT_UIDS=${pilot}$`, "m"));
    assert.match(applied, /^TRADING_PROVIDER_BINANCE_ENABLED=true$/m);
    assert.match(applied, /^TRADING_PUBLIC_STRATEGIES_ENABLED=false$/m);
  }
  const existing = fs.readFileSync(envFile, "utf8");
  const invalid = spawnSync(process.execPath, ["--input-type=module", "-", envFile,
    "012345", ...Array(7).fill("preserve")], { encoding: "utf8", input: update });
  assert.notEqual(invalid.status, 0);
  assert.equal(fs.readFileSync(envFile, "utf8"), existing);

  const sha = "a".repeat(40);
  for (const [expectedFlag, actualFlag, accepted] of [
    ["false", undefined, true], ["true", true, true], ["false", true, false], ["true", undefined, false],
  ]) {
    const health = { deployment: sha, features: { trading_fill_chart: true, trading_public_strategies: actualFlag } };
    const acceptance = spawnSync(process.execPath, ["-e", verify, sha, expectedFlag],
      { encoding: "utf8", input: JSON.stringify(health) });
    assert.equal(acceptance.status, accepted ? 0 : 1, acceptance.stderr);
  }
  for (const [scope, chart, pilot, accepted] of [
    ["12345", false, true, true], ["12345", true, false, false],
    ["all", true, false, true], ["all", false, true, false], ["disabled", false, false, true],
  ]) {
    const health = { deployment: sha, features: { trading_public_strategies: true,
      trading_fill_chart: chart, trading_fill_chart_pilot: pilot } };
    const acceptance = spawnSync(process.execPath, ["-e", verify, sha, "true", scope],
      { encoding: "utf8", input: JSON.stringify(health) });
    assert.equal(acceptance.status, accepted ? 0 : 1, acceptance.stderr);
  }
});

test("backend release installs and verifies the daily Discord market settlement timer", () => {
  const upload = backendSteps.find((step) => /Upload gateway archive and systemd units/.test(step.name));
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  for (const unit of ["elliott-wave-discord-game-settlement.service", "elliott-wave-discord-game-settlement.timer"]) {
    assert.match(upload.run, new RegExp(unit.replaceAll(".", "\\.")));
    assert.match(activation.run, new RegExp(unit.replaceAll(".", "\\.")));
  }
  assert.match(activation.run, /systemctl enable --now elliott-wave-discord-game-settlement\.timer/);
  assert.match(activation.run, /systemctl start elliott-wave-discord-game-settlement\.service/);
  assert.match(activation.run, /is-active elliott-wave-discord-game-settlement\.timer/);

  const timer = fs.readFileSync(new URL("../deployment/systemd/elliott-wave-discord-game-settlement.timer", import.meta.url), "utf8");
  assert.match(timer, /OnCalendar=\*-\*-\* 14:00:00 UTC/);
  assert.match(timer, /Persistent=true/);
});

test("trading rollback restores enabled and active state instead of unconditionally starting units", () => {
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const start = activation.run.indexOf('for trading_unit in elliott-wave-trading-sync.service elliott-wave-trading-sync.timer; do', activation.run.indexOf("sudo systemctl daemon-reload"));
  const end = activation.run.indexOf("  done", start) + "  done".length;
  assert.ok(start > 0 && end > start);
  const operation = activation.run.slice(start, end);
  for (const [enabled, active, expected] of [
    ["enabled", "active", ["enable", "start"]],
    ["disabled", "inactive", ["disable", "stop"]],
    ["static", "inactive", ["is-enabled", "stop"]],
  ]) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "wavekb-trading-state-"));
    try {
      for (const unit of ["elliott-wave-trading-sync.service", "elliott-wave-trading-sync.timer"]) {
        fs.writeFileSync(path.join(directory, `${unit}.enabled-state`), `${enabled}\n`);
        fs.writeFileSync(path.join(directory, `${unit}.active-state`), `${active}\n`);
      }
      const program = `set -eu
backup_root="$WAVEKB_STATE_ROOT"
sudo() {
  if test "$1" = cat; then command cat "$2"; return; fi
  if test "$1" = systemctl && test "$2" = is-enabled; then printf '%s\\n' static; printf '%s\\n' "$2" >> "$WAVEKB_STATE_LOG"; return; fi
  if test "$1" = systemctl; then printf '%s\\n' "$2" >> "$WAVEKB_STATE_LOG"; return; fi
  return 1
}
${operation}`;
      const log = path.join(directory, "calls.log");
      const result = spawnSync("bash", ["-c", program], { env: { PATH: process.env.PATH, WAVEKB_STATE_ROOT: directory, WAVEKB_STATE_LOG: log }, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      const calls = fs.readFileSync(log, "utf8").trim().split(/\r?\n/);
      assert.deepEqual(calls, [...expected, ...expected]);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  }
});

test("real shell toggle selection invokes one operation only and preserves the private flag for managed-only changes", () => {
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const start = activation.run.indexOf('if test "$PRIVATE_RESEARCH" != preserve || test "$MANAGED_AI" != preserve; then');
  const end = activation.run.indexOf('if test "$TRADING_CUTOVER" != preserve || test "$TRADING_BINANCE" != preserve', start);
  assert.ok(start > 0 && end > start);
  const operation = activation.run.slice(start, end);
  for (const privateResearch of ["preserve", "enable", "disable"]) for (const managedAi of ["preserve", "enable", "disable"]) {
    const program = `set -eu
PRIVATE_RESEARCH="$WAVEKB_TEST_PRIVATE"
MANAGED_AI="$WAVEKB_TEST_MANAGED"
release_dir=/fixture/release
backup_root=/fixture/backup
sudo() { printf '%s\\n' "$@"; }
${operation}`;
    const result = spawnSync("bash", ["-c", program], { env: { PATH: process.env.PATH, WAVEKB_TEST_PRIVATE: privateResearch, WAVEKB_TEST_MANAGED: managedAi }, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    if (privateResearch === "preserve" && managedAi === "preserve") { assert.equal(result.stdout, ""); continue; }
    const args = result.stdout.trim().split("\n");
    assert.equal(args.filter((arg) => arg.endsWith("configure-runtime.ts")).length, 1);
    assert.equal(args[args.indexOf("--managed-ai") + 1], managedAi);
    assert.equal(args.includes("--enable-private"), privateResearch !== "preserve");
    if (privateResearch !== "preserve") assert.equal(args[args.indexOf("--enable-private") + 1], String(privateResearch === "enable"));
  }
});

test("real rollback worker branch restores the exact pre-cutover active state without changing autostart", () => {
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const operation = activation.run.match(/worker_restored=0[\s\S]*?if test "\$worker_restored" -eq 1; then sudo rm -f "\$pause_marker"; fi/)?.[0];
  assert.ok(operation);
  assert.match(operation, /systemctl start elliott-wave-ai-worker\.service && sudo systemctl is-active --quiet elliott-wave-ai-worker\.service/);
  assert.match(operation, /systemctl stop elliott-wave-ai-worker\.service && ! sudo systemctl is-active --quiet elliott-wave-ai-worker\.service/);
  assert.doesNotMatch(operation, /systemctl (?:enable|disable)/);
});

test("failed rollback worker restoration retains the pause marker for the always recovery", () => {
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const operation = activation.run.match(/worker_restored=0[\s\S]*?if test "\$worker_restored" -eq 1; then sudo rm -f "\$pause_marker"; fi/)?.[0];
  assert.ok(operation);
  for (const wasActive of [0, 1]) for (const failRestore of [0, 1]) {
    const program = `set -eu
worker_was_active="$WAVEKB_TEST_ACTIVE"
pause_marker="$(mktemp)"
service_state_file="$(mktemp)"
printf '0\\n' > "$service_state_file"
sudo() {
  if test "$1" = systemctl; then
    case "$2" in
      start) test "$WAVEKB_TEST_FAIL" -eq 0 || return 7; printf '1\\n' > "$service_state_file" ;;
      stop) test "$WAVEKB_TEST_FAIL" -eq 0 || return 7; printf '0\\n' > "$service_state_file" ;;
      is-active) test "$(cat "$service_state_file")" -eq 1 ;;
      *) return 9 ;;
    esac
  else
    command "$@"
  fi
}
${operation}
if test -e "$pause_marker"; then printf 'MARKER\\n'; else printf 'CLEARED\\n'; fi
rm -f "$pause_marker" "$service_state_file"`;
    const result = spawnSync("bash", ["-c", program], { env: { PATH: process.env.PATH, WAVEKB_TEST_ACTIVE: String(wasActive), WAVEKB_TEST_FAIL: String(failRestore) }, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), failRestore ? "MARKER" : "CLEARED");
  }
});

test("environment rollback never truncates the live file when copying its backup fails", () => {
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const rollback = activation.run.match(/if sudo test -f "\$\{backup_root\}\/gateway\.env"; then[\s\S]*?\n\s*fi/)?.[0];
  assert.ok(rollback);
  for (const failCopy of [false, true]) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "wavekb-env-rollback-"));
    try {
      const backup = path.join(directory, "backup"); fs.mkdirSync(backup);
      fs.writeFileSync(path.join(backup, "gateway.env"), "ORIGINAL=safe\n", { mode: 0o600 });
      const live = path.join(directory, "gateway.env");
      fs.writeFileSync(live, "CANDIDATE=safe\n", { mode: 0o600 });
      const shellBackup = backup.replaceAll("\\", "/");
      const shellDirectory = directory.replaceAll("\\", "/");
      // GNU mv -T is exercised unchanged on the production Linux CI runner.
      // macOS's BSD mv omits -T; both fixture targets are verified regular files.
      const platformMove = process.platform === "darwin" ? 'mv() { test "$1" = -Tf; command mv -f "$2" "$3"; }' : "";
      const program = `set -eu\nbackup_root="${shellBackup}"\nrelease_id=fixture\nsudo() { "$@"; }\n${platformMove}\n${failCopy ? 'install() { head -c 1 "$3" > "$4"; return 9; }' : ""}\n${rollback.replaceAll("/etc/elliott-wave", shellDirectory)}`;
      const result = spawnSync("bash", ["-c", program], { encoding: "utf8" });
      assert.equal(result.status, failCopy ? 9 : 0, result.stderr);
      assert.equal(fs.readFileSync(live, "utf8"), failCopy ? "CANDIDATE=safe\n" : "ORIGINAL=safe\n");
      assert.equal(fs.readFileSync(path.join(backup, "gateway.env"), "utf8"), "ORIGINAL=safe\n");
      if (process.platform !== "win32") assert.equal(fs.statSync(live).mode & 0o777, 0o600);
      else assert.equal(fs.statSync(live).isFile(), true, "Windows cannot represent the Linux 0600 mode exactly");
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  }
});

test("one email test is opt-in, isolated from real orders and idempotent across reruns", () => {
  const inputs = (mailWorkflow.on ?? mailWorkflow.true).workflow_dispatch.inputs;
  assert.equal(inputs.operation.default, "check-config");
  assert.equal(mailWorkflow.concurrency["cancel-in-progress"], false);
  const validation = mailSteps.find((step) => /Validate the narrow operation/.test(step.name));
  const run = mailSteps.find((step) => /Run the isolated mail verifier/.test(step.name));
  assert.match(validation.run, /SEND_ONE_TEST_EMAIL/);
  assert.match(run.run, /wavekb-email-smoke:/);
  assert.doesNotMatch(run.run, /GITHUB_RUN_ATTEMPT|\bpsql\b|mentor_orders|mentor-notification-worker/);
  assert.doesNotMatch(JSON.stringify(mailSteps), /MENTOR_EMAIL_API_KEY|MENTOR_EMAIL_FROM/);
});

test("disposable mentor account diagnostics require explicit opt-in and do not run on release diagnostics", () => {
  const inputs = (diagnosticWorkflow.on ?? diagnosticWorkflow.true).workflow_dispatch.inputs;
  assert.equal(inputs.operation.default, "release");
  const account = diagnosticSteps.find((step) => /disposable ordinary mentor buyer/.test(step.name));
  const release = diagnosticSteps.find((step) => /Read allow-listed retained release state/.test(step.name));
  assert.equal(account.if, "inputs.operation == 'mentor-account'");
  assert.equal(release.if, "inputs.operation == 'release'");
  assert.match(account.run, /test "\$ACCOUNT_CONFIRMATION" = CREATE_DISPOSABLE_MENTOR_AUDIT_ACCOUNT/);
  assert.match(account.run, /scripts\/mentor-account-audit\.mjs/);
  assert.match(account.run, /gha-\$\{GITHUB_RUN_ID\}-\$\{GITHUB_RUN_ATTEMPT\}/);
  assert.doesNotMatch(account.run, /gateway\.env|mentor_orders|submit_mentor|\bpsql\b/);
});

test("backend deployment migrates only the exact predecessor schema before upload and rolls gateway code back on activation failure", () => {
  const contractVerification = backendSteps.find((step) => /Verify gateway and deployment contracts/.test(step.name));
  const hostPreflight = backendSteps.findIndex((step) => /Verify gateway host/.test(step.name));
  const schemaGate = backendSteps.findIndex((step) => /schema marker/.test(step.name));
  const upload = backendSteps.findIndex((step) => /Upload gateway archive/.test(step.name));
  const activation = backendSteps.findIndex((step) => /Activate gateway/.test(step.name));
  const publicSchemaCheck = backendSteps.findIndex((step) => /Verify the public schema marker/.test(step.name));
  assert.ok(hostPreflight >= 0 && hostPreflight < schemaGate && schemaGate < publicSchemaCheck && publicSchemaCheck < upload && upload < activation);
  assert.match(contractVerification.run, /trading-leaderboard-postgres\.test\.mjs/);
  assert.match(contractVerification.run, /trade-chart-private-postgres\.test\.mjs/);
  for (const filename of ["admin-mentor-publish-postgres", "mentor-service-lifecycle-postgres", "admin-payment-hardening-postgres", "mentor-payment-webhook", "mentor-checkout-function", "membership-foundation-postgres", "membership-commerce-postgres", "membership-payment-functions", "membership-benefits-postgres", "membership-wallet-postgres", "membership-wallet-functions"]) {
    assert.ok(contractVerification.run.includes(`tests/${filename}.test.mjs`), `${filename} must gate backend migration and upload`);
  }
  assert.match(backendSteps[schemaGate].run, /schema_before=.*wavekb_schema_version/);
  assert.match(backendSteps[schemaGate].run, /202609090002\)[\s\S]*202609100001_reward_lottery_manual_fulfillment\.sql[\s\S]*202610080001_admin_custom_trading_display\.sql/);
  assert.match(backendSteps[schemaGate].run, /202609100001\)[\s\S]*202610080001_admin_custom_trading_display\.sql/);
  assert.match(backendSteps[schemaGate].run, /202610080001\)[\s\S]*202610080002_mentor_checkout_recovery\.sql[\s\S]*202610080003_mentor_payment_notifications\.sql/);
  assert.match(backendSteps[schemaGate].run, /202610080003\)[\s\S]*202610080004_youtube_auto_posts\.sql/);
  assert.match(backendSteps[schemaGate].run, /202610080004\)[\s\S]*202610100001_admin_payment_hardening\.sql[\s\S]*202610100002_membership_foundation\.sql/);
  assert.match(backendSteps[schemaGate].run, /202610100001\)[\s\S]*202610100002_membership_foundation\.sql/);
  assert.match(backendSteps[schemaGate].run, /202610100002\)[\s\S]*202610100003_membership_commerce\.sql[\s\S]*202610100004_membership_benefits\.sql/);
  assert.match(backendSteps[schemaGate].run, /202610100003\)[\s\S]*202610100004_membership_benefits\.sql/);
  assert.match(backendSteps[schemaGate].run, /202610100004\)[\s\S]*already applied/);
  assert.match(backendSteps[schemaGate].run, /Unexpected production schema marker; refusing migration/);
  assert.match(backendSteps[schemaGate].run, /202610100005\)[\s\S]*already applied/);
  for (const table of ["settings", "routes", "orders", "grants", "verifications", "receipts", "events"]) {
    assert.ok(backendSteps[schemaGate].run.includes(`membership_wallet_${table}`));
  }
  assert.match(backendSteps[schemaGate].run, /test "\$wallet_rls_tables" = 7/);
  assert.match(backendSteps[schemaGate].run, /test "\$private_rls_tables" = 6/);
  assert.match(backendSteps[schemaGate].run, /test "\$youtube_policy_receipt_columns" = 4/);
  assert.match(backendSteps[schemaGate].run, /test "\$youtube_policy_rpc_closed" = t/);
  for (const signature of ["public.youtube_begin_oauth(uuid,text,jsonb,boolean,boolean,boolean,text)", "public.youtube_begin_oauth(uuid,text,jsonb,boolean,boolean)"]) {
    assert.ok(backendSteps[schemaGate].run.includes(signature), "both new and legacy consent RPC permissions must be verified before upload");
  }
  assert.match(backendSteps[schemaGate].run, /test "\$private_schema_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /not has_schema_privilege\('authenticated','hermes_research_private','USAGE'\)/);
  assert.match(backendSteps[schemaGate].run, /202611240001_multi_exchange_trade_review\.sql/);
  assert.match(backendSteps[schemaGate].run, /202611240002_trade_review_ai\.sql/);
  assert.match(backendSteps[schemaGate].run, /202611250001_discord_account_link\.sql/);
  assert.match(backendSteps[schemaGate].run, /202611270001_trade_chart_private\.sql/);
  assert.match(backendSteps[schemaGate].run, /202611270002_trade_chart_snapshot_hardening\.sql/);
  assert.match(backendSteps[schemaGate].run, /test "\$trading_review_rls_tables" = 13/);
  assert.match(backendSteps[schemaGate].run, /expected_schema=\$\(node scripts\/trading-release-preflight\.mjs --schema-version\)/);
  assert.match(backendSteps[schemaGate].run, /test "\$schema_after" = "\$expected_schema"/);
  assert.match(backendSteps[schemaGate].run, /--single-transaction -f supabase\/migrations\/202611270003_public_strategy_snapshots\.sql/);
  assert.match(backendSteps[schemaGate].run, /--single-transaction -f supabase\/migrations\/202611270004_public_strategy_publish\.sql/);
  assert.match(backendSteps[schemaGate].run, /--single-transaction -f supabase\/migrations\/202611270005_strategy_marker_comments\.sql/);
  assert.match(backendSteps[schemaGate].run, /test "\$public_strategy_schema_ready" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$trade_chart_rls_tables" = 5/);
  assert.match(backendSteps[schemaGate].run, /test "\$trade_chart_bucket_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$trade_chart_rpc_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /public\.load_private_trade_chart_facts\(uuid,uuid\)/);
  assert.match(backendSteps[schemaGate].run, /has_function_privilege\('service_role','public\.load_private_trade_chart_facts\(uuid,uuid\)','EXECUTE'\)/);
  assert.match(backendSteps[schemaGate].run, /not has_function_privilege\('authenticated','public\.load_private_trade_chart_facts\(uuid,uuid\)','EXECUTE'\)/);
  assert.match(backendSteps[schemaGate].run, /not has_function_privilege\('anon','public\.load_private_trade_chart_facts\(uuid,uuid\)','EXECUTE'\)/);
  assert.match(backendSteps[schemaGate].run, /test "\$trade_chart_table_writes_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$trade_chart_cache_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /202611250002_discord_community_game\.sql/);
  assert.match(backendSteps[schemaGate].run, /202611260001_membership_wallet_bsc_usdt\.sql/);
  assert.match(backendSteps[schemaGate].run, /test "\$wallet_bsc_route" = 1/);
  assert.match(backendSteps[schemaGate].run, /test "\$wallet_legacy_enabled" = 0/);
  assert.match(backendSteps[schemaGate].run, /test "\$wallet_numeric_amounts" = 2/);
  assert.match(backendSteps[schemaGate].run, /test "\$discord_link_rls" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$discord_link_rpc_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$mentor_publish_rpc_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$mentor_service_rpc_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$image_rls_closed" = t/);
  assert.match(backendSteps[schemaGate].run, /test "\$image_bucket_closed" = t/);
  assert.match(backendSteps.find((step) => /Verify gateway and deployment contracts/.test(step.name)).run, /wave-analysis-images-postgres\.test\.mjs/);
  assert.doesNotMatch(backendSteps[schemaGate].run, /supabase\/migrations\/\*|for migration/);
  assert.equal(backendSteps[schemaGate].env.SUPABASE_DB_URL, "${{ secrets.SUPABASE_DB_URL }}");
  assert.equal(backendSteps[publicSchemaCheck].env.EXPECTED_SCHEMA_VERSION, "${{ steps.database_schema.outputs.marker }}");
  assert.match(backendSteps[publicSchemaCheck].run, /test "\$schema" = "\$EXPECTED_SCHEMA_VERSION"/);
  assert.ok(publicSchemaCheck < upload, "the public schema cache must agree before the first release upload");
  assert.match(backendSteps[activation].run, /rollback\(\)/);
  assert.match(backendSteps[activation].run, /previous-release/);
  assert.match(backendSteps[activation].run, /legacy_layout/);
  assert.match(backendSteps[activation].run, /sudo mv "\$current_link" "\$previous"/);
  assert.doesNotMatch(backendSteps[activation].run, /gateway\.env.*(?:cat|sed|awk)/);
});

test("the additive analytics migration keeps the verified marker and gates the first gateway upload", () => {
  const coreSchema = backendSteps.findIndex((step) => step.id === "database_schema");
  const publicSchema = backendSteps.findIndex((step) => /Verify the public schema marker/.test(step.name));
  const analytics = backendSteps.findIndex((step) => step.id === "analytics_schema");
  const upload = backendSteps.findIndex((step) => /Upload gateway archive/.test(step.name));
  assert.ok(coreSchema >= 0 && coreSchema < publicSchema && publicSchema < analytics && analytics < upload);
  assert.equal(backendSteps[analytics].env.EXPECTED_SCHEMA_VERSION, "${{ steps.database_schema.outputs.marker }}");
  const run = backendSteps[analytics].run;
  assert.match(run, /test "\$\(read_schema_marker\)" = "\$EXPECTED_SCHEMA_VERSION"[\s\S]*-f supabase\/migrations\/202612030001_site_analytics\.sql[\s\S]*test "\$analytics_schema_ready" = t[\s\S]*test "\$\(read_schema_marker\)" = "\$EXPECTED_SCHEMA_VERSION"/);
  assert.match(backendSteps.find((step) => /Verify gateway and deployment contracts/.test(step.name)).run, /tests\/site-analytics-postgres\.test\.mjs/);
  assert.doesNotMatch(backendSteps[coreSchema].run, /202612030001/);
});

test("wallet schema cutover pauses the old verifier and restores its exact active state on success or failure", () => {
  const pause = backendSteps.findIndex((step) => step.id === "pause_wallet_worker");
  const migration = backendSteps.findIndex((step) => /Apply exact production migrations/.test(step.name));
  const activation = backendSteps.findIndex((step) => /Activate gateway/.test(step.name));
  const recovery = backendSteps.findIndex((step) => /Restore AI worker after an interrupted wallet cutover/.test(step.name));
  assert.ok(pause >= 0 && pause < migration && migration < activation && activation < recovery);
  assert.match(backendSteps[pause].run, /systemctl stop elliott-wave-ai-worker\.service/);
  assert.match(backendSteps[pause].run, /wallet-cutover-\$\{release_id\}/);
  assert.match(backendSteps[activation].run, /wallet-cutover-\$\{release_id\}/);
  assert.match(backendSteps[activation].run, /if test "\$MANAGED_AI" = enable \|\| test "\$worker_was_active" -eq 1; then[\s\S]*systemctl restart elliott-wave-ai-worker\.service/);
  assert.match(backendSteps[activation].run, /sudo rm -f "\$pause_marker"/);
  assert.equal(backendSteps[recovery].if, "always() && steps.pause_wallet_worker.outcome != 'skipped'");
  assert.match(backendSteps[recovery].run, /case "\$worker_state" in[\s\S]*active\)[\s\S]*systemctl start elliott-wave-ai-worker\.service[\s\S]*inactive\)[\s\S]*systemctl stop elliott-wave-ai-worker\.service/);
  assert.match(backendSteps[recovery].run, /sudo rm -f "\$pause_marker"/);
});

test("backend markers preserve the Discord and BSC cutover and select the chart migration suffix", () => {
  const migrationStep = backendSteps.find((step) => /Apply exact production migrations/.test(step.name));
  const suffixStart = migrationStep.run.indexOf("# Apply only the unapplied marker suffix after baseline verification.");
  assert.ok(suffixStart > 0);
  const selection = migrationStep.run.slice(suffixStart).match(/case "\$schema_before" in[\s\S]*?(?=\n\s*schema_after=)/)?.[0];
  assert.ok(selection);
  const migrations = [
    "202609100001_reward_lottery_manual_fulfillment.sql",
    "202610080001_admin_custom_trading_display.sql",
    "202610080002_mentor_checkout_recovery.sql",
    "202610080003_mentor_payment_notifications.sql",
    "202610080004_youtube_auto_posts.sql",
    "202610100001_admin_payment_hardening.sql",
    "202610100002_membership_foundation.sql",
    "202610100003_membership_commerce.sql",
    "202610100004_membership_benefits.sql",
    "202610100005_membership_wallet_payments.sql",
    "20261010223739_hermes_private_research.sql",
    "20261011001354_wave_analysis_images.sql",
    "20261011152711_youtube_policy_consent.sql",
    "202610190001_community_engagement.sql",
    "202610220001_atomic_admin_mentor_publish.sql",
    "202610220002_mentor_service_lifecycle.sql",
    "202611240001_multi_exchange_trade_review.sql",
    "202611240002_trade_review_ai.sql",
    "202611250001_discord_account_link.sql",
    "202611250002_discord_community_game.sql",
    "202611260001_membership_wallet_bsc_usdt.sql",
    "202611270001_trade_chart_private.sql",
    "202611270002_trade_chart_snapshot_hardening.sql",
    "202611270003_public_strategy_snapshots.sql",
    "202611270004_public_strategy_publish.sql",
    "202611270005_strategy_marker_comments.sql",
    "202612140001_restore_public_trading_equity.sql",
  ];
  const program = `set -eu
schema_before="$WAVEKB_TEST_SCHEMA"
SUPABASE_DB_URL=fixture
psql() {
  case " $* " in *" ON_ERROR_STOP=1 "*) ;; *) return 9 ;; esac
  while [ "$#" -gt 0 ]; do
    if [ "$1" = -f ]; then printf '%s\\n' "$2"; return 0; fi
    shift
  done
  return 9
}
${selection}`;
  for (const [marker, offset] of [
    ["202609090002", 0], ["202609100001", 1], ["202610080001", 2], ["202610080002", 3],
    ["202610080003", 4], ["202610080004", 5], ["202610100001", 6], ["202610100002", 7],
    ["202610100003", 8], ["202610100004", 9], ["202610100005", 10], ["20261010223739", 11], ["20261011001354", 12],
    ["20261011152711", 13], ["202610190001", 14], ["202610220001", 15], ["202610220002", 16],
    ["202611240001", 17], ["202611240002", 18], ["202611250001", 19],
    // A legacy Discord draft marker keeps the existing replay of final Discord and wallet DDL.
    ["202611250002", 19], ["202611260001", 21], ["202611270001", 22], ["202611270002", 23],
    ["202611270003", 24], ["202611270004", 25], ["202611270005", 26], ["202611290007", 26], ["202612140001", 27],
  ]) {
    const result = spawnSync("bash", ["-s"], { input: program, env: { PATH: process.env.PATH, WAVEKB_TEST_SCHEMA: marker }, encoding: "utf8" });
    assert.equal(result.status, 0, `${marker}: ${result.stderr}`);
    const selected = result.stdout.split(/\r?\n/).filter((line) => line.startsWith("supabase/migrations/"));
    const expected = migrations.slice(offset);
    assert.deepEqual(selected, expected.map((name) => `supabase/migrations/${name}`), marker);
    assert.equal(result.stdout.split("scripts/academy-commerce-cutover.sql").length - 1, marker >= "202611290007" ? 0 : 1, marker);
    if (marker < "202611290007") {
      assert.ok(result.stdout.indexOf("scripts/academy-commerce-cutover.sql") < result.stdout.indexOf("202612140001_restore_public_trading_equity.sql"));
    }
  }
  for (const marker of ["", "202609090001", "202610100006", "202611280001", "invalid"]) {
    const result = spawnSync("bash", ["-s"], { input: program, env: { PATH: process.env.PATH, WAVEKB_TEST_SCHEMA: marker }, encoding: "utf8" });
    assert.notEqual(result.status, 0, marker);
    assert.doesNotMatch(result.stdout, /supabase\/migrations\//);
  }
});

test("exact deployment consent metadata checks reject the old schema and unexpected RPC grants", async () => {
  const migrationStep = backendSteps.find((step) => /Apply exact production migrations/.test(step.name));
  const columnsQuery = migrationStep.run.match(/youtube_policy_receipt_columns=\$\([^\n]*-c "([^"]+)"/)?.[1];
  const privilegesQuery = migrationStep.run.match(/youtube_policy_rpc_closed=\$\([^\n]*-c "([^"]+)"/)?.[1];
  assert.ok(columnsQuery); assert.ok(privilegesQuery);
  for (const query of [columnsQuery, privilegesQuery]) {
    assert.match(query, /^select /);
    assert.doesNotMatch(query, /\b(?:insert|update|delete|alter|drop)\b/i);
  }
  const db = await createYouTubeDatabase();
  try {
    assert.equal((await db.query(columnsQuery)).rows[0].count, 0);
    await assert.rejects(db.query(privilegesQuery), /does not exist/);
    await db.exec(fs.readFileSync(new URL("../supabase/migrations/20261011152711_youtube_policy_consent.sql", import.meta.url), "utf8"));
    assert.equal((await db.query(columnsQuery)).rows[0].count, 4);
    assert.equal((await db.query(privilegesQuery)).rows[0]["?column?"], true);
    for (const role of ["anon", "authenticated", "service_role"]) {
      await db.exec(`grant execute on function public.youtube_begin_oauth(uuid,text,jsonb,boolean,boolean) to ${role}`);
      assert.equal((await db.query(privilegesQuery)).rows[0]["?column?"], false, `legacy RPC must remain closed to ${role}`);
      await db.exec(`revoke execute on function public.youtube_begin_oauth(uuid,text,jsonb,boolean,boolean) from ${role}`);
    }
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`grant execute on function public.youtube_begin_oauth(uuid,text,jsonb,boolean,boolean,boolean,text) to ${role}`);
      assert.equal((await db.query(privilegesQuery)).rows[0]["?column?"], false, `new RPC must remain closed to ${role}`);
      await db.exec(`revoke execute on function public.youtube_begin_oauth(uuid,text,jsonb,boolean,boolean,boolean,text) from ${role}`);
    }
    assert.equal((await db.query(privilegesQuery)).rows[0]["?column?"], true);
  } finally { await db.close(); }
});

test("public strategy schema verification detects missing migrations and unsafe grants with a read-only query", async () => {
  const step = backendSteps.find(({ id }) => id === "database_schema");
  const query = step?.run.match(/public_strategy_schema_ready=\$\(psql[^\n]*<<'SQL'[^\n]*\n([\s\S]*?)\nSQL\n\)/)?.[1];
  assert.ok(query, "the gateway release must verify the public strategy schema");

  const db = new PGlite();
  async function ready() {
    await db.exec("begin read only");
    try {
      return (await db.query(query)).rows[0].ready;
    } finally {
      await db.exec("rollback");
    }
  }
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      create function public.is_verified_user() returns boolean language sql stable as $$ select false $$;
      create function public.is_admin() returns boolean language sql stable as $$ select false $$;
      create function public.touch_updated_at() returns trigger language plpgsql
      as $$ begin new.updated_at = now(); return new; end $$;
      create table public.profiles(id uuid primary key);
      create table public.posts(id uuid primary key, author_id uuid not null, status text,
        comments_enabled boolean, chart_package jsonb);
      create table public.trading_trade_cycles(
        id uuid primary key, owner_id uuid not null, unique (id, owner_id),
        revision integer, fill_digest text, provider text, product text, symbol text, direction text,
        opened_at timestamptz, closed_at timestamptz, entry_price numeric, exit_price numeric,
        completeness text, account_currency text, quantity numeric, net_pnl numeric
      );
      create function public.load_private_trade_chart_facts(uuid, uuid) returns jsonb language sql
      as $$ select null::jsonb $$;
    `);
    await db.exec(fs.readFileSync(new URL("../supabase/migrations/202607260003_comments_reports.sql", import.meta.url), "utf8"));
    assert.equal(await ready(), false);
    const migrationFiles = [
      "202611270003_public_strategy_snapshots.sql",
      "202611270004_public_strategy_publish.sql",
      "202611270005_strategy_marker_comments.sql",
    ];
    for (const [index, name] of migrationFiles.entries()) {
      await db.exec(fs.readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8"));
      assert.equal(await ready(), index === migrationFiles.length - 1, name);
    }

    for (const [grant, revoke] of [
      ["grant select (token_hash) on public.strategy_share_previews to authenticated",
        "revoke select (token_hash) on public.strategy_share_previews from authenticated"],
      ["grant select on public.trading_post_sources to anon", "revoke select on public.trading_post_sources from anon"],
      ["grant update (projection) on public.public_strategy_snapshots to authenticated",
        "revoke update (projection) on public.public_strategy_snapshots from authenticated"],
      ["grant execute on function public.load_public_strategy_share_source(uuid, uuid) to authenticated",
        "revoke execute on function public.load_public_strategy_share_source(uuid, uuid) from authenticated"],
      ["grant execute on function public.publish_public_strategy_preview(uuid,uuid,text,uuid,text,text,text,text,uuid) to anon",
        "revoke execute on function public.publish_public_strategy_preview(uuid,uuid,text,uuid,text,text,text,text,uuid) from anon"],
      ["grant execute on function public.soft_delete_my_post_comment(uuid) to anon",
        "revoke execute on function public.soft_delete_my_post_comment(uuid) from anon"],
      ["alter table public.posts disable trigger preserve_strategy_post_chart_pointer",
        "alter table public.posts enable trigger preserve_strategy_post_chart_pointer"],
      ["alter table public.posts disable trigger verify_strategy_post_snapshot_link",
        "alter table public.posts enable trigger verify_strategy_post_snapshot_link"],
      ["alter table public.public_strategy_snapshots no force row level security",
        "alter table public.public_strategy_snapshots force row level security"],
    ]) {
      await db.exec(grant);
      assert.equal(await ready(), false, grant);
      await db.exec(revoke);
      assert.equal(await ready(), true, revoke);
    }
  } finally {
    await db.close();
  }
});

test("every known backend marker repairs the drawdown baseline and validates its shape before suffix migrations", () => {
  const migrationStep = backendSteps.find((step) => /Apply exact production migrations/.test(step.name));
  const start = migrationStep.run.indexOf('case "$schema_before" in');
  const end = migrationStep.run.indexOf("# Apply only the unapplied marker suffix after baseline verification.");
  assert.ok(start > 0 && end > start);
  const baseline = migrationStep.run.slice(start, end);
  assert.equal((baseline.match(/-f supabase\/migrations\/202608030003_workbench_drawdown\.sql/g) ?? []).length, 1);
  assert.match(baseline, /ON_ERROR_STOP=1 -f supabase\/migrations\/202608030003_workbench_drawdown\.sql/);
  for (const condition of ["table_schema='public'", "table_name='workbench_analyses'", "column_name='drawdown_result'", "data_type='jsonb'", "is_nullable='NO'"]) assert.ok(baseline.includes(condition), condition);
  assert.match(baseline, /test "\$workbench_drawdown_columns" = 1/);
  assert.doesNotMatch(baseline, /wavekb_schema_version\(\)|\|\| true|continue-on-error/);
  const program = `set -euo pipefail
schema_before="$WAVEKB_TEST_SCHEMA"
SUPABASE_DB_URL=fixture
psql() {
  case " $* " in *" ON_ERROR_STOP=1 "*) ;; *) return 9 ;; esac
  while [ "$#" -gt 0 ]; do
    if [ "$1" = -f ]; then
      printf 'WRITE:%s\\n' "$2"
      return "$WAVEKB_TEST_MIGRATION_EXIT"
    fi
    if [ "$1" = -c ]; then printf '%s\\n' "$WAVEKB_TEST_COLUMN_COUNT"; return 0; fi
    shift
  done
  return 9
}
${baseline}
printf 'BASELINE_READY\\n'`;
  function run(marker, count = "1", exit = "0") {
    return spawnSync("bash", ["-c", program], { env: { PATH: process.env.PATH, WAVEKB_TEST_SCHEMA: marker, WAVEKB_TEST_COLUMN_COUNT: count, WAVEKB_TEST_MIGRATION_EXIT: exit }, encoding: "utf8" });
  }
  const markers = ["202609090002", "202609100001", "202610080001", "202610080002", "202610080003", "202610080004", "202610100001", "202610100002", "202610100003", "202610100004", "202610100005", "20261010223739", "20261011001354", "20261011152711", "202610190001", "202610220001", "202610220002", "202611240001", "202611240002", "202611250001", "202611250002", "202611260001", "202611270001", "202611270002", "202611270003", "202611270004", "202611270005"];
  for (const marker of markers) {
    const result = run(marker);
    assert.equal(result.status, 0, `${marker}: ${result.stderr}`);
    assert.deepEqual(result.stdout.trim().split("\n"), ["WRITE:supabase/migrations/202608030003_workbench_drawdown.sql", "BASELINE_READY"], marker);
  }
  for (const marker of ["", "202609090001", "202610100006", "202611280001", "invalid"]) {
    const result = run(marker);
    assert.notEqual(result.status, 0, marker);
    assert.doesNotMatch(result.stdout, /WRITE:|BASELINE_READY/);
  }
  for (const count of ["", "0", "2", "t"]) {
    const result = run("202610220002", count);
    assert.notEqual(result.status, 0, `invalid column count ${count}`);
    assert.doesNotMatch(result.stdout, /BASELINE_READY/);
  }
  const failedMigration = run("202610220002", "1", "7");
  assert.equal(failedMigration.status, 7);
  assert.doesNotMatch(failedMigration.stdout, /BASELINE_READY/);
});

test("actual marker-neutral drawdown migration preserves records and owner isolation across repeated application", async () => {
  const db = new PGlite();
  const owner = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const analysis = "33333333-3333-4333-8333-333333333333";
  const second = "44444444-4444-4444-8444-444444444444";
  const baseline = fs.readFileSync(new URL("../supabase/migrations/202607260004_workbench.sql", import.meta.url), "utf8");
  const drawdown = fs.readFileSync(new URL("../supabase/migrations/202608030003_workbench_drawdown.sql", import.meta.url), "utf8");
  assert.doesNotMatch(drawdown, /wavekb_schema_version|drop table|delete from|update public\./i);
  try {
    await db.exec(`create role authenticated; create role anon; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.actor',true),'')::uuid $$;
      grant usage on schema auth to authenticated,anon;
      create table public.profiles(id uuid primary key);
      create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
      create function public.wavekb_schema_version() returns text language sql as $$ select '20261011001354'::text $$;
      insert into profiles values('${owner}'),('${other}');`);
    await db.exec(baseline);
    await db.exec(`grant select,insert,update,delete on public.workbench_analyses,public.workbench_scenarios,public.workbench_reviews to authenticated;
      insert into public.workbench_analyses(id,owner_id,instrument,primary_timeframe,parent_timeframe,child_timeframe,holding_style,step_data,rule_result,risk_result)
        values('${analysis}','${owner}','BTCUSDT','1h','4h','15m','intraday','{"2":{"note":"preserve"}}','{"valid":true}','{"limit":5}');
      insert into public.workbench_scenarios(analysis_id,owner_id,scenario_key,pattern) values('${analysis}','${owner}','primary','candidate');
      insert into public.workbench_reviews(analysis_id,owner_id,analysis_snapshot,lessons) values('${analysis}','${owner}','{"instrument":"BTCUSDT"}','preserve review');`);
    const original = (await db.query("select to_jsonb(a) as value from workbench_analyses a where id=$1", [analysis])).rows[0].value;
    const scenarios = (await db.query("select to_jsonb(s) as value from workbench_scenarios s")).rows;
    const reviews = (await db.query("select to_jsonb(r) as value from workbench_reviews r")).rows;
    const migrationStep = backendSteps.find((step) => /Apply exact production migrations/.test(step.name));
    const guard = migrationStep.run.match(/-c "(select count\(\*\) from information_schema\.columns[^"\n]+)"/)?.[1];
    assert.ok(guard, "exercise the exact deployment column query against PostgreSQL");
    assert.equal((await db.query(guard)).rows[0].count, 0);
    await db.exec(drawdown);
    await db.exec(drawdown);
    assert.equal((await db.query(guard)).rows[0].count, 1);
    assert.deepEqual((await db.query("select data_type,is_nullable,column_default from information_schema.columns where table_schema='public' and table_name='workbench_analyses' and column_name='drawdown_result'")).rows[0], { data_type: "jsonb", is_nullable: "NO", column_default: "'{}'::jsonb" });
    assert.equal((await db.query("select wavekb_schema_version() as marker")).rows[0].marker, "20261011001354");
    const after = (await db.query("select to_jsonb(a) as value from workbench_analyses a where id=$1", [analysis])).rows[0].value;
    assert.deepEqual(after.drawdown_result, {});
    delete after.drawdown_result;
    assert.deepEqual(after, original);
    assert.deepEqual((await db.query("select to_jsonb(s) as value from workbench_scenarios s")).rows, scenarios);
    assert.deepEqual((await db.query("select to_jsonb(r) as value from workbench_reviews r")).rows, reviews);
    await db.exec("set role authenticated");
    await db.query("select set_config('test.actor',$1,false)", [owner]);
    await db.query("insert into workbench_analyses(id,owner_id,instrument,primary_timeframe,parent_timeframe,child_timeframe,holding_style,drawdown_result) values($1,$2,'ETHUSDT','1h','4h','15m','intraday',$3::jsonb)", [second, owner, JSON.stringify({ reviewed: true })]);
    await db.query("update workbench_analyses set drawdown_result=$1::jsonb where id=$2", [JSON.stringify({ reviewed: true }), analysis]);
    assert.deepEqual((await db.query("select drawdown_result from workbench_analyses where id=$1", [analysis])).rows[0].drawdown_result, { reviewed: true });
    await assert.rejects(db.query("update workbench_analyses set drawdown_result=null where id=$1", [analysis]), /not-null constraint/);
    await db.query("select set_config('test.actor',$1,false)", [other]);
    assert.equal((await db.query("select id from workbench_analyses")).rows.length, 0);
    assert.equal((await db.query("update workbench_analyses set drawdown_result='{}' where id=$1 returning id", [analysis])).rows.length, 0);
    await assert.rejects(db.query("insert into workbench_analyses(owner_id,instrument,primary_timeframe,parent_timeframe,child_timeframe,holding_style,drawdown_result) values($1,'SOLUSDT','1h','4h','15m','intraday','{}')", [owner]), /row-level security/);
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select drawdown_result from workbench_analyses"), /permission denied/);
  } finally { await db.close(); }
});

test("mentor notification worker is packaged, installed, health-checked and included in rollback", () => {
  const upload = backendSteps.find((step) => /Upload gateway archive/.test(step.name));
  const activation = backendSteps.find((step) => /Activate gateway/.test(step.name));
  const contracts = backendSteps.find((step) => /Verify gateway and deployment contracts/.test(step.name));
  assert.match(contracts.run, /mentor-checkout-postgres\.test\.mjs/);
  assert.match(contracts.run, /mentor-notification-postgres\.test\.mjs/);
  assert.match(upload.run, /for unit in [^;]*elliott-wave-mentor-notifications\.service/);
  assert.match(activation.run, /units=\([^)]*elliott-wave-mentor-notifications\.service/);
  assert.match(activation.run, /sudo systemctl try-restart elliott-wave-mentor-notifications\.service \|\| true/);
  assert.match(activation.run, /sudo systemctl enable --now elliott-wave-mentor-notifications\.service/);
  assert.match(activation.run, /is-active elliott-wave-mentor-notifications\.service/);
  const unit = fs.readFileSync(new URL("../deployment/systemd/elliott-wave-mentor-notifications.service", import.meta.url), "utf8");
  assert.match(unit, /EnvironmentFile=\/etc\/elliott-wave\/gateway\.env/);
  assert.match(unit, /ExecStart=\/usr\/bin\/node src\/mentor-notification-worker\.ts/);
  assert.match(unit, /DynamicUser=yes/);
  assert.match(unit, /ProtectSystem=strict/);
  assert.doesNotMatch(JSON.stringify(backendSteps), /MENTOR_EMAIL_API_KEY|MENTOR_EMAIL_FROM/,
    "deployment must preserve server mail configuration, never copy keys into artifacts");
});

test("backend artifact, gateway, and packaging checks all precede the first upload", () => {
  const upload = backendSteps.findIndex((step) => /Upload gateway archive/.test(step.name));
  assert.ok(upload > 0);
  for (const command of [
    /node scripts\/validate-knowledge\.mjs/,
    /pnpm --dir ai-gateway test/,
    /pnpm --dir ai-gateway typecheck/,
    /node --test tests\/ai-gateway-packaging\.test\.mjs/,
  ]) {
    const index = backendSteps.findIndex((step) => command.test(step.run ?? ""));
    assert.ok(index >= 0 && index < upload, `${command} must gate the first backend upload`);
  }
});

test("release verification runs on Ubuntu for pull requests and pushes without deployment access", () => {
  assert.ok(fs.existsSync(releaseVerificationWorkflowPath), "verify-release.yml must exist");
  const verification = yaml.load(fs.readFileSync(releaseVerificationWorkflowPath, "utf8"));
  const triggers = verification.on ?? verification.true;
  assert.ok(triggers.pull_request !== undefined);
  assert.ok(triggers.push !== undefined);
  assert.ok(triggers.workflow_call !== undefined);
  const jobs = Object.values(verification.jobs);
  assert.ok(jobs.length > 0 && jobs.every((job) => job["runs-on"] === "ubuntu-latest"));
  const serialized = JSON.stringify(verification);
  for (const command of [
    /pnpm test/,
    /pnpm audit:prod/,
    /pnpm --filter @wavekb\/web test/,
    /pnpm --dir ai-gateway test/,
    /pnpm --filter @wavekb\/knowledge test/,
    /node scripts\/validate-knowledge\.mjs/,
  ]) assert.match(serialized, command);
  const installIndex = verification.jobs.verify.steps.findIndex((step) => step.run === "pnpm install --frozen-lockfile");
  const auditIndex = verification.jobs.verify.steps.findIndex((step) => step.run === "pnpm audit:prod");
  assert.ok(installIndex >= 0 && auditIndex > installIndex);
  assert.notEqual(verification.jobs.verify.steps[auditIndex]["continue-on-error"], true);
  assert.doesNotMatch(serialized, /environment|secrets\.|\bssh\b|\bscp\b|workflow_dispatch/);
});

test("release verification requires real isolated PostgreSQL wallet lock races without production access", () => {
  const rootTests = verificationSteps.findIndex((step) => step.run === "pnpm test");
  const postgres = verificationSteps.findIndex((step) => /Verify wallet concurrency/.test(step.name));
  assert.ok(postgres > rootTests);
  const step = verificationSteps[postgres];
  assert.match(step.run, /mktemp -d \/tmp\/wavekb-postgres-concurrency\.XXXXXX/);
  assert.match(step.run, /npm install --prefix "\$task_postgres_dir" --no-audit --no-fund embedded-postgres@18\.4\.0-beta\.17 pg@8\.16\.3/);
  assert.match(step.run, /WAVEKB_ISOLATED_POSTGRES_MODULE_ROOT="\$task_postgres_dir" node --test tests\/membership-wallet-concurrency-postgres\.test\.mjs/);
  assert.notEqual(step["continue-on-error"], true);
  assert.doesNotMatch(JSON.stringify(step), /DATABASE_URL|SUPABASE|secrets\.|--force|\|\| true/);
  const source = fs.readFileSync(new URL("../tests/membership-wallet-concurrency-postgres.test.mjs", import.meta.url), "utf8");
  assert.match(source, /pg_stat_activity/);
  assert.match(source, /assert\.notEqual\(pids\[0\],pids\[1\]\)/);
  assert.match(source, /await pg\.stop\(\)/);
});

test("both non-deployment verification jobs explicitly run the actual disposable Nginx fixture", () => {
  for (const candidate of [verificationWorkflow, publicVerificationWorkflow]) {
    const job = candidate.jobs.verify;
    assert.equal(job.env.KNOWLEDGE_NGINX_TEST_BIN, "/usr/sbin/nginx");
    const install = job.steps.findIndex((step) => /apt-get install[^\n]*nginx/.test(step.run ?? ""));
    const rootTests = job.steps.findIndex((step) => step.run === "pnpm test");
    assert.ok(install >= 0 && rootTests > install);
    assert.match(job.steps[install].run, /set -Eeuo pipefail/);
    assert.match(job.steps[install].run, /test -x "\$KNOWLEDGE_NGINX_TEST_BIN"/);
    assert.notEqual(job.steps[install]["continue-on-error"], true);
    assert.equal(job.environment, undefined);
    assert.equal(candidate.permissions.contents, "read");
  }
});

test("both non-deployment verification jobs execute all mock membership UI with no retries and preserve browser evidence", () => {
  for (const candidate of [verificationWorkflow, publicVerificationWorkflow]) {
    const jobSteps = candidate.jobs.verify.steps;
    const nextBuild = jobSteps.findIndex((step) => /@wavekb\/web build/.test(step.run ?? ""));
    const storyBuild = jobSteps.findIndex((step) => /@wavekb\/web storybook:build/.test(step.run ?? ""));
    const chromium = jobSteps.findIndex((step) => /playwright install --with-deps chromium/.test(step.run ?? ""));
    const uiIndex = jobSteps.findIndex((step) => /playwright test --config=playwright\.ui\.config\.ts/.test(step.run ?? ""));
    assert.ok(nextBuild >= 0 && nextBuild < storyBuild && storyBuild < chromium && chromium < uiIndex);
    assert.equal(jobSteps[uiIndex].env.STORYBOOK_TEST_BASE_URL, "");
    assert.match(jobSteps[uiIndex].run, /--retries=0/);
    assert.match(jobSteps[uiIndex].run, /--reporter=github,html/);
    assert.doesNotMatch(jobSteps[uiIndex].run, /--grep|--project|e2e-ui\//);
    assert.notEqual(jobSteps[uiIndex]["continue-on-error"], true);
    const evidence = jobSteps.find((step) => step.uses === "actions/upload-artifact@v4");
    assert.equal(evidence.if, "always()");
    assert.match(evidence.with.path, /^apps\/web\/test-results\/(?:\n|$)/);
    assert.match(evidence.with.path, /apps\/web\/playwright-report\//);
    assert.equal(evidence.with["retention-days"], 3);
    assert.doesNotMatch(JSON.stringify(jobSteps), /secrets\./);
    assert.doesNotMatch(evidence.with.path, /\.env|\.sqlite/);
  }
  const uiConfig = fs.readFileSync(new URL("../apps/web/playwright.ui.config.ts", import.meta.url), "utf8");
  assert.match(uiConfig, /testDir: "\.\/e2e-ui"/);
  assert.ok(fs.existsSync(new URL("../apps/web/e2e-ui/membership.spec.ts", import.meta.url)));
});

test("non-deployment guest acceptance consumes the owned built standalone with exact SHA and no retries or account writes", () => {
  const build = publicVerificationSteps.find((step) => step.name === "Build the Next.js application");
  const guest = publicVerificationSteps.find((step) => step.name === "Run public route acceptance tests");
  assert.equal(build.env.DEPLOYMENT_VERSION, "${{ github.sha }}");
  assert.equal(guest.env.DEPLOYMENT_VERSION, build.env.DEPLOYMENT_VERSION);
  assert.equal(guest.env.PLAYWRIGHT_BASE_URL, "http://127.0.0.1:3108");
  assert.equal(guest.env.E2E_POSTING_IDENTIFIER, "");
  assert.equal(guest.env.E2E_POSTING_PASSWORD, "");
  assert.equal(guest.env.TLINE_E2E_FIXTURE, "");
  assert.equal(guest.env.TLINE_LIVE_ACCEPTANCE, "");
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]) {
    assert.equal(typeof publicVerificationWorkflow.env[key], "string");
    assert.ok(publicVerificationWorkflow.env[key]);
    assert.equal(build.env[key], undefined, `${key} is inherited from the same job for build and runtime`);
    assert.equal(guest.env[key], undefined, `${key} is inherited from the same job for build and runtime`);
  }
  assert.match(publicVerificationWorkflow.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, /^sb_publishable_/);
  assert.match(guest.run, /node apps\/web\/\.next\/standalone\/apps\/web\/server\.js[^\n]* &/);
  assert.match(guest.run, /kill -0 "\$candidate_pid"/);
  assert.match(guest.run, /assert\.equal\(health\.deployment, process\.env\.DEPLOYMENT_VERSION\)/);
  assert.match(guest.run, /trap cleanup_guest_candidate EXIT/);
  assert.match(guest.run, /exit "\$candidate_status"/);
  assert.match(guest.run, /playwright test --retries=0/);
  assert.match(guest.run, /--reporter=github,html/);
  assert.doesNotMatch(guest.run, /--timeout|pnpm dev/);
  assert.notEqual(guest["continue-on-error"], true);
  const evidence = publicVerificationSteps.find((step) => step.uses === "actions/upload-artifact@v4");
  assert.match(evidence.with.path, /\/tmp\/wavekb-guest-candidate\.log/);
});

test("both production workflows require reusable exact-ref verification before deployment", () => {
  const expectedUses = "./.github/workflows/verify-release.yml";
  for (const [candidate, deployJobId] of [
    [backendWorkflow, "migrate-and-deploy"],
    [workflow, "build-and-deploy"],
  ]) {
    const prerequisite = candidate.jobs["verify-release"];
    assert.equal(prerequisite?.uses, expectedUses);
    assert.equal(Object.hasOwn(prerequisite ?? {}, "runs-on"), false, "a reusable workflow caller cannot set runs-on");
    assert.equal(Object.hasOwn(prerequisite ?? {}, "steps"), false, "a reusable workflow caller cannot set steps");
    const needs = candidate.jobs[deployJobId].needs;
    assert.ok(needs === "verify-release" || (Array.isArray(needs) && needs.includes("verify-release")));
  }

  const verification = yaml.load(fs.readFileSync(releaseVerificationWorkflowPath, "utf8"));
  const checkout = verification.jobs.verify.steps.find((step) => step.uses?.startsWith("actions/checkout"));
  assert.equal(checkout?.with?.ref, "${{ github.sha }}");
});

test("backend and Next production releases retain explicit operator approval gates", () => {
  const backendTriggers = backendWorkflow.on ?? backendWorkflow.true;
  const nextTriggers = workflow.on ?? workflow.true;
  assert.ok(backendTriggers.workflow_dispatch.inputs.confirmation.required);
  assert.ok(backendWorkflow.jobs["migrate-and-deploy"].environment);
  assert.match(JSON.stringify(backendSteps), /DEPLOY_WAVEKB_BACKEND/);
  assert.ok(nextTriggers.workflow_dispatch.inputs.gateway_release_approved);
  assert.match(JSON.stringify(steps), /GATEWAY_RELEASE_APPROVED/);
  assert.ok(workflow.jobs["build-and-deploy"].environment);
});

test("build, local browser gates and read-only compatibility precede every remote write", () => {
  const firstWrite = steps.findIndex((step) => /\bscp\b|\bssh -i/.test(step.run ?? ""));
  assert.ok(firstWrite > 0);
  for (const command of [/pnpm test/, /pnpm typecheck/, /@wavekb\/web build/, /playwright test e2e\/navigation/, /playwright\.ui\.config/, /node scripts\/deploy-preflight/]) {
    const index = steps.findIndex((step) => command.test(step.run ?? ""));
    assert.ok(index >= 0 && index < firstWrite, `${command} must gate the first production write`);
  }
  assert.equal(steps.find((step) => step.uses?.startsWith("actions/checkout"))?.with?.["fetch-depth"], 0);
  assert.ok(!steps.some((step) => /\bpsql\b|SUPABASE_DB_URL/.test(JSON.stringify(step))));
});

test("real posting is conditional on live-base preflight and cleanup follows all acceptance", () => {
  const posting = steps.findIndex((step) => /e2e\/posting\.acceptance\.spec/.test(step.run ?? ""));
  assert.equal(steps[posting].if, "steps.preflight.outputs.posting_required == 'true'");
  const finalization = steps.findIndex((step) => /\.mjs finalize /.test(step.run ?? ""));
  assert.ok(finalization > posting);
  const rollback = steps.find((step) => /\.mjs rollback /.test(step.run ?? ""));
  assert.equal(rollback.if, "(failure() || cancelled()) && steps.upload.outcome == 'success'");
});

test("the real workflow package excludes browser-generated cache while preserving code and static files", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "wavekb-package-test-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const standalone = path.join(directory, "apps/web/.next/standalone/apps/web");
  fs.mkdirSync(path.join(standalone, ".next/cache/images"), { recursive: true });
  fs.mkdirSync(path.join(standalone, ".next/static"));
  fs.writeFileSync(path.join(standalone, "server.js"), "server");
  fs.writeFileSync(path.join(standalone, ".next/cache/images/local.webp"), "local acceptance cache");
  fs.writeFileSync(path.join(standalone, ".next/static/app.js"), "static");
  fs.writeFileSync(path.join(standalone, "research.sqlite"), "private database must not ship");
  fs.writeFileSync(path.join(standalone, "research.sqlite-wal"), "private WAL must not ship");
  const packaging = steps.find((step) => /tar -C apps\/web\/\.next\/standalone/.test(step.run ?? ""));
  const result = spawnSync("bash", ["-c", packaging.run], { cwd: directory, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const archive = spawnSync("tar", ["-tzf", "wavekb-next-preview.tar.gz"], { cwd: directory, encoding: "utf8" });
  assert.equal(archive.status, 0);
  const entries = archive.stdout.split(/\r?\n/);
  assert.ok(entries.includes("./apps/web/server.js"));
  assert.ok(entries.includes("./apps/web/.next/static/app.js"));
  assert.ok(!entries.some((entry) => entry.startsWith("./apps/web/.next/cache")), "local acceptance cache must not enter immutable release package");
  assert.ok(!entries.some((entry) => entry.includes(".sqlite")), "catalogues and WAL never enter production archives");
  assert.ok(fs.existsSync(path.join(standalone, ".next/cache/images/local.webp")), "packaging does not delete local cache or user files");
});
