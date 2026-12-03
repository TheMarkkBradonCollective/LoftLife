import assert from 'node:assert/strict';
import test from 'node:test';
import { ApplicationCommandOptionType } from 'discord.js';
import { buildCommandPayloads } from '../lib/register.mjs';
import { COMMANDS } from '../lib/commands.mjs';

const payloads = buildCommandPayloads();
const byName = Object.fromEntries(payloads.map((payload) => [payload.name, payload]));

test('every catalog command produces a valid Discord payload', () => {
  assert.equal(payloads.length, COMMANDS.length);
  for (const payload of payloads) {
    assert.ok(payload.name);
    assert.ok(payload.description.length > 0);
    assert.ok(payload.description.length <= 100);
  }
});

test('room subcommands keep their real option types', () => {
  const room = byName.room;
  const limit = room.options.find((option) => option.name === 'limit');
  assert.equal(limit.type, ApplicationCommandOptionType.Subcommand);
  const number = limit.options.find((option) => option.name === 'number');
  assert.equal(number.type, ApplicationCommandOptionType.Integer);
  assert.equal(number.required, true);
  assert.equal(number.min_value, 0);
  assert.equal(number.max_value, 99);

  const rename = room.options.find((option) => option.name === 'rename');
  const name = rename.options.find((option) => option.name === 'name');
  assert.equal(name.type, ApplicationCommandOptionType.String);
  assert.equal(name.max_length, 90);
});

test('moderation payloads use the right option types and bounds', () => {
  const timeout = byName.timeout.options.find((option) => option.name === 'minutes');
  assert.equal(timeout.type, ApplicationCommandOptionType.Integer);
  assert.equal(timeout.max_value, 40320);

  const warn = byName.warn.options.find((option) => option.name === 'member');
  assert.equal(warn.type, ApplicationCommandOptionType.User);
  assert.equal(warn.required, true);

  const purge = byName.purge.options.find((option) => option.name === 'count');
  assert.equal(purge.type, ApplicationCommandOptionType.Integer);
  assert.equal(purge.min_value, 1);
  assert.equal(purge.max_value, 100);
});

test('administrative commands are hidden behind Administrator by default', () => {
  assert.ok(byName.setup.default_member_permissions);
  assert.ok(byName.update.default_member_permissions);
  assert.equal(byName.setup.default_member_permissions, byName.update.default_member_permissions);
});

test('member commands are visible to everyone', () => {
  for (const name of ['help', 'link', 'room', 'ping']) {
    assert.equal(byName[name].default_member_permissions, undefined);
  }
});
