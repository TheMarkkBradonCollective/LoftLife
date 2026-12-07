import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DRINK_RESTORE,
  HUNGER_DRAIN_PER_SECOND,
  MEAL_RESTORE,
  STAMINA_DRAIN_PER_SECOND,
  SURVIVAL_ENABLED,
  SURVIVAL_SPRINT_SCALE,
  SURVIVAL_WALK_SCALE,
  THIRST_DRAIN_PER_SECOND,
  applyVitals,
  createPlayerVitals,
  nextVitals,
  servedVitals,
  vitalsForDisplay,
} from '../../shared/player-vitals.mjs';

test('everyone starts at 100 health, stamina, hunger and thirst', () => {
  const vitals = createPlayerVitals();
  assert.deepEqual(
    { health: vitals.health, stamina: vitals.stamina, hunger: vitals.hunger, thirst: vitals.thirst },
    { health: 100, stamina: 100, hunger: 100, thirst: 100 }
  );
});

test('survival depletion is live', () => {
  assert.equal(SURVIVAL_ENABLED, true);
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

test('hunger and thirst deplete every second instead of sitting at 100', () => {
  let vitals = createPlayerVitals();
  for (let step = 0; step < 60; step += 1) {
    vitals = nextVitals(vitals, { deltaSeconds: 1 });
  }
  const hungerDrained = 100 - vitals.hunger;
  const thirstDrained = 100 - vitals.thirst;
  assert.ok(Math.abs(hungerDrained - HUNGER_DRAIN_PER_SECOND * 60) < 0.05, `hunger drained ${hungerDrained}`);
  assert.ok(Math.abs(thirstDrained - THIRST_DRAIN_PER_SECOND * 60) < 0.05, `thirst drained ${thirstDrained}`);
  assert.ok(vitals.hunger < 100 && vitals.thirst < 100);
});

test('activity and suspension change the survival rate', () => {
  const walk = nextVitals(createPlayerVitals(), { deltaSeconds: 1, moving: true });
  const sprint = nextVitals(createPlayerVitals(), { deltaSeconds: 1, moving: true, sprinting: true });
  const idle = nextVitals(createPlayerVitals(), { deltaSeconds: 1 });
  const paused = nextVitals(createPlayerVitals(), { deltaSeconds: 1, suspended: true });
  const hungerLoss = (state) => 100 - state.hunger;
  assert.ok(Math.abs(hungerLoss(walk) - HUNGER_DRAIN_PER_SECOND * SURVIVAL_WALK_SCALE) < 0.01);
  assert.ok(Math.abs(hungerLoss(sprint) - HUNGER_DRAIN_PER_SECOND * SURVIVAL_SPRINT_SCALE) < 0.01);
  assert.ok(hungerLoss(sprint) > hungerLoss(walk) && hungerLoss(walk) > hungerLoss(idle));
  assert.equal(paused.hunger, 100);
  assert.equal(paused.thirst, 100);
});

test('survival bars never leave 0..100 and cannot drain a whole bar in one step', () => {
  let low = createPlayerVitals({ hunger: 1, thirst: 1 });
  for (let step = 0; step < 300; step += 1) {
    low = nextVitals(low, { deltaSeconds: 1, sprinting: true, moving: true });
  }
  assert.equal(low.hunger, 0);
  assert.equal(low.thirst, 0);
  const empty = createPlayerVitals({ hunger: 0, thirst: 0 });
  assert.equal(nextVitals(empty, { deltaSeconds: 1 }).hunger, 0);
  // A single step is clamped to one second, so a backgrounded tab cannot drain
  // a whole bar when it resumes.
  const full = createPlayerVitals();
  const resumed = nextVitals(full, { deltaSeconds: 600 });
  assert.ok(Math.abs(resumed.hunger - (100 - HUNGER_DRAIN_PER_SECOND)) < 1e-5);
});

test('a paused or unchanged vitals state keeps object identity', () => {
  const vitals = createPlayerVitals();
  assert.equal(nextVitals(vitals, { deltaSeconds: 0 }), vitals);
  assert.equal(nextVitals(vitals, { deltaSeconds: 0.1, sprinting: false, moving: false, suspended: true }), vitals);
  // Survival keeps sub-point precision, so the store — not the model — decides
  // when the HUD re-renders (see src/game/vitals.ts).
  const stepped = nextVitals(vitals, { deltaSeconds: 0.5 });
  assert.ok(stepped.hunger < 100 && stepped.hunger > 99.9);
});

test('a meal at the garden terrace and a drink at the bar restore the live bars', () => {
  const hungry = createPlayerVitals({ hunger: 20, thirst: 15 });
  const fed = servedVitals(hungry, 'meal');
  assert.equal(fed.hunger, 20 + MEAL_RESTORE);
  assert.equal(fed.thirst, 15, 'a meal does not hydrate');
  const hydrated = servedVitals(hungry, 'drink');
  assert.equal(hydrated.thirst, 15 + DRINK_RESTORE);
  assert.equal(hydrated.hunger, 20, 'a drink does not feed');
  const both = servedVitals(hungry, 'both');
  assert.equal(both.hunger, 20 + MEAL_RESTORE);
  assert.equal(both.thirst, 15 + DRINK_RESTORE);
  assert.equal(servedVitals(createPlayerVitals(), 'meal').hunger, 100, 'restoring clamps at full');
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
  const display = vitalsForDisplay(createPlayerVitals({ stamina: 42.4, health: 88.6, hunger: 61.7, thirst: 33.2 }));
  assert.equal(display.survivalEnabled, true);
  assert.equal(display.health.value, 89);
  assert.equal(display.stamina.value, 42);
  assert.equal(display.stamina.percent, 42);
  assert.equal(display.hunger.value, 62);
  assert.equal(display.thirst.percent, 33);
  assert.equal(display.health.label, 'Health');
});
