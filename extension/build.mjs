import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: ['content', 'background', 'options', 'offscreen'].map((n) => join(root, 'src', `${n}.ts`)),
  outdir: out,
  bundle: true,
  format: 'iife',
  target: 'chrome110',
  logLevel: 'info',
});
cpSync(join(root, 'manifest.json'), join(out, 'manifest.json'));
cpSync(join(root, 'options.html'), join(out, 'options.html'));
cpSync(join(root, 'offscreen.html'), join(out, 'offscreen.html'));
