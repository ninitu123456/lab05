// npm run verify:evidence — regenerates every PNG in evidence/ (layout: scripts/verify/lib/kit.mjs → EVIDENCE).
// Runs each verification script in turn (a FAIL in one does not skip the next) and exits 1 if any failed.
//
//   npm run verify:evidence                 exercises + HW1 + HW2 (local stack) + HW3 (production)
//   npm run verify:evidence -- --local      skip hw3.mjs (it sends 20 Pusher events to the live appeal room)
//   npm run verify:evidence -- hw1 hw2      only the named scripts
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ALL = ['ex0', 'evidence', 'hw1', 'hw2', 'hw3'];
const args = process.argv.slice(2);
const named = args.filter((a) => ALL.includes(a));
const scripts = (named.length ? named : ALL).filter((s) => !(args.includes('--local') && s === 'hw3'));
let failed = 0;

for (const s of scripts) {
  console.log(`\n=== node scripts/verify/${s}.mjs ===`);
  const { status } = spawnSync(process.execPath, [path.join(DIR, `${s}.mjs`)], { stdio: 'inherit' });
  if (status !== 0) failed += 1;
}

console.log(failed ? `\n${failed} script(s) reported FAIL` : '\nAll verification scripts PASSED');
process.exitCode = failed ? 1 : 0;
