import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DOORBELL_REASON_TEXT,
  doorbellAvailability,
  doorbellOffer,
} from '../../shared/doorbell-rules.mjs';

const residentDoor = {
  id: 'suite-entry:301',
  kind: 'suite',
  locked: true,
  open: false,
  ownerId: 'u_owner',
};

test('a registered visitor is offered the doorbell on a locked resident suite', () => {
  const offer = doorbellOffer({ door: residentDoor, userId: 'u_visitor', role: 'player' });
  assert.equal(offer.ok, true);
  assert.equal(offer.roomNumber, '301');
});

test('guests are never offered a resident doorbell the gateway would refuse', () => {
  // The gateway refuses guest rings (reason "guest"); the menu must not show a
  // dead option for the same request.
  const offer = doorbellOffer({ door: residentDoor, userId: 'g_1', role: 'guest' });
  assert.equal(offer.ok, false);
  assert.equal(offer.reason, 'guest');
  const server = doorbellAvailability({
    suite: { owner_id: 'u_owner' },
    requesterId: 'g_1',
    requesterIsGuest: true,
    ownerOnline: true,
    ownerLocation: 'room',
  });
  assert.equal(server.ok, false);
  assert.equal(server.reason, offer.reason);
});

test('the owner, staff and vacant suites get no doorbell', () => {
  assert.equal(
    doorbellOffer({ door: residentDoor, userId: 'u_owner', role: 'player' }).reason,
    'own_room'
  );
  for (const role of ['admin', 'founder', 'moderator', 'staff']) {
    assert.equal(
      doorbellOffer({ door: residentDoor, userId: 'u_staff', role }).reason,
      'staff',
      `${role} manages doors directly`
    );
  }
  assert.equal(
    doorbellOffer({ door: { ...residentDoor, ownerId: null }, userId: 'u_visitor', role: 'player' })
      .reason,
    'not_found'
  );
});

test('only a locked suite entry has a bell', () => {
  assert.equal(
    doorbellOffer({ door: { ...residentDoor, locked: false }, userId: 'u_visitor', role: 'player' })
      .reason,
    'unlocked'
  );
  for (const id of [
    'suite-bath:301',
    'lobby:restrooms',
    'hallway:housekeeping:7',
  ]) {
    assert.equal(
      doorbellOffer({
        door: { ...residentDoor, id },
        userId: 'u_visitor',
        role: 'player',
      }).reason,
      'not_suite',
      `${id} is not a suite entry`
    );
  }
  assert.equal(
    doorbellOffer({ door: { ...residentDoor, id: 'suite-entry:999' }, userId: 'u_visitor', role: 'player' })
      .reason,
    'not_found'
  );
  assert.equal(
    doorbellOffer({ door: { ...residentDoor, id: 'suite-entry:1' }, userId: 'u_visitor', role: 'player' })
      .reason,
    'not_found'
  );
});

test('signed-out visitors and malformed doors are rejected', () => {
  assert.equal(doorbellOffer({ door: residentDoor, userId: null, role: 'player' }).reason, 'sign_in');
  assert.equal(doorbellOffer({ door: null, userId: 'u_visitor', role: 'player' }).reason, 'not_suite');
  assert.equal(doorbellOffer({ door: undefined }).reason, 'not_suite');
});

test('every offer reason except ok has player-facing copy', () => {
  for (const reason of ['not_suite', 'unlocked', 'sign_in', 'guest', 'staff', 'not_found', 'own_room']) {
    assert.equal(typeof DOORBELL_REASON_TEXT[reason], 'string', reason);
    assert.ok(DOORBELL_REASON_TEXT[reason].length > 0, reason);
  }
});
