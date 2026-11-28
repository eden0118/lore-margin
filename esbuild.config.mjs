import esbuild from 'esbuild';
import {spawn} from 'node:child_process';
const production = process.argv.includes('production');
await new Promise((resolve, reject) => {
  const css = spawn(process.execPath, ['scripts/build-css.mjs'], {stdio: 'inherit'});
  css.on('error', reject);
  css.on('exit', code => code === 0 ? resolve() : reject(new Error('Tailwind CSS build failed')));
});
const context = await esbuild.context({
  entryPoints: ['src/main.ts'],
  bundle: true,
  loader: {'.md': 'text'},
  external: ['obsidian'],
  format: 'cjs',
  platform: 'browser',
  target: ['es2022', 'safari16.4'],
  sourcemap: production ? false : 'inline',
  outfile: 'main.js',
  logLevel: 'info',
  banner: {js: '/* LoreMargin — generated bundle. Source: src/main.ts */'},
});
if (production) { await context.rebuild(); await context.dispose(); }
else {
  const css = spawn(process.execPath, ['scripts/build-css.mjs', '--watch'], {stdio: 'inherit'});
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {css.kill(signal); void context.dispose();});
  css.on('exit', code => {if (code) {process.exitCode = code; void context.dispose();}});
  await context.watch();
}
