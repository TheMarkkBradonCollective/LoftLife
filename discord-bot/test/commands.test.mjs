import assert from 'node:assert/strict';
import test from 'node:test';
import { COMMANDS, COMMAND_BY_NAME } from '../lib/commands.mjs';
import { ROLE_TIERS } from '../lib/roles.mjs';

test('command names are unique and lowercase with hyphens', () => {
  const names = COMMANDS.map((command) => command.name);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.match(name, /^[a-z][a-z-]*$/);
});

test('every command names a real permission tier', () => {
  const tiers = new Set(ROLE_TIERS.map((tier) => tier.key));
  for (const command of COMMANDS) {
    assert.ok(tiers.has(command.tier), `${command.name} has tier ${command.tier}`);
  }
});

test('the requested player commands exist', () => {
  for (const name of [
    'help',
    'verify',
    'link-account',
    'unlink-account',
    'support',
    'report',
    'player-info',
    'game-status',
    'updates',
  ]) {
    assert.equal(COMMAND_BY_NAME[name]?.tier, 'member', name);
    assert.equal(COMMAND_BY_NAME[name]?.capability, undefined, name);
  }
});

test('administrative commands are founder-gated and hidden', () => {
  assert.equal(COMMAND_BY_NAME.setup.tier, 'founder');
  assert.equal(COMMAND_BY_NAME.update.tier, 'founder');
  assert.equal(COMMAND_BY_NAME.setup.defaultPermission, 'Administrator');
  assert.equal(COMMAND_BY_NAME.update.defaultPermission, 'Administrator');
});

test('moderation commands require a moderation tier and the matching capability', () => {
  for (const name of ['warn', 'timeout', 'untimeout', 'purge', 'slowmode', 'lock', 'unlock']) {
    assert.equal(COMMAND_BY_NAME[name].tier, 'moderator', name);
  }
  assert.equal(COMMAND_BY_NAME.warn.capability, 'ModerateMembers');
  assert.equal(COMMAND_BY_NAME.timeout.capability, 'ModerateMembers');
  assert.equal(COMMAND_BY_NAME.purge.capability, 'ManageMessages');
  for (const name of ['kick', 'ban', 'unban']) {
    assert.equal(COMMAND_BY_NAME[name].tier, 'administrator', name);
  }
  assert.equal(COMMAND_BY_NAME.kick.capability, 'KickMembers');
  assert.equal(COMMAND_BY_NAME.ban.capability, 'BanMembers');
  assert.equal(COMMAND_BY_NAME.unban.capability, 'BanMembers');
});

test('a moderator cannot reach kick or ban', () => {
  const tier = ROLE_TIERS.find((entry) => entry.key === 'moderator');
  assert.ok(!tier.permissions.includes('KickMembers'));
  assert.ok(!tier.permissions.includes('BanMembers'));
  assert.equal(COMMAND_BY_NAME.kick.tier, 'administrator');
});

test('leadership commands are gated to leadership', () => {
  assert.equal(COMMAND_BY_NAME.announce.tier, 'director');
  assert.equal(COMMAND_BY_NAME.sync.tier, 'management');
  assert.equal(COMMAND_BY_NAME['publish-updates'].tier, 'management');
});

test('ticket controls are staff-only', () => {
  assert.equal(COMMAND_BY_NAME.ticket.tier, 'support');
  assert.equal(COMMAND_BY_NAME.ticket.defaultPermission, 'ManageThreads');
  const subs = COMMAND_BY_NAME.ticket.options.map((option) => option.name).sort();
  assert.deepEqual(subs, ['assign', 'close', 'note', 'reopen', 'status']);
});

test('required options and choices are declared', () => {
  const code = COMMAND_BY_NAME['link-account'].options.find((option) => option.name === 'code');
  assert.equal(code.required, true);
  const subject = COMMAND_BY_NAME.support.options.find((option) => option.name === 'subject');
  assert.equal(subject.required, true);
  const category = COMMAND_BY_NAME.support.options.find((option) => option.name === 'category');
  assert.deepEqual(
    category.choices.map((choice) => choice.value),
    ['account', 'character', 'purchase', 'building', 'technical', 'bug']
  );
  const reportCategory = COMMAND_BY_NAME.report.options.find((option) => option.name === 'category');
  assert.deepEqual(
    reportCategory.choices.map((choice) => choice.value),
    ['harassment', 'spam', 'cheating', 'content', 'other']
  );
  const warn = COMMAND_BY_NAME.warn.options.find((option) => option.name === 'member');
  assert.equal(warn.type, 'user');
  assert.equal(warn.required, true);
});

test('the room command exposes the full owner control set', () => {
  const subs = COMMAND_BY_NAME.room.options.map((option) => option.name).sort();
  assert.deepEqual(subs, ['delete', 'invite', 'kick', 'limit', 'lock', 'rename', 'unlock']);
});

test('no command duplicates plain Discord features', () => {
  for (const name of ['serverinfo', 'userinfo', 'ping', 'avatar', 'poll']) {
    assert.equal(COMMAND_BY_NAME[name], undefined, name);
  }
});
