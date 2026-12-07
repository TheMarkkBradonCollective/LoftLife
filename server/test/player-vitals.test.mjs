import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STAMINA_DRAIN_PER_SECOND,
  SURVIVAL_ENABLED,
  applyVitals,
  createPlayerVitals,
  nextVitals,
  vitalsForDisplay,
} from '../../shared/player-vitals.mjs';

test('everyone starts at 100 health, stamina, hunger and thirst', () => {
  const vitals = createPlayerVitals();
  assert.deepEqual(
    { health: vitals.health, stamina: vitals.stamina, hunger: vitals.hunger, thirst: vitals.thirst },
    { health: 100, stamina: 100, hunger: 100, thirst: 100 }
  );
});

test('survival depletion is not enabled yet', () => {
  assert.equal(SURVIVAL_ENABLED, false);
});

test('sprinting drains stamina at the declared rate', () => {
  const start = createPlayerVitals();
  const after = nextVitals(start, { deltaSeconds: 1, sprinting: true, moving: true });
  assert.equal(after.stamina, 100 - STAMINA_DRAIN_PER_SECOND);
  assert.equal(after.health, 100);
});

test('stamina recovers while walking and while standing still', () => {
  const drained = createPlayerVitals({ stamina: 40 });
  const walking = nextVitals(drained, { deltaSeconds: 1, sprinting: false, moving: true });
  assert.ok(walking.stamina > 40 && walking.stamina < 50);
  const idle = nextVitals(drained, { deltaSeconds: 1, sprinting: false, moving: false });
  assert.ok(idle.stamina > walking.stamina);
});

test('stamina never leaves 0..100 and sprinting in a vehicle does nothing', () => {
  const empty = createPlayerVitals({ stamina: 0 });
  assert.equal(nextVitals(empty, { deltaSeconds: 5, sprinting: true, moving: true }).stamina, 0);
  let full = createPlayerVitals({ stamina: 10 });
  for (let step = 0; step < 40; step += 1) {
    full = nextVitals(full, { deltaSeconds: 1, sprinting: false, moving: false });
  }
  assert.equal(full.stamina, 100);
  const riding = nextVitals(createPlayerVitals({ stamina: 20 }), {
    deltaSeconds: 1,
    sprinting: true,
    inVehicle: true,
  });
  assert.ok(riding.stamina > 20);
});

test('an unchanged vitals state keeps object identity so the HUD does not re-render', () => {
  const vitals = createPlayerVitals();
  assert.equal(nextVitals(vitals, { deltaSeconds: 0.001 }), vitals);
  assert.equal(nextVitals(vitals, { deltaSeconds: 0.1, sprinting: false, moving: false }), vitals);
});

test('hunger and thirst stay at 100 for every player', () => {
  const vitals = createPlayerVitals();
  for (let step = 0; step < 120; step += 1) {
    const next = nextVitals(vitals, { deltaSeconds: 0.5, sprinting: true, moving: true });
    assert.equal(next.hunger, 100);
    assert.equal(next.thirst, 100);
    if (next === vitals) break;
  }
  // A future survival system cannot drain hunger ahead of the feature flag.
  const fed = applyVitals(createPlayerVitals(), { hunger: -40, thirst: -30 });
  assert.equal(fed.hunger, 100);
  assert.equal(fed.thirst, 100);
});

test('health changes only through the authoritative delta path', () => {
  const hurt = applyVitals(createPlayerVitals(), { health: -35 });
  assert.equal(hurt.health, 65);
  const overkill = applyVitals(createPlayerVitals(), { health: -900 });
  assert.equal(overkill.health, 0);
  const healed = applyVitals(overkill, { health: 25 });
  assert.equal(healed.health, 25);
});

test('the display projection rounds values and reports percentages', () => {
  const display = vitalsForDisplay(createPlayerVitals({ stamina: 42.4, health: 88.6 }));
  assert.equal(display.survivalEnabled, false);
  assert.equal(display.health.value, 89);
  assert.equal(display.stamina.value, 42);
  assert.equal(display.stamina.percent, 42);
  assert.equal(display.hunger.percent, 100);
  assert.equal(display.thirst.percent, 100);
  assert.equal(display.health.label, 'Health');
});
