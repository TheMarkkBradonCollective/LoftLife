/**
 * UI consistency ratchet.
 *
 * `scripts/ui-baseline.json` records the current UI debt per file. The gate
 * fails when a file grows its debt, and fails unconditionally if the retired
 * "Grand Hotel" name returns. Fixing debt is always allowed; run
 * `node scripts/check-ui.mjs --update` after a migration to lower the baseline.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const BASELINE_PATH = join(ROOT, 'scripts', 'ui-baseline.json');
const UPDATE = process.argv.includes('--update');

const RULES = [
  {
    id: 'tiny-type',
    label: 'type below 12px in a class',
    test: /text-\[(?:8|9|10|11)px\]/g,
    exts: ['.ts', '.tsx'],
  },
  {
    id: 'tiny-css',
    label: 'font-size below 12px in CSS',
    test: /font-size:\s*(?:8|9|10|11)px/g,
    exts: ['.css'],
  },
  {
    id: 'offscale-type',
    label: 'off-scale arbitrary type size',
    test: /text-\[(?:13|15|17|18|19)px\]/g,
    exts: ['.ts', '.tsx'],
  },
  {
    id: 'raw-hex',
    label: 'raw hex colour in UI source',
    test: /#[0-9a-fA-F]{3,8}\b/g,
    exts: ['.ts', '.tsx'],
    scope: ['src/components/', 'src/hud/', 'src/brand/', 'src/platform/'],
  },
  {
    id: 'arbitrary-z',
    label: 'arbitrary z-index',
    test: /z-\[[0-9]+\]/g,
    exts: ['.ts', '.tsx'],
    scope: ['src/components/', 'src/hud/', 'src/brand/', 'src/platform/'],
  },
  {
    id: 'old-brand',
    label: 'retired "Grand Hotel" name',
    test: /Grand Hotel|GRAND HOTEL/g,
    exts: ['.ts', '.tsx', '.mjs', '.css'],
    hardZero: true,
  },
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

const files = walk(join(ROOT, 'src')).map((path) => relative(ROOT, path));
const current = { totals: {}, files: {} };
for (const rule of RULES) current.totals[rule.id] = 0;

for (const file of files) {
  const ext = file.slice(file.lastIndexOf('.'));
  const source = readFileSync(join(ROOT, file), 'utf8');
  for (const rule of RULES) {
    if (!rule.exts.includes(ext)) continue;
    if (rule.scope && !rule.scope.some((prefix) => file.startsWith(prefix))) continue;
    const count = (source.match(rule.test) || []).length;
    if (!count) continue;
    current.totals[rule.id] += count;
    current.files[file] ??= {};
    current.files[file][rule.id] = count;
  }
}

if (UPDATE) {
  writeFileSync(BASELINE_PATH, `${JSON.stringify(current, null, 2)}\n`);
  console.log(`UI baseline updated: ${files.length} source files scanned.`);
  for (const rule of RULES) console.log(`  ${rule.id}: ${current.totals[rule.id]}`);
  process.exit(0);
}

const baseline = existsSync(BASELINE_PATH)
  ? JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))
  : { totals: {}, files: {} };
const failures = [];

for (const rule of RULES) {
  for (const [file, counts] of Object.entries(current.files)) {
    const count = counts[rule.id] ?? 0;
    const allowed = baseline.files?.[file]?.[rule.id] ?? 0;
    if (count > allowed) {
      failures.push(`${file}: ${rule.label} grew ${allowed} -> ${count}`);
    }
  }
  if (rule.hardZero && current.totals[rule.id] > 0) {
    failures.push(`${rule.label}: must be zero, found ${current.totals[rule.id]}`);
  }
}

console.log('UI consistency ratchet');
for (const rule of RULES) {
  const before = baseline.totals?.[rule.id] ?? 0;
  const now = current.totals[rule.id];
  const delta = now - before;
  console.log(
    `  ${rule.id.padEnd(14)} ${String(now).padStart(4)}  (baseline ${before}${
      delta === 0 ? '' : delta > 0 ? `, +${delta}` : `, ${delta}`
    })`
  );
}

if (failures.length) {
  console.error(`\n${failures.length} UI regression(s):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  console.error('\nFix the screen, or lower the baseline only after a real migration.');
  process.exit(1);
}
console.log('\nNo UI regressions against the baseline.');
