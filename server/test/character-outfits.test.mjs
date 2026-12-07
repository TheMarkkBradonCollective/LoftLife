/**
 * Saved outfits must redress authored characters too: their clothes live on the
 * creator look, so an outfit carries that wardrobe slice — never the body,
 * skin, sliders or facial hair, which stay foundational and paid.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import {
  DEFAULT_AVATAR,
  applyOutfit,
  makeoverChanges,
  outfitFromAvatar,
} from '../../shared/character.mjs';
import { DEFAULT_CREATOR_LOOK } from '../../shared/creator-bases.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-outfits-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let server;
let base;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb?.();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter += 1)}`;

async function api(method, route, { token, body } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

async function newAccount() {
  const handle = `o${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: {
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
      avatar: { ...DEFAULT_AVATAR, name: handle, creator: authoredLook },
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json;
}

const authoredLook = {
  ...DEFAULT_CREATOR_LOOK,
  base: 'masc',
  skin: '#5a3a2a',
  sliders: { height: 0.6, weight: 0.4 },
  hair: 'hair_afro',
  extras: ['acc_sunglasses'],
};

const wardrobeConfig = {
  topStyle: 'tee',
  topColor: '#e6dfd3',
  bottomStyle: 'jeans',
  bottomColor: '#2b3a2a',
  shoeColor: '#1b1b1b',
  accessory: 'none',
  jewelry: 'none',
  carry: 'none',
};

test('outfitFromAvatar saves an authored character wardrobe without foundations', () => {
  const avatar = { ...DEFAULT_AVATAR, topStyle: 'hoodie', creator: authoredLook };
  const outfit = outfitFromAvatar(avatar);

  assert.equal(outfit.creator.hair, 'hair_afro');
  assert.deepEqual(outfit.creator.extras, ['acc_sunglasses']);
  for (const key of ['base', 'skin', 'sliders', 'facialHair', 'v']) {
    assert.equal(key in outfit.creator, false, `${key} must never travel in an outfit`);
  }
  assert.equal(outfit.topStyle, 'hoodie');

  // A legacy character has no creator wardrobe to save.
  assert.equal('creator' in outfitFromAvatar(DEFAULT_AVATAR), false);
});

test('applyOutfit redresses an authored character and keeps its body', () => {
  const current = { ...DEFAULT_AVATAR, creator: authoredLook };
  const next = applyOutfit(current, {
    ...wardrobeConfig,
    topColor: '#112233',
    creator: {
      hair: 'hair_long_curls',
      extras: ['jewel_chain'],
      colors: { top: '#ff0000' },
    },
  });

  assert.equal(next.creator.base, 'masc', 'a saved outfit never changes the body');
  assert.deepEqual(next.creator.sliders, { height: 0.6, weight: 0.4 });
  assert.equal(next.creator.hair, 'hair_long_curls');
  assert.deepEqual(next.creator.extras, ['jewel_chain']);
  assert.deepEqual(next.creator.colors, { top: '#ff0000' });
  assert.equal(next.topColor, '#112233');

  // A creator outfit cannot add an authored body to a legacy character.
  const legacy = applyOutfit({ ...DEFAULT_AVATAR }, { creator: { hair: 'hair_afro' } });
  assert.equal(legacy.creator, undefined);
});

test('dropping an authored character is a foundational change', () => {
  const withCreator = { ...DEFAULT_AVATAR, creator: DEFAULT_CREATOR_LOOK };
  assert.deepEqual(makeoverChanges(withCreator, { ...DEFAULT_AVATAR }), ['creator']);
  // First adoption is creation, not a makeover.
  assert.deepEqual(makeoverChanges({ ...DEFAULT_AVATAR }, withCreator), []);
  assert.deepEqual(makeoverChanges(withCreator, withCreator), []);
});

test('saved outfits carry an authored character wardrobe through the API', async () => {
  const account = await newAccount();
  const config = { ...wardrobeConfig, creator: authoredLook };

  const saved = await api('POST', '/api/outfits', {
    token: account.token,
    body: { name: 'Creator Casual', config },
  });
  assert.ok([200, 201].includes(saved.status), JSON.stringify(saved.json));

  const list = await api('GET', '/api/outfits', { token: account.token });
  assert.equal(list.status, 200);
  const stored = list.json.find((outfit) => outfit.id === saved.json.id);
  assert.ok(stored, 'the outfit is listed back');
  assert.equal(stored.config.creator.hair, 'hair_afro');
  assert.equal('base' in stored.config.creator, false, 'the paid body is never saved');
  assert.equal('skin' in stored.config.creator, false);
  assert.equal('sliders' in stored.config.creator, false);

  // Wearing it only changes wardrobe, so the free profile path accepts it.
  const profile = await api('GET', '/api/profile', { token: account.token });
  assert.equal(profile.json.avatar.creator.base, 'masc');
  const applied = await api('PATCH', '/api/profile', {
    token: account.token,
    body: { avatar: applyOutfit(profile.json.avatar, stored.config) },
  });
  assert.equal(applied.status, 200, JSON.stringify(applied.json));
  assert.equal(applied.json.avatar.creator.base, 'masc', 'wearing an outfit is not a makeover');
  assert.equal(applied.json.avatar.creator.hair, 'hair_afro');
});
