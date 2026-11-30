// npm run verify:evidence — regenerates every PNG in evidence/.
// Runs each verification script in turn (a FAIL in one does not skip the next) and exits 1 if any failed.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const scripts = ['ex0.mjs', 'evidence.mjs'];
let failed = 0;

for (const s of scripts) {
  console.log(`\n=== node scripts/verify/${s} ===`);
  const { status } = spawnSync(process.execPath, [path.join(DIR, s)], { stdio: 'inherit' });
  if (status !== 0) failed += 1;
}

console.log(failed ? `\n${failed} script(s) reported FAIL` : '\nAll verification scripts PASSED');
process.exitCode = failed ? 1 : 0;
