// Meridian parcel-fit study (RECOVERY-PLAN G1, MASTER-ROADMAP M1.1).
//
// Scores every candidate near-airport parcel for the full 212 × 144 m
// envelope and prints the ranking. The study must still choose the parcel
// recorded in shared/resort-architecture.mjs (MERIDIAN_PARCEL_ID); the script
// exits non-zero if it does not, or if the chosen parcel fails a hard rule.
//
// Run with: node scripts/meridian-parcel-study.mjs

import { MERIDIAN_PARCEL_ID } from '../shared/resort-architecture.mjs';
import { parcelStudy } from '../shared/meridian-parcel.mjs';

const results = parcelStudy();
console.log('Meridian parcel-fit study (212 × 144 m, porch facing the forecourt)\n');
for (const r of results) {
  const c = r.candidate;
  const verdict = r.ok ? `score ${r.score.toFixed(1)}` : `rejected: ${r.reasons.join('; ')}`;
  const dist = Number.isFinite(r.airportDistance) ? `${r.airportDistance.toFixed(0)} m to terminal` : 'n/a';
  console.log(
    `${r.id === MERIDIAN_PARCEL_ID ? '→' : ' '} ${r.id.padEnd(22)} ${verdict.padEnd(40)} ${dist.padEnd(18)} ` +
      `retired segments ${r.retiredSegments}, perimeter avenues ${r.perimeterAvenues}` +
      (r.retiredAvenues.length ? `, retires ${r.retiredAvenues.join(', ')}` : '') +
      (c.note ? ` — ${c.note}` : '')
  );
}

const winner = results[0];
const chosen = results.find((r) => r.id === MERIDIAN_PARCEL_ID);
const problems = [];
if (!chosen) problems.push(`recorded parcel ${MERIDIAN_PARCEL_ID} is not a study candidate`);
else if (!chosen.ok) problems.push(`recorded parcel ${MERIDIAN_PARCEL_ID} fails: ${chosen.reasons.join('; ')}`);
if (winner && winner.id !== MERIDIAN_PARCEL_ID) {
  problems.push(`the study now prefers ${winner.id}, but ${MERIDIAN_PARCEL_ID} is recorded`);
}
if (problems.length) {
  console.error('\nParcel study FAILED');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`\nParcel study passed: ${MERIDIAN_PARCEL_ID} is the best-scoring parcel that fits the whole building.`);
