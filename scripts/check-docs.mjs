/**
 * Documentation truth gate.
 *
 * The product has had four different descriptions of the same building. This
 * gate makes that impossible to merge again: current documents must agree with
 * `shared/hotel-layout.mjs`, and superseded documents are explicitly excluded.
 *
 * Run with `npm run check:docs`; it is part of `npm run verify`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOTEL_TOTAL_ROOMS, MAX_GUEST_ROOMS } from '../shared/hotel-layout.mjs';
import { BUILDING_NAME } from '../shared/resort-architecture.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Documents that make current claims. Historical reports, research records and
 * the recovery documents (which quote old values as findings) are deliberately
 * not scanned. Add a new current document here when it starts asserting facts.
 */
const CURRENT_DOCS = [
  'README.md',
  'plan.md',
  'docs/ACCEPTANCE.md',
  'docs/MASTER-ROADMAP.md',
  'docs/MAPS-NAVIGATION.md',
  'docs/MERIDIAN-BUILDING.md',
  'docs/ROADMAP.md',
  'docs/ARCHITECTURE.md',
  'docs/INTERACTIONS.md',
  'docs/CITY-MASTERPLAN.md',
  'docs/BUILDING-MULTIFLOOR.md',
  'docs/MULTIPLAYER-VALIDATION.md',
  'docs/PLAYER-HUD.md',
  'docs/HUD-REDESIGN.md',
  'docs/DEVICE-COMPATIBILITY.md',
];

/** Old contracts that must not reappear in a current document. */
const FORBIDDEN = [
  { pattern: /\b65 suites\b/i, why: 'the pre-rebuild suite count' },
  { pattern: /\b65[- ]rooms?\b/i, why: 'the pre-rebuild suite count' },
  { pattern: /\bnine[- ]levels?\b/i, why: 'the pre-rebuild level count' },
  { pattern: /\bseven[- ]floors?\b/i, why: 'the pre-Meridian hotel' },
  {
    pattern: /\bYuanzi\b|\bTongbao\b/i,
    why: 'the retired two-currency economy',
    // Product documents must not revive the old wallets; the architecture doc
    // may still list the legacy database columns.
    only: new Set([
      'README.md',
      'plan.md',
      'docs/ROADMAP.md',
      'docs/ACCEPTANCE.md',
      'docs/MAPS-NAVIGATION.md',
    ]),
  },
  { pattern: /\bGrand Hotel\b/, why: 'the old building name (use BUILDING_NAME)' },
];

/** Facts every current product document must state correctly. */
const REQUIRED = [
  {
    file: 'README.md',
    needles: [
      BUILDING_NAME,
      `${HOTEL_TOTAL_ROOMS} suites`,
      'ten-level',
      'MARKS',
    ],
  },
  {
    file: 'plan.md',
    needles: [String(HOTEL_TOTAL_ROOMS), 'ten-level'],
  },
  {
    file: 'docs/MERIDIAN-BUILDING.md',
    needles: [`${HOTEL_TOTAL_ROOMS} suites`, `${MAX_GUEST_ROOMS}`],
  },
  {
    file: 'docs/MAPS-NAVIGATION.md',
    needles: ['Ten floors', String(HOTEL_TOTAL_ROOMS)],
  },
];

const failures = [];

for (const relative of CURRENT_DOCS) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) {
    failures.push(`${relative}: listed as a current document but missing`);
    continue;
  }
  const text = fs.readFileSync(absolute, 'utf8');
  const lines = text.split(/\r?\n/);
  for (const rule of FORBIDDEN) {
    if (rule.only && !rule.only.has(relative)) continue;
    lines.forEach((line, index) => {
      if (rule.pattern.test(line)) {
        failures.push(`${relative}:${index + 1}: ${rule.why} — ${line.trim()}`);
      }
    });
  }
}

for (const { file, needles } of REQUIRED) {
  const absolute = path.join(root, file);
  if (!fs.existsSync(absolute)) {
    failures.push(`${file}: required fact file missing`);
    continue;
  }
  const text = fs.readFileSync(absolute, 'utf8');
  for (const needle of needles) {
    if (!text.includes(needle)) {
      failures.push(`${file}: does not state the current fact "${needle}"`);
    }
  }
}

if (failures.length) {
  console.error(`Documentation truth gate failed (${failures.length}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(
  `Documentation truth gate passed: ${CURRENT_DOCS.length} current documents agree with ` +
    `${BUILDING_NAME} (${HOTEL_TOTAL_ROOMS} suites, ${MAX_GUEST_ROOMS} guest rooms).`
);
