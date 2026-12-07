import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATEGORY_ORDER,
  CHANNEL_SPECS,
  PRIVATE_CATEGORY_NAMES,
  categoryOverwrites,
  channelOverwrites,
  expectedAccess,
  findDuplicateChannels,
  isPrivateCategory,
  privateChannelNames,
} from '../lib/layout.mjs';
import { EMBED_MARKER, markerFor, setupEmbeds, actionEmbed } from '../lib/embeds.mjs';
import { SELF_ASSIGNABLE_ROLES } from '../lib/roles.mjs';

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
  EmbedLinks: 16384n,
  AddReactions: 64n,
  ManageThreads: 17179869184n,
};
const EVERYONE = 'everyone';
const ROLES = {
  Founder: 'r-founder',
  Directors: 'r-directors',
  Management: 'r-management',
  Administrators: 'r-administrators',
  'Head Moderator': 'r-head-moderator',
  Moderator: 'r-moderator',
  'Support Team': 'r-support',
  'City Creator': 'r-city',
  'Verified Member': 'r-verified',
  'LoftLife Member': 'r-member',
  Player: 'r-player',
  Guest: 'r-guest',
  'Event Team': 'r-event-team',
  'Event Notifications': 'r-event-notify',
  'Update Notifications': 'r-update-notify',
};

const spec = (name) => CHANNEL_SPECS.find((item) => item.name === name);
const overwrite = (rows, id) => rows.find((row) => row.id === id);

test('categories are ordered public first, private staff areas last', () => {
  assert.deepEqual(CATEGORY_ORDER, [
    'START HERE',
    'COMMUNITY',
    'EVENTS',
    'VOICE LOUNGES',
    'SUPPORT',
    'MODERATION',
    'ADMINISTRATION',
    'LEADERSHIP',
  ]);
  assert.deepEqual(PRIVATE_CATEGORY_NAMES, ['MODERATION', 'ADMINISTRATION', 'LEADERSHIP']);
  assert.equal(isPrivateCategory('COMMUNITY'), false);
});

test('every required channel exists exactly once', () => {
  const names = CHANNEL_SPECS.map((item) => item.name);
  assert.equal(new Set(names).size, names.length, 'no duplicate channel specs');
  for (const required of [
    // Leadership
    'founder-headquarters',
    'directors-room',
    'management-office',
    // Administration
    'administrator-headquarters',
    'staff-announcements',
    'internal-operations',
    // Moderation
    'moderator-headquarters',
    'member-reports',
    'moderation-logs',
    // Support
    'support-headquarters',
    'member-support',
    'technical-support',
    'account-assistance',
    // Events
    'event-planning',
    'event-announcements',
    'event-coordination',
    // Community
    'welcome',
    'introductions',
    'general-chat',
    'loftlife-updates',
    'game-discussion',
    'city-creators',
    'community-events',
    // Onboarding and voice
    'rules',
    'choose-your-roles',
    'account-linking',
    'voice-rooms',
    'create-lobby',
  ]) {
    assert.ok(names.includes(required), `${required} must exist`);
  }
});

test('legacy channels are reused and renamed in place', () => {
  const legacy = Object.fromEntries(
    CHANNEL_SPECS.filter((item) => item.legacy).map((item) => [item.name, item.legacy])
  );
  assert.deepEqual(legacy['loftlife-updates'], ['announcements']);
  assert.deepEqual(legacy['community-events'], ['events']);
  assert.deepEqual(legacy['member-support'], ['support']);
  assert.deepEqual(legacy['moderation-logs'], ['mod-log']);
  assert.deepEqual(legacy['internal-operations'], ['integration-logs']);
  assert.deepEqual(legacy['staff-announcements'], ['staff-chat']);
});

test('private categories hide themselves from @everyone', () => {
  for (const name of PRIVATE_CATEGORY_NAMES) {
    const rows = categoryOverwrites(name, ROLES, FLAGS, EVERYONE);
    const everyone = overwrite(rows, EVERYONE);
    assert.ok((everyone.deny & FLAGS.ViewChannel) === FLAGS.ViewChannel, name);
  }
  assert.deepEqual(categoryOverwrites('COMMUNITY', ROLES, FLAGS, EVERYONE), []);
});

test('every private channel denies @everyone at channel level', () => {
  for (const name of privateChannelNames()) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    const everyone = overwrite(rows, EVERYONE);
    assert.ok(
      (everyone.deny & FLAGS.ViewChannel) === FLAGS.ViewChannel,
      `${name} must deny @everyone`
    );
    assert.ok(
      overwrite(rows, ROLES.Founder),
      `${name} must remain visible to Founder`
    );
  }
});

test('leadership rooms narrow to the right tiers', () => {
  const founderRows = channelOverwrites(spec('founder-headquarters'), ROLES, FLAGS, EVERYONE);
  assert.ok(!overwrite(founderRows, ROLES.Directors), 'Directors cannot see Founder HQ');
  assert.ok(!overwrite(founderRows, ROLES.Administrators));

  const directorRows = channelOverwrites(spec('directors-room'), ROLES, FLAGS, EVERYONE);
  assert.ok(overwrite(directorRows, ROLES.Directors));
  assert.ok(!overwrite(directorRows, ROLES.Management));

  const managementRows = channelOverwrites(spec('management-office'), ROLES, FLAGS, EVERYONE);
  assert.ok(overwrite(managementRows, ROLES.Management));
  assert.ok(!overwrite(managementRows, ROLES.Moderator));
});

test('moderation and administration surfaces are private to staff', () => {
  const reports = channelOverwrites(spec('member-reports'), ROLES, FLAGS, EVERYONE);
  assert.ok(overwrite(reports, ROLES.Moderator));
  assert.ok(overwrite(reports, ROLES['Head Moderator']));
  assert.ok(!overwrite(reports, ROLES['Support Team']), 'Support Team is not moderation');
  assert.ok(!overwrite(reports, ROLES['Event Team']), 'Event Team is not moderation');

  const moderationLogs = channelOverwrites(spec('moderation-logs'), ROLES, FLAGS, EVERYONE);
  const moderator = overwrite(moderationLogs, ROLES.Moderator);
  assert.ok((moderator.allow & FLAGS.ReadMessageHistory) === FLAGS.ReadMessageHistory);
  assert.equal(moderator.allow & FLAGS.SendMessages, 0n, 'moderators read the log');
  const admin = overwrite(moderationLogs, ROLES.Administrators);
  assert.ok((admin.allow & FLAGS.SendMessages) === FLAGS.SendMessages);

  const internal = channelOverwrites(spec('internal-operations'), ROLES, FLAGS, EVERYONE);
  assert.ok(overwrite(internal, ROLES.Administrators));
  assert.ok(!overwrite(internal, ROLES.Moderator));
  assert.ok(!overwrite(internal, ROLES['Support Team']));

  const staffAnnouncements = channelOverwrites(spec('staff-announcements'), ROLES, FLAGS, EVERYONE);
  const support = overwrite(staffAnnouncements, ROLES['Support Team']);
  assert.ok(support, 'all staff can read staff announcements');
  assert.equal(support.allow & FLAGS.SendMessages, 0n, 'only leadership writes them');
});

test('support areas are reachable by members and managed by the Support Team', () => {
  const rows = channelOverwrites(spec('member-support'), ROLES, FLAGS, EVERYONE);
  const everyone = overwrite(rows, EVERYONE);
  assert.ok((everyone.allow & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  assert.ok((everyone.allow & FLAGS.SendMessages) === FLAGS.SendMessages, 'members can ask');
  assert.ok((everyone.deny & FLAGS.MentionEveryone) === FLAGS.MentionEveryone, 'no @everyone pings');
  const support = overwrite(rows, ROLES['Support Team']);
  assert.ok((support.allow & FLAGS.ManageMessages) === FLAGS.ManageMessages);

  for (const name of ['technical-support', 'account-assistance']) {
    const channelRows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.ok((overwrite(channelRows, EVERYONE).allow & FLAGS.SendMessages) === FLAGS.SendMessages, name);
  }

  const headquarters = channelOverwrites(spec('support-headquarters'), ROLES, FLAGS, EVERYONE);
  assert.ok((overwrite(headquarters, EVERYONE).deny & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  assert.ok(!overwrite(headquarters, ROLES['LoftLife Member']));
});

test('city creators are gated by the role, not a hidden channel', () => {
  const rows = channelOverwrites(spec('city-creators'), ROLES, FLAGS, EVERYONE);
  assert.ok((overwrite(rows, EVERYONE).deny & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  const city = overwrite(rows, ROLES['City Creator']);
  assert.ok((city.allow & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  assert.ok((city.allow & FLAGS.SendMessages) === FLAGS.SendMessages);
  assert.ok(!overwrite(rows, ROLES['LoftLife Member']));
});

test('events channels split planning from announcements', () => {
  const announcements = channelOverwrites(spec('event-announcements'), ROLES, FLAGS, EVERYONE);
  assert.ok((overwrite(announcements, EVERYONE).allow & FLAGS.ViewChannel) === FLAGS.ViewChannel);
  assert.ok((overwrite(announcements, EVERYONE).deny & FLAGS.SendMessages) === FLAGS.SendMessages);
  const eventTeam = overwrite(announcements, ROLES['Event Team']);
  assert.ok((eventTeam.allow & FLAGS.SendMessages) === FLAGS.SendMessages);

  for (const name of ['event-planning', 'event-coordination']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.ok((overwrite(rows, EVERYONE).deny & FLAGS.ViewChannel) === FLAGS.ViewChannel, name);
    assert.ok(overwrite(rows, ROLES['Event Team']), name);
  }
});

test('notification roles grant no channel access of their own', () => {
  for (const channel of CHANNEL_SPECS) {
    const rows = channelOverwrites(channel, ROLES, FLAGS, EVERYONE);
    assert.ok(!overwrite(rows, ROLES['Event Notifications']), `${channel.name}: Event Notifications`);
    assert.ok(!overwrite(rows, ROLES['Update Notifications']), `${channel.name}: Update Notifications`);
  }
});

test('the voice lobby is joinable by everyone', () => {
  const rows = channelOverwrites(spec('create-lobby'), ROLES, FLAGS, EVERYONE);
  assert.equal(rows.length, 1);
  assert.ok((rows[0].allow & FLAGS.Connect) === FLAGS.Connect);
  assert.ok((rows[0].allow & FLAGS.Speak) === FLAGS.Speak);
});

test('expected access matches the overwrites that were applied', () => {
  const rows = channelOverwrites(spec('member-reports'), ROLES, FLAGS, EVERYONE);
  const expected = expectedAccess(spec('member-reports'), ROLES, EVERYONE);
  assert.deepEqual(
    expected.map((row) => row.id).sort(),
    rows.map((row) => row.id).sort()
  );
  const everyone = expected.find((row) => row.id === EVERYONE);
  assert.equal(everyone.view, false);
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

test('setup embeds cover every guide exactly once and target real channels', () => {
  const entries = setupEmbeds();
  const keys = entries.map((entry) => `${entry.channel}:${entry.key}`);
  assert.equal(new Set(keys).size, keys.length, 'markers are unique');

  const names = new Set(CHANNEL_SPECS.map((item) => item.name));
  for (const entry of entries) {
    assert.ok(names.has(entry.channel), `${entry.channel} must be a managed channel`);
  }

  const text = JSON.stringify(entries);
  for (const phrase of [
    'Welcome to LoftLife',
    'Community Guidelines',
    'Choose your notification roles',
    'Link your LoftLife account',
    'LoftLife updates',
    'Support & reporting',
    'Community information',
    'Temporary voice rooms',
    'City creators',
  ]) {
    assert.ok(text.includes(phrase), `missing guide: ${phrase}`);
  }
});

test('the role picker offers only the two notification roles', () => {
  assert.deepEqual(
    SELF_ASSIGNABLE_ROLES.map((role) => role.name),
    ['Event Notifications', 'Update Notifications']
  );
  assert.ok(SELF_ASSIGNABLE_ROLES.every((role) => role.description.length > 0));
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
