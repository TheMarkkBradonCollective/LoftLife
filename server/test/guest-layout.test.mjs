import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuestLayoutStore, sanitizeGuestLayout } from '../../shared/guest-layout.mjs';

const item = {
  uid: 'g-bed',
  catalogId: 'essentials_bed_black',
  gx: 1,
  gz: 0,
  rot: 0,
  color: '#e8e1d4',
};

test('a guest layout keeps furniture and drops anything that is not a room cell', () => {
  const parsed = sanitizeGuestLayout({
    items: [item, { uid: 'bad', catalogId: 'essentials_bed_black', gx: 40, gz: 0, rot: 0 }, { nope: true }],
    surfaces: { floor: 'walnut_herringbone', wall: 'warm_chalk' },
    mood: 'evening',
  });
  assert.equal(parsed.reset, false);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].catalogId, 'essentials_bed_black');
  assert.equal(parsed.mood, 'evening');
});

test('logout clears the in-memory room and a reconnect does not', () => {
  const store = createGuestLayoutStore();
  const saved = store.apply('guest-1', '205', { items: [item], mood: 'evening' });
  assert.equal(saved.items.length, 1);
  assert.equal(store.list().length, 1);
  // A dropped socket does not call apply. The same guest session still has the room.
  assert.equal(store.get('guest-1').roomNumber, '205');
  const cleared = store.apply('guest-1', '205', { reset: true });
  assert.equal(cleared.reset, true);
  assert.equal(store.list().length, 0);
  assert.equal(store.get('guest-1'), null);
});
