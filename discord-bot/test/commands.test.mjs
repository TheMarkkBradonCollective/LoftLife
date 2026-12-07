import assert from 'node:assert/strict';
import test from 'node:test';
import { COMMANDS, COMMAND_BY_NAME } from '../lib/commands.mjs';
import { ROLE_TIERS } from '../lib/roles.mjs';

test('command names are unique and lowercase', () => {
  const names = COMMANDS.map((command) => command.name);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.match(name, /^[a-z]+$/);
});

test('every command names a real permission tier', () => {
  const tiers = new Set(ROLE_TIERS.map((tier) => tier.key));
  for (const command of COMMANDS) assert.ok(tiers.has(command.tier), `${command.name} has tier ${command.tier}`);
});

test('administrative commands are founder-gated', () => {
  assert.equal(COMMAND_BY_NAME.setup.tier, 'founder');
  assert.equal(COMMAND_BY_NAME.update.tier, 'founder');
  assert.equal(COMMAND_BY_NAME.setup.defaultPermission, 'Administrator');
  assert.equal(COMMAND_BY_NAME.update.defaultPermission, 'Administrator');
});

test('moderation commands require at least moderator', () => {
  for (const name of ['warn', 'timeout', 'kick', 'purge', 'slowmode', 'lock', 'unlock']) {
    assert.ok(['moderator', 'administrators'].includes(COMMAND_BY_NAME[name].tier), name);
  }
  assert.equal(COMMAND_BY_NAME.ban.tier, 'administrators');
  assert.equal(COMMAND_BY_NAME.unban.tier, 'administrators');
});

test('member commands are available to everyone', () => {
  for (const name of ['link', 'unlink', 'whois', 'help', 'ping', 'userinfo', 'serverinfo', 'room']) {
    assert.equal(COMMAND_BY_NAME[name].tier, 'loftlife-member', name);
  }
});

test('required options are marked', () => {
  const link = COMMAND_BY_NAME.link.options.find((option) => option.name === 'code');
  assert.equal(link.required, true);
  const warn = COMMAND_BY_NAME.warn.options.find((option) => option.name === 'member');
  assert.equal(warn.type, 'user');
  assert.equal(warn.required, true);
});

test('the room command exposes the full owner control set', () => {
  const subs = COMMAND_BY_NAME.room.options.map((option) => option.name).sort();
  assert.deepEqual(subs, ['delete', 'invite', 'kick', 'limit', 'lock', 'rename', 'unlock']);
});
