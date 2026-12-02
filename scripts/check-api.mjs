// Loads every Vercel function the way Vercel runs it (plain Node, strict ES module
// imports), so an import that only works in the dev server fails the build
// instead of taking the live API down.
import { execSync } from 'node:child_process';
import { mkdtempSync, readdirSync, symlinkSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const out = mkdtempSync(join(tmpdir(), 'adspace-api-'));
try {
  execSync(`npx tsc -p . --noEmit false --outDir ${out} --module es2022 --moduleResolution bundler --declaration false --sourceMap false`, { stdio: 'inherit' });
  writeFileSync(join(out, 'package.json'), '{"type":"module"}');
  symlinkSync(resolve('node_modules'), join(out, 'node_modules'));
  let failed = 0;
  for (const f of readdirSync(join(out, 'api')).filter((f) => f.endsWith('.js'))) {
    try {
      await import(join(out, 'api', f));
    } catch (e) {
      failed++;
      console.error(`✗ api/${f}: ${String(e.message).split('\n')[0]}`);
    }
  }
  if (failed) {
    console.error(`${failed} API route(s) fail to load in Node. Use explicit .js extensions for runtime imports reachable from api/.`);
    process.exit(1);
  }
  console.log('✓ all API routes load in Node');
} finally {
  rmSync(out, { recursive: true, force: true });
}
