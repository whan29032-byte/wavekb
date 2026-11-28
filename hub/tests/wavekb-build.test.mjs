import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('builds a standalone chart without upstream sign-in, scripts or remote broker entry points', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wavekb-build-check-'));
  const build = spawnSync('python', ['scripts/build_web.py', '--wavekb', '--output', directory], {encoding: 'utf8'});
  assert.equal(build.status, 0, build.stdout + build.stderr);
  const entry = readFileSync(join(directory, 'wavekb-market.html'), 'utf8');
  assert.match(entry, /vela\.bundle\.js/);
  assert.match(entry, /Based on TradeX by Saifullah Shafin/);
  assert.match(entry, /SOURCE\.txt/);
  for (const file of ['Apache-2.0.txt', 'MIT-lightweight-charts-drawing.txt', 'NOTICE-vela.txt', 'NOTICE-klinecharts.txt']) {
    assert.ok(existsSync(join(directory, 'licenses', file)), `${file} linked from third-party notices is packaged`);
  }
  assert.ok(!existsSync(join(directory, 'web', 'auth_web.js')));
  assert.ok(!existsSync(join(directory, 'hub.html')));
  assert.ok(!existsSync(join(directory, 'pine_editor.js')));
});
