import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const commit = '57d011ab796c541cbb9e1282722ad6cd521c8f55';
const here = dirname(fileURLToPath(import.meta.url));
const temp = realpathSync(tmpdir());
const scratch = mkdtempSync(join(temp, 'wavekb-vela-build-'));
const upstream = join(scratch, 'vela');
const localSource = process.env.WAVEKB_VELA_SOURCE;
const entries = new Map(Object.entries({
  '@luxalgo/vela': 'index.ts',
  '@luxalgo/vela/plugin': 'plugin.ts',
  '@luxalgo/vela/ui': 'ui/index.ts',
  '@luxalgo/vela/widget': 'widget/index.ts',
  '@luxalgo/vela/workspace': 'workspace/index.ts',
  '@luxalgo/vela/locales/zh-Hans': 'locales/zh-Hans.ts',
}));

try {
  const source = localSource ? realpathSync(localSource) : 'https://github.com/LuxAlgo/Vela.git';
  const cloneFlags = localSource ? ['--no-hardlinks'] : ['--depth', '1'];
  execFileSync('git', [
    '-c', 'advice.detachedHead=false', 'clone', '--quiet', ...cloneFlags, '--branch', 'v0.9.3', '--', source, upstream,
  ], { stdio: 'inherit' });
  const actual = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (actual !== commit) throw new Error('Vela release tag did not match the pinned source commit');
  for (const patch of ['vela-wavekb.patch', 'vela-wavekb-measurements.patch']) {
    execFileSync('git', ['-C', upstream, 'apply', '--whitespace=nowarn', join(here, patch)], { stdio: 'inherit' });
  }
  await build({
    absWorkingDir: here, entryPoints: ['wavekb-entry.js'], bundle: true, format: 'iife', globalName: 'VelaLab',
    minify: true, charset: 'utf8', outfile: '../hub/wavekb-vela.bundle.js', nodePaths: [join(here, 'node_modules')],
    plugins: [{
      name: 'pinned-vela-source',
      setup(builder) {
        builder.onResolve({ filter: /^@luxalgo\/vela(?:\/|$)/ }, ({ path }) => {
          const entry = entries.get(path);
          return entry ? { path: join(upstream, 'src', entry) } : { errors: [{ text: `Unknown Vela entry: ${path}` }] };
        });
      },
    }],
  });
} finally {
  const target = realpathSync(scratch);
  if (target === scratch && dirname(target) === temp) rmSync(target, { recursive: true, force: true });
}
