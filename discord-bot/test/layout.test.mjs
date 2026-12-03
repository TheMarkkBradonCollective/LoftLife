import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATEGORY_ORDER,
  CHANNEL_SPECS,
  categoryOverwrites,
  channelOverwrites,
  findDuplicateChannels,
} from '../lib/layout.mjs';
import { EMBED_MARKER, markerFor, setupEmbeds, actionEmbed } from '../lib/embeds.mjs';

// Discord permission bits used by the layout.
const FLAGS = {
  ViewChannel: 1024n,
  ReadMessageHistory: 65536n,
  SendMessages: 2048n,
  ManageMessages: 8192n,
  Connect: 1048576n,
  Speak: 2097152n,
  CreatePublicThreads: 34359738368n,
  CreatePrivateThreads: 68719476736n,
  MentionEveryone: 131072n,
  AttachFiles: 32768n,
  ManageThreads: 17179869184n,
};
const EVERYONE = 'everyone';
const ROLES = {
  Founder: 'r-founder',
  Director: 'r-director',
  Management: 'r-management',
  Administrator: 'r-admin',
  Moderator: 'r-mod',
  Support: 'r-support',
  Member: 'r-member',
};

test('categories are ordered top to bottom', () => {
  assert.deepEqual(CATEGORY_ORDER, [
    'START HERE',
    'COMMUNITY',
    'HELP & SUPPORT',
    'VOICE LOUNGES',
    'LOFTLIFE STAFF',
  ]);
});

test('every migration requirement has a channel', () => {
  const names = CHANNEL_SPECS.map((spec) => spec.name);
  for (const required of [
    'welcome',
    'rules',
    'choose-your-roles',
    'account-linking',
    'announcements',
    'general-chat',
    'introductions',
    'events',
    'support',
    'voice-rooms',
    'create-lobby',
    'staff-chat',
    'mod-log',
    'integration-logs',
  ]) {
    assert.ok(names.includes(required), `${required} must exist`);
  }
});

test('the staff category hides itself from @everyone', () => {
  const rows = categoryOverwrites('LOFTLIFE STAFF', ROLES, FLAGS, EVERYONE);
  const everyone = rows.find((row) => row.id === EVERYONE);
  assert.ok((everyone.deny & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  assert.equal(rows.filter((row) => row.id !== EVERYONE).length, 6);
});

test('non-staff categories do not receive staff overwrites', () => {
  assert.deepEqual(categoryOverwrites('COMMUNITY', ROLES, FLAGS, EVERYONE), []);
});

test('staff chat and mod log deny @everyone and allow staff', () => {
  const modLog = CHANNEL_SPECS.find((spec) => spec.name === 'mod-log');
  const rows = channelOverwrites(modLog, ROLES, FLAGS, EVERYONE);
  const everyone = rows.find((row) => row.id === EVERYONE);
  assert.ok((everyone.deny & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  const moderator = rows.find((row) => row.id === ROLES.Moderator);
  assert.ok((moderator.allow & FLAGS.ReadMessageHistory) === FLAGS.ReadMessageHistory);
  assert.equal(moderator.allow & FLAGS.SendMessages, 0n, 'moderators read the log, managers write it');
  const management = rows.find((row) => row.id === ROLES.Management);
  assert.ok((management.allow & FLAGS.SendMessages) === FLAGS.SendMessages);
});

test('integration logs are limited to management and above', () => {
  const spec = CHANNEL_SPECS.find((item) => item.name === 'integration-logs');
  const rows = channelOverwrites(spec, ROLES, FLAGS, EVERYONE);
  const ids = rows.map((row) => row.id);
  assert.ok(ids.includes(ROLES.Management));
  assert.ok(!ids.includes(ROLES.Moderator));
  assert.ok(!ids.includes(ROLES.Support));
});

test('announcements are read-only for members and writable for staff', () => {
  const spec = CHANNEL_SPECS.find((item) => item.name === 'announcements');
  const rows = channelOverwrites(spec, ROLES, FLAGS, EVERYONE);
  const everyone = rows.find((row) => row.id === EVERYONE);
  assert.ok((everyone.deny & FLAGS.SendMessages) === FLAGS.SendMessages);
  const support = rows.find((row) => row.id === ROLES.Support);
  assert.ok((support.allow & FLAGS.SendMessages) === FLAGS.SendMessages);
});

test('support channel is visible to everyone but only staff can manage messages', () => {
  const spec = CHANNEL_SPECS.find((item) => item.name === 'support');
  const rows = channelOverwrites(spec, ROLES, FLAGS, EVERYONE);
  const everyone = rows.find((row) => row.id === EVERYONE);
  assert.ok((everyone.allow & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  assert.ok((everyone.allow & FLAGS.SendMessages) === FLAGS.SendMessages, 'members can ask for help');
  assert.ok((everyone.deny & FLAGS.MentionEveryone) === FLAGS.MentionEveryone, 'no @everyone pings');
  const moderator = rows.find((row) => row.id === ROLES.Moderator);
  assert.ok((moderator.allow & FLAGS.ManageMessages) === FLAGS.ManageMessages);
});

test('the voice lobby is joinable by everyone', () => {
  const spec = CHANNEL_SPECS.find((item) => item.name === 'create-lobby');
  const rows = channelOverwrites(spec, ROLES, FLAGS, EVERYONE);
  assert.equal(rows.length, 1);
  assert.ok((rows[0].allow & FLAGS.Connect) === FLAGS.Connect);
});

test('duplicate channels are detected per category and type', () => {
  const duplicates = findDuplicateChannels([
    { id: '1', name: 'welcome', type: 0, parentId: 'a' },
    { id: '2', name: 'welcome', type: 0, parentId: 'a' },
    { id: '3', name: 'welcome', type: 0, parentId: 'b' },
    { id: '4', name: 'Welcome', type: 0, parentId: 'a' },
  ]);
  assert.equal(duplicates.length, 1);
  assert.equal(duplicates[0].length, 3);
});

test('setup embeds cover every required guide exactly once', () => {
  const entries = setupEmbeds();
  const keys = entries.map((entry) => `${entry.channel}:${entry.key}`);
  assert.equal(new Set(keys).size, keys.length, 'markers are unique');

  const text = JSON.stringify(entries);
  for (const phrase of [
    'Welcome to LoftLife',
    'Community Guidelines',
    'Choose your roles',
    'Link your LoftLife account',
    'Official LoftLife announcements',
    'Support & reporting',
    'Community information',
    'Temporary voice rooms',
  ]) {
    assert.ok(text.includes(phrase), `missing guide: ${phrase}`);
  }
});

test('markers embed the channel and key for idempotent edits', () => {
  assert.equal(markerFor('rules', 'rules'), `${EMBED_MARKER}:rules:rules`);
  assert.notEqual(markerFor('rules', 'rules'), markerFor('welcome', 'welcome'));
});

test('action embeds keep the brand colour and footer', () => {
  const embed = actionEmbed({ title: 'Test', description: 'Body' });
  assert.equal(embed.footer.text, 'LoftLife');
  assert.equal(typeof embed.color, 'number');
  assert.equal(embed.title, 'Test');
});
