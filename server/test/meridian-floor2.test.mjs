/**
 * Floor 2 acceptance gate.
 *
 * L2 is the approved plus-shaped entertainment level: Theatre north,
 * Nightclub south, Casino west, Cannabis Lounge east and the Entertainment
 * Lobby in the centre. Each destination must be its own networked shell, sit
 * in its approved wing, have a real entrance, reach the lifts, carry a room
 * design and an audio zone, and appear on the building map.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ENTERTAINMENT_CLEAR,
  ENTERTAINMENT_HEIGHT,
  LEVEL_ENTERTAINMENT,
  LEVEL_LOBBY,
  CORES,
  levelBounds,
  levelByNumber,
  levelPlates,
  validateArchitecture,
} from '../../shared/hotel-architecture.mjs';
import {
  arrivalShellForLevel,
  resolveShellEntry,
  routeBetween,
  shellById,
  shellsForLevel,
} from '../../shared/meridian-shells.mjs';
import { isSameScene } from '../../shared/presence.mjs';
import { shellDesign } from '../../shared/meridian-room-design.mjs';
import {
  L2_ARRIVAL_SHELL,
  L2_DESTINATIONS,
  l2AudioZoneAt,
  l2AudioZones,
} from '../../shared/meridian-l2.mjs';
import { mapFloor, mapSceneForLocation, validateBuildingMap } from '../../shared/building-map.mjs';

const RESIDENT = { userId: 'u_l2', role: 'player', isGuest: false };

test('the master plan and the room designs still validate', () => {
  assert.deepEqual(validateArchitecture(), []);
  assert.deepEqual(validateBuildingMap(), []);
});

test('Floor 2 is the approved 124 x 124 m plus with five plates', () => {
  const level = levelByNumber(LEVEL_ENTERTAINMENT);
  const bounds = levelBounds(level);
  assert.equal(bounds.w, 124);
  assert.equal(bounds.d, 124);
  assert.equal(level.plates.length, 5);
  assert.equal(levelPlates(level).length, 5);

  const centre = level.spaces.find((space) => space.id === 'casino-entry');
  assert.ok(centre.rect.w === 72 && centre.rect.d === 72, 'a 72 x 72 m central hall');
  assert.equal(level.spaces.filter((space) => space.kind === 'void').length, 0, 'no atrium void on L2');
});

test('L2 is taller than L1 and lifts are the only vertical link', () => {
  const l2 = levelByNumber(LEVEL_ENTERTAINMENT);
  const l1 = levelByNumber(LEVEL_LOBBY);
  assert.equal(l2.height, ENTERTAINMENT_HEIGHT);
  assert.equal(l2.height, 12);
  assert.equal(l2.clear, ENTERTAINMENT_CLEAR);
  assert.equal(l2.clear, 10.2);
  assert.ok(l2.height > l1.height, 'L2 is taller than L1');
  assert.deepEqual(l2.cores.sort(), ['lift-atrium-north', 'lift-atrium-south', 'lift-bank-a', 'lift-bank-b']);
  assert.ok(CORES['lift-atrium-north'].serves.includes(2));
  assert.ok(CORES['lift-atrium-south'].serves.includes(2));
  for (const core of Object.values(CORES)) {
    if (core.kind === 'stair' || core.kind === 'elevator') {
      if (core.kind === 'stair') assert.ok(!core.serves.includes(2), `${core.id} must not serve L2`);
    }
  }
});

test('every approved Floor 2 destination has its own room shell', () => {
  const ids = new Set();
  for (const destination of L2_DESTINATIONS) {
    const shell = shellById(destination.shellId);
    assert.ok(shell, `${destination.name} has a shell`);
    assert.equal(shell.name, destination.name);
    assert.equal(shell.level, 2);
    assert.ok(!ids.has(shell.id), `${shell.id} is unique`);
    ids.add(shell.id);
    assert.ok(shell.exits.length > 0, `${shell.id} has an exit`);
    assert.ok(routeBetween(shell.id, arrivalShellForLevel(2).id), `${shell.id} reaches the L2 arrival`);
  }
  assert.equal(ids.size, L2_DESTINATIONS.length);
});

test('each destination sits in its approved wing', () => {
  const rect = (shellId) => shellById(shellId).rect;
  assert.ok(rect('meridian.l2.theatre').z + rect('meridian.l2.theatre').d <= 0, 'Theatre north');
  assert.ok(rect('meridian.l2.nightclub').z >= 0, 'Nightclub south');
  assert.ok(rect('meridian.l2.gaming-hall').x + rect('meridian.l2.gaming-hall').w <= 0, 'Casino west');
  assert.ok(rect('meridian.l2.cannabis-lounge').x >= 0, 'Cannabis Lounge east');
  assert.ok(rect('meridian.l2.nightclub').d > 0);
  // The nightclub carries the DJ stage, dance floor and social lounge.
  assert.ok(shellById('meridian.l2.club-lounge'));
  assert.ok(shellById('meridian.l2.vip-lounge'));
  assert.ok(rect('meridian.l2.club-lounge').x >= rect('meridian.l2.nightclub').x + rect('meridian.l2.nightclub').w);
});

test('the Casino is free-chip virtual entertainment only', () => {
  const gaming = shellById('meridian.l2.gaming-hall');
  const highLimit = shellById('meridian.l2.high-limit');
  assert.match(String(gaming.note), /no cash/i);
  assert.match(String(highLimit.note), /free-chip/i);
  for (const shell of [gaming, highLimit, shellById('meridian.l2.private-room-1'), shellById('meridian.l2.private-room-2')]) {
    assert.equal(shell.category, 'gaming');
    assert.ok(shell.scripts.every((name) => !/cash|wager|buy-chip/i.test(name)), `${shell.id} has no wagering`);
  }
});

test('each destination has a real entrance onto circulation', () => {
  for (const destination of L2_DESTINATIONS) {
    const shell = shellById(destination.shellId);
    if (shell.category === 'circulation') continue;
    const corridor = shell.exits.find((exit) => !exit.vertical);
    assert.ok(corridor, `${shell.id} opens onto the lobby or its wing concourse`);
    const target = shellById(corridor.to);
    assert.ok(target, `${shell.id} exit names a real shell`);
    assert.ok(shell.door || target.category === 'circulation', `${shell.id} entrance is designed`);
  }
});

test('the L2 arrival is the Entertainment Lobby and links to every floor', () => {
  const arrival = arrivalShellForLevel(2);
  assert.equal(arrival.id, L2_ARRIVAL_SHELL);
  assert.equal(arrival.name, 'Entertainment Lobby');
  assert.equal(arrival.category, 'circulation');
  assert.ok(arrival.rect.w >= 40 && arrival.rect.d >= 40, 'the lobby is a real gathering space');
  const lobbyArrival = arrivalShellForLevel(1);
  assert.ok(arrival.exits.some((exit) => exit.vertical && exit.to === lobbyArrival.id), 'lift to L1');
  assert.ok(routeBetween(arrival.id, lobbyArrival.id));
});

test('Floor 2 has its own audio zones, one per destination family', () => {
  const zones = l2AudioZones();
  assert.ok(zones.length >= 8, 'the floor carries separate audio zones');
  assert.equal(new Set(zones.map((zone) => zone.id)).size, zones.length);
  const wingZones = ['theatre', 'nightclub', 'gaming-hall', 'cannabis-lounge'].map((id) => {
    const destination = L2_DESTINATIONS.find((entry) => entry.id === id);
    return destination.zone;
  });
  assert.equal(new Set(wingZones).size, 4, 'the four wings do not share one zone');
  assert.equal(l2AudioZoneAt(0, -55).id, 'city/hotel/l2/theatre');
  assert.equal(l2AudioZoneAt(0, 55).id, 'city/hotel/l2/nightclub');
  assert.equal(l2AudioZoneAt(-55, 0).id, 'city/hotel/l2/casino');
  assert.equal(l2AudioZoneAt(55, 0).id, 'city/hotel/l2/cannabis-lounge');
  assert.equal(l2AudioZoneAt(0, 0).id, 'city/hotel/l2/lobby');
  assert.equal(l2AudioZoneAt(-30, 0).id, 'city/hotel/l2/lobby', 'the lobby between venues');
});

test('each destination has its own room design and lighting level', () => {
  for (const destination of L2_DESTINATIONS) {
    const design = shellDesign(destination.shellId);
    assert.ok(design, `${destination.shellId} has a design`);
    assert.equal(design.shellId, destination.shellId);
    assert.ok(['morning', 'day', 'evening', 'night'].includes(design.lighting.mood));
    assert.ok(design.lighting.lux >= 20 && design.lighting.lux <= 2000, `${design.shellId} lux in range`);
  }
  const nightclub = shellDesign('meridian.l2.nightclub');
  const theatre = shellDesign('meridian.l2.theatre');
  const casino = shellDesign('meridian.l2.gaming-hall');
  const cannabis = shellDesign('meridian.l2.cannabis-lounge');
  assert.equal(nightclub.lighting.lux, 45);
  assert.equal(theatre.lighting.lux, 120);
  assert.equal(casino.lighting.lux, 150);
  assert.equal(cannabis.lighting.lux, 90);
  assert.notEqual(nightclub.lighting.lux, theatre.lighting.lux);
  assert.notEqual(casino.materials.floor, cannabis.materials.floor);
});

test('Floor 2 appears on the building map with every destination', () => {
  const floor = mapFloor(2);
  assert.ok(floor);
  const spaceIds = new Set(floor.spaces.map((space) => space.spaceId));
  for (const id of ['theatre', 'nightclub', 'gaming-hall', 'cannabis-lounge', 'arcade-hall', 'music-venue', 'ent-bar', 'ent-event-space', 'casino-entry']) {
    assert.ok(spaceIds.has(id), `map shows ${id}`);
  }
  const scene = mapSceneForLocation('casino');
  assert.ok(scene);
  assert.equal(scene.level, 2);
  assert.match(scene.label, /Entertainment/i);
});

test('multiplayer: L2 shells are separate scenes inside the one city instance', () => {
  const nightclub = shellById('meridian.l2.nightclub');
  const theatre = shellById('meridian.l2.theatre');
  assert.equal(isSameScene({ shell: nightclub.id }, { shell: theatre.id }), false);
  assert.equal(isSameScene({ shell: nightclub.id }, { shell: nightclub.id }), true);

  // A resident may enter the public venues; the entry is accepted with a count.
  const entry = resolveShellEntry({ shellId: nightclub.id, actor: RESIDENT, players: [] });
  assert.equal(entry.ok, true);
  assert.equal(entry.count, 1);
  assert.equal(entry.capacity, nightclub.capacity);

  // The theatre holds up to 160, and refuses entry above that.
  assert.equal(theatre.capacity, 160);
  const full = Array.from({ length: theatre.capacity }, (_, index) => ({
    connId: `t${index}`,
    userId: `t${index}`,
    shell: theatre.id,
  }));
  assert.equal(resolveShellEntry({ shellId: theatre.id, actor: RESIDENT, players: full }).code, 'shell_full');

  const l2Shells = shellsForLevel(2);
  assert.equal(l2Shells.length, 25);
  assert.equal(new Set(l2Shells.map((shell) => shell.id)).size, 25);
});
