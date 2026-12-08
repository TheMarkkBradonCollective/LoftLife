#!/usr/bin/env node
/**
 * Meridian shell gate.
 *
 * Asserts that the master floor plan, the shell registry and the independent
 * room-design layer agree, then writes the complete location registry to
 * docs/meridian-shells.json so every shell id, capacity, access rule, script
 * and exit is reviewable outside the code.
 *
 *   node scripts/check-meridian-shells.mjs
 *   node scripts/check-meridian-shells.mjs --no-write
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MASTER_PLAN,
  SHELLS,
  SHELL_CAPACITY_OVERRIDES,
  arrivalShellForLevel,
  routeBetween,
  shellSummary,
  validateShellRegistry,
} from '../shared/meridian-shells.mjs';
import {
  SHELL_DESIGN_OVERRIDES,
  validateShellDesigns,
} from '../shared/meridian-room-design.mjs';
import { validateArchitecture } from '../shared/resort-architecture.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const write = !process.argv.includes('--no-write');

const architecture = validateArchitecture();
const registry = validateShellRegistry();
const design = validateShellDesigns();

const problems = [
  ...architecture.map((problem) => `plan: ${problem}`),
  ...registry.map((problem) => `shell: ${problem}`),
  ...design.map((problem) => `design: ${problem}`),
];

const summary = shellSummary();
console.log(`${summary.building}: ${summary.shells} networked shells`);
console.log(
  `levels: ${Object.entries(summary.byLevel)
    .map(([label, count]) => `${label} ${count}`)
    .join(' · ')}`
);
console.log(
  `categories: ${Object.entries(summary.byCategory)
    .map(([category, count]) => `${category} ${count}`)
    .join(' · ')}`
);
console.log(`suites: ${summary.suites} · configured capacities: ${Object.keys(SHELL_CAPACITY_OVERRIDES).length}`);
console.log(`design overrides: ${Object.keys(SHELL_DESIGN_OVERRIDES).length} · total capacity ${summary.totalCapacity}`);

for (const level of MASTER_PLAN.levels) {
  const arrival = arrivalShellForLevel(level.number);
  const unreachable = SHELLS.filter(
    (shell) => shell.level === level.number && arrival && !routeBetween(shell.id, arrival.id)
  );
  console.log(
    `  ${level.label.padEnd(2)} ${String(level.shells).padStart(3)} shells · arrival ${arrival?.id ?? 'MISSING'}${
      unreachable.length ? ` · ${unreachable.length} unreachable` : ''
    }`
  );
}

if (write) {
  const registryFile = path.join(root, 'docs/meridian-shells.json');
  const payload = {
    generatedBy: 'scripts/check-meridian-shells.mjs',
    building: MASTER_PLAN.name,
    summary,
    capacities: SHELL_CAPACITY_OVERRIDES,
    designOverrides: SHELL_DESIGN_OVERRIDES,
    plan: MASTER_PLAN.levels,
    shells: SHELLS.map((shell) => ({
      id: shell.id,
      name: shell.name,
      level: shell.level,
      label: shell.label,
      category: shell.category,
      role: shell.role,
      room: shell.roomNumber,
      capacity: shell.capacity,
      access: shell.access.mode,
      private: shell.private,
      scripts: shell.scripts,
      interactions: shell.interactions,
      exits: shell.exits,
    })),
  };
  fs.writeFileSync(registryFile, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`wrote ${path.relative(root, registryFile)}`);
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const problem of problems.slice(0, 40)) console.error(`  - ${problem}`);
  if (problems.length > 40) console.error(`  … ${problems.length - 40} more`);
  process.exit(1);
}

console.log('\nOK: the master plan, the shell registry and the room designs agree.');
