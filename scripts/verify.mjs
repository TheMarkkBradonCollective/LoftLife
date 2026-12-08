/**
 * One release gate for LoftLife.
 *
 * `npm run verify` runs the typecheck, documentation truth gate, every geometry
 * and content check, the acceptance suite and the production build. Any failing
 * step fails the command; a summary is printed at the end.
 *
 * `npm run verify -- --fast` skips the production build and the full asset
 * re-validation for a quick local loop. The full gate is the release contract.
 */
import { spawnSync } from 'node:child_process';

const fast = process.argv.includes('--fast');

const steps = [
  ['Typecheck', 'npm run lint'],
  ['Documentation truth', 'npm run check:docs'],
  ['UI consistency', 'npm run check:ui'],
  ['City layout', 'npm run check:city'],
  ['Meridian and airport', 'npm run check:hotel'],
  ['Meridian structure', 'npm run check:meridian'],
  ['Player worlds', 'npm run check:worlds'],
  ['Transit network', 'npm run check:transit'],
  ['Character rig', 'npm run check:character'],
  ['Creator studio', 'npm run check:creator'],
  ['Main cast', 'npm run check:cast'],
  ['Economy', 'npm run check:finance'],
  ['Acceptance suite', 'npm test'],
];

if (!fast) {
  steps.push(['Production build', 'npm run build']);
  steps.push(['Catalog and preview provenance', 'npm run assets:check']);
}

const results = [];
for (const [label, command] of steps) {
  console.log(`\n=== ${label} ===\n$ ${command}`);
  const started = Date.now();
  const result = spawnSync(command, {
    shell: true,
    stdio: 'inherit',
    cwd: process.cwd(),
    env: process.env,
  });
  const duration = ((Date.now() - started) / 1000).toFixed(1);
  const status = result.status ?? 1;
  results.push({ label, status, duration });
  if (status !== 0) {
    console.error(`\n${label} failed (exit ${status}).`);
    break;
  }
}

const failed = results.filter((result) => result.status !== 0);
console.log('\n=== Verification summary ===');
for (const result of results) {
  console.log(`  ${result.status === 0 ? 'ok  ' : 'FAIL'} ${result.label} (${result.duration}s)`);
}
if (failed.length) {
  console.error(`\n${failed.length} step(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${results.length} verification steps passed${fast ? ' (fast mode)' : ''}.`);
