/**
 * Control API authorization and validation against a real HTTP listener.
 * No Discord connection is made; the client and gateway are fakes.
 */
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import express from 'express';
import { createControlApi } from '../lib/control-api.mjs';
import { RoomRegistry } from '../lib/rooms.mjs';

const SECRET = 'test-control-secret-0123456789abcdef';
const silent = { info() {}, warn() {}, error() {}, exception() {} };

const logs = [];
const emptyCollection = {
  find: () => null,
  get: () => null,
  filter: () => emptyCollection,
  first: () => null,
  values: () => [].values(),
};
const guild = {
  id: 'guild',
  roles: { everyone: { id: 'everyone' }, cache: emptyCollection, fetch: async () => {} },
  channels: { cache: emptyCollection, fetch: async () => {} },
  members: { fetch: async () => ({ voice: { channel: null }, roles: { add: async () => {}, remove: async () => {} } }) },
};

const client = { guilds: { fetch: async () => guild } };
const state = { rooms: new RoomRegistry() };
const gateway = {
  postLog: async (entry) => logs.push(entry),
  deleteRoom: async () => true,
};

let server;
let base;

before(async () => {
  const app = express();
  app.use(
    '/control',
    createControlApi({
      client,
      config: { controlSecret: SECRET, guildId: 'guild' },
      logger: silent,
      state,
      gateway,
    })
  );
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function call(method, path, { body, token, raw } = {}) {
  const response = await fetch(`${base}/control${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

test('missing or wrong control secrets are rejected', async () => {
  const missing = await call('POST', '/cities/archive', { body: { cityId: 'abc' } });
  assert.equal(missing.status, 401);
  assert.equal(missing.json.error, 'Unauthorized');

  const wrong = await call('POST', '/cities/archive', { body: { cityId: 'abc' }, token: 'nope' });
  assert.equal(wrong.status, 401);
});

test('a valid secret reaches validation, not Discord internals', async () => {
  const badCity = await call('POST', '/cities/archive', { body: { cityId: '!' }, token: SECRET });
  assert.equal(badCity.status, 400);
  assert.match(badCity.json.error, /city ID/);

  const missingRoom = await call('POST', '/voice/delete', { body: { channelId: '1' }, token: SECRET });
  assert.equal(missingRoom.status, 404);
});

test('unknown routes and actions are 404s, not crashes', async () => {
  assert.equal((await call('GET', '/nope', { token: SECRET })).status, 404);
  assert.equal((await call('POST', '/voice/explode', { body: {}, token: SECRET })).status, 404);
});

test('malformed JSON is rejected without a stack trace', async () => {
  const response = await fetch(`${base}/control/cities/archive`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${SECRET}` },
    body: '{not json',
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.error, 'Invalid JSON body');
});

test('music play requires a member and a direct audio URL', async () => {
  const empty = await call('POST', '/music/play', { body: {}, token: SECRET });
  assert.equal(empty.status, 400);
  assert.match(empty.json.error, /userId/);

  const insecure = await call('POST', '/music/play', {
    body: { userId: '123', url: 'http://example.test/audio.mp3' },
    token: SECRET,
  });
  assert.equal(insecure.status, 400);
  assert.match(insecure.json.error, /HTTPS/);

  const loopback = await call('POST', '/music/play', {
    body: { userId: '123', url: 'https://127.0.0.1/audio.mp3' },
    token: SECRET,
  });
  assert.equal(loopback.status, 400);
  assert.match(loopback.json.error, /not allowed/);
});

test('a valid city archive request is acknowledged', async () => {
  const result = await call('POST', '/cities/archive', { body: { cityId: 'city-1' }, token: SECRET });
  assert.equal(result.status, 200);
  assert.equal(result.json.archived, true);
  assert.ok(logs.some((entry) => entry.title === 'City space archived'));
});
