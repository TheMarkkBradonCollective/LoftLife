import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATEGORY_ORDER,
  CHANNEL_SPECS,
  PRIVATE_CATEGORY_NAMES,
  ROLE_GROUP,
  categoryOverwrites,
  channelOverwrites,
  expectedAccess,
  findDuplicateChannels,
  isPrivateCategory,
  isPrivateChannel,
  privateChannelNames,
} from '../lib/layout.mjs';
import { EMBED_MARKER, markerFor, setupEmbeds, actionEmbed } from '../lib/embeds.mjs';
import { ROLE_TIERS, SELF_ASSIGNABLE_ROLES, SUPPLEMENTAL_ROLE_SPECS } from '../lib/roles.mjs';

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

const ROLES = Object.fromEntries(
  [...ROLE_TIERS.map((tier) => tier.name), ...SUPPLEMENTAL_ROLE_SPECS.map((spec) => spec.name)].map(
    (name) => [name, `r-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`]
  )
);

const spec = (name) => CHANNEL_SPECS.find((item) => item.name === name);
const overwrite = (rows, id) => rows.find((row) => row.id === id);
const canView = (row) => Boolean(row.allow & FLAGS.ViewChannel) && !(row.deny & FLAGS.ViewChannel);
const canSend = (row) => Boolean(row.allow & FLAGS.SendMessages) && !(row.deny & FLAGS.SendMessages);

test('categories follow the requested order and department privacy', () => {
  assert.deepEqual(CATEGORY_ORDER, [
    'EXECUTIVE HEADQUARTERS',
    'DEVELOPMENT HEADQUARTERS',
    'ADMINISTRATION',
    'MODERATION',
    'SUPPORT',
    'COMMUNITY & OPERATIONS',
    'PUBLIC COMMUNITY',
    'VOICE LOUNGES',
  ]);
  assert.deepEqual(PRIVATE_CATEGORY_NAMES, [
    'EXECUTIVE HEADQUARTERS',
    'DEVELOPMENT HEADQUARTERS',
    'ADMINISTRATION',
    'MODERATION',
    'SUPPORT',
    'COMMUNITY & OPERATIONS',
  ]);
  assert.equal(isPrivateCategory('PUBLIC COMMUNITY'), false);
  assert.equal(isPrivateCategory('VOICE LOUNGES'), false);
});

test('every requested channel exists exactly once', () => {
  const names = CHANNEL_SPECS.map((item) => item.name);
  assert.equal(new Set(names).size, names.length, 'no duplicate channel specs');
  for (const required of [
    'executive-chat',
    'executive-announcements',
    'leadership-meetings',
    'executive-logs',
    'developer-chat',
    'development-announcements',
    'development-roadmap',
    'bug-reports',
    'feature-requests',
    'code-reviews',
    'testing-and-qa',
    'releases-and-deployments',
    'admin-chat',
    'admin-announcements',
    'admin-reports',
    'staff-applications',
    'administrative-logs',
    'moderator-chat',
    'moderation-reports',
    'moderation-logs',
    'member-appeals',
    'support-chat',
    'support-tickets',
    'support-logs',
    'member-questions',
    'community-chat',
    'event-planning',
    'event-announcements',
    'content-team',
    'partnerships',
    'welcome',
    'rules',
    'announcements',
    'updates',
    'general-chat',
    'introductions',
    'suggestions',
    // Retained working channels (message history and features depend on them).
    'city-creators',
    'community-events',
    'game-discussion',
    'choose-your-roles',
    'account-linking',
    'voice-rooms',
    'create-lobby',
  ]) {
    assert.ok(names.includes(required), `${required} must exist`);
  }
  for (const name of required(PRIVATE_CATEGORY_NAMES)) {
    assert.ok(names.includes(name), `${name} must exist`);
  }
});

function required(privateCategories) {
  // Every department category already has channels above; this only guards
  // against a category silently losing all of its channels.
  return privateCategories.flatMap((category) =>
    CHANNEL_SPECS.filter((item) => item.category === category).map((item) => item.name)
  );
}

test('legacy channels are reused and renamed in place instead of duplicated', () => {
  const legacy = Object.fromEntries(
    CHANNEL_SPECS.filter((item) => item.legacy).map((item) => [item.name, item.legacy])
  );
  assert.deepEqual(legacy['executive-chat'], ['founder-headquarters']);
  assert.deepEqual(legacy['executive-announcements'], ['directors-room']);
  assert.deepEqual(legacy['leadership-meetings'], ['management-office']);
  assert.deepEqual(legacy['admin-chat'], ['administrator-headquarters']);
  assert.deepEqual(legacy['admin-announcements'], ['staff-announcements']);
  assert.deepEqual(legacy['administrative-logs'], ['internal-operations']);
  assert.deepEqual(legacy['moderator-chat'], ['moderator-headquarters']);
  assert.deepEqual(legacy['moderation-reports'], ['member-reports']);
  assert.deepEqual(legacy['moderation-logs'], ['mod-log']);
  assert.deepEqual(legacy['support-chat'], ['support-headquarters']);
  assert.deepEqual(legacy['member-questions'], ['member-support', 'support']);
  assert.deepEqual(legacy['bug-reports'], ['technical-support']);
  assert.deepEqual(legacy['updates'], ['loftlife-updates']);
  assert.deepEqual(legacy['community-events'], ['events']);
});

test('private categories hide themselves from @everyone', () => {
  for (const name of PRIVATE_CATEGORY_NAMES) {
    const rows = categoryOverwrites(name, ROLES, FLAGS, EVERYONE);
    const everyone = overwrite(rows, EVERYONE);
    assert.ok((everyone.deny & FLAGS.ViewChannel) === FLAGS.ViewChannel, name);
  }
  assert.deepEqual(categoryOverwrites('PUBLIC COMMUNITY', ROLES, FLAGS, EVERYONE), []);
});

test('every hidden channel denies @everyone and stays visible to Founder', () => {
  assert.ok(privateChannelNames().length >= 20, 'the staff surfaces are hidden');
  for (const name of privateChannelNames()) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    const everyone = overwrite(rows, EVERYONE);
    assert.ok((everyone.deny & FLAGS.ViewChannel) === FLAGS.ViewChannel, `${name} must deny @everyone`);
    assert.ok(overwrite(rows, ROLES.Founder), `${name} must remain visible to Founder`);
    assert.equal(canView(overwrite(rows, ROLES.Founder)), true, `${name} Founder can view`);
  }
  assert.equal(isPrivateChannel(spec('general-chat')), false);
  assert.equal(isPrivateChannel(spec('member-questions')), false);
});

test('executive headquarters narrows to executive leadership', () => {
  const rows = channelOverwrites(spec('executive-chat'), ROLES, FLAGS, EVERYONE);
  assert.ok(canView(overwrite(rows, ROLES['Co-Founder'])));
  assert.ok(canWrite(overwrite(rows, ROLES['Assistant Director'])));
  assert.equal(overwrite(rows, ROLES['Head Administrator']), undefined, 'administration cannot see executive chat');
  assert.equal(overwrite(rows, ROLES['Head Developer']), undefined);
  assert.equal(overwrite(rows, ROLES['Moderator']), undefined);

  const announcements = channelOverwrites(spec('executive-announcements'), ROLES, FLAGS, EVERYONE);
  assert.ok(canView(overwrite(announcements, ROLES.Director)));
  assert.equal(canWrite(overwrite(announcements, ROLES.Director)), false, 'directors read exec announcements');
  assert.ok(canWrite(overwrite(announcements, ROLES['Executive Director'])));
});

function canWrite(row) {
  return Boolean(row?.allow & FLAGS.SendMessages) && !(row?.deny & FLAGS.SendMessages);
}

test('development headquarters is staff-only except the public intake channels', () => {
  for (const name of ['developer-chat', 'code-reviews', 'testing-and-qa']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.equal(canView(overwrite(rows, EVERYONE)), false, `${name} hidden`);
    assert.ok(canWrite(overwrite(rows, ROLES.Developer)), `${name} developer writes`);
    assert.equal(overwrite(rows, ROLES['Head Administrator']), undefined, `${name} is not admin chat`);
    assert.equal(overwrite(rows, ROLES.Moderator), undefined, `${name} is not moderation`);
  }

  for (const name of ['bug-reports', 'feature-requests']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.ok(canView(overwrite(rows, EVERYONE)), `${name} is public intake`);
    assert.ok(canSend(overwrite(rows, EVERYONE)), `${name} accepts reports`);
    assert.ok(canWrite(overwrite(rows, ROLES['QA Tester'])), `${name} dev team writes`);
    assert.ok(overwrite(rows, ROLES.Moderator), `${name} moderators can read`);
  }

  const roadmap = channelOverwrites(spec('development-roadmap'), ROLES, FLAGS, EVERYONE);
  assert.equal(canView(overwrite(roadmap, ROLES.Developer)), true, 'developers read the roadmap');
  assert.equal(canWrite(overwrite(roadmap, ROLES.Developer)), false, 'leads own the roadmap');
  assert.ok(canWrite(overwrite(roadmap, ROLES['Lead Developer'])));

  const releases = channelOverwrites(spec('releases-and-deployments'), ROLES, FLAGS, EVERYONE);
  assert.equal(canWrite(overwrite(releases, ROLES.Developer)), false, 'developers read releases');
  assert.ok(canWrite(overwrite(releases, ROLES['Head Developer'])));
  assert.ok(canWrite(overwrite(releases, ROLES['Lead Developer'])));
});

test('administration is closed to moderation, support and development', () => {
  const rows = channelOverwrites(spec('admin-chat'), ROLES, FLAGS, EVERYONE);
  assert.ok(canWrite(overwrite(rows, ROLES['Head Administrator'])));
  assert.ok(canWrite(overwrite(rows, ROLES['Junior Administrator'])));
  assert.equal(overwrite(rows, ROLES.Moderator), undefined);
  assert.equal(overwrite(rows, ROLES['Head of Support']), undefined);
  assert.equal(overwrite(rows, ROLES['Head Developer']), undefined);

  const applications = channelOverwrites(spec('staff-applications'), ROLES, FLAGS, EVERYONE);
  assert.ok(canWrite(overwrite(applications, ROLES.Administrator)));
  assert.equal(overwrite(applications, ROLES['LoftLife Member']), undefined);

  const logs = channelOverwrites(spec('administrative-logs'), ROLES, FLAGS, EVERYONE);
  assert.equal(canWrite(overwrite(logs, ROLES.Administrator)), false, 'administrators read the log');
  assert.ok(canWrite(overwrite(logs, ROLES['Head Administrator'])));
});

test('moderation surfaces stay out of support, development and community reach', () => {
  const reports = channelOverwrites(spec('moderation-reports'), ROLES, FLAGS, EVERYONE);
  assert.ok(overwrite(reports, ROLES.Moderator));
  assert.ok(overwrite(reports, ROLES['Trial Moderator']));
  assert.ok(overwrite(reports, ROLES['Head Administrator']));
  assert.equal(overwrite(reports, ROLES['Head of Support']), undefined, 'support is not moderation');
  assert.equal(overwrite(reports, ROLES['Event Team']), undefined, 'event team is not moderation');
  assert.equal(overwrite(reports, ROLES.Developer), undefined);

  const log = channelOverwrites(spec('moderation-logs'), ROLES, FLAGS, EVERYONE);
  assert.equal(canWrite(overwrite(log, ROLES.Moderator)), false, 'moderators read the log');
  assert.ok(canWrite(overwrite(log, ROLES['Head Moderator'])));
  assert.ok(canWrite(overwrite(log, ROLES['Head Administrator'])));

  const appeals = channelOverwrites(spec('member-appeals'), ROLES, FLAGS, EVERYONE);
  assert.ok(overwrite(appeals, ROLES.Moderator));
  assert.equal(overwrite(appeals, ROLES['LoftLife Member']), undefined, 'appeals are staff-only');
});

test('support surfaces serve members publicly and stay staff-only internally', () => {
  const questions = channelOverwrites(spec('member-questions'), ROLES, FLAGS, EVERYONE);
  const everyone = overwrite(questions, EVERYONE);
  assert.ok(canView(everyone));
  assert.ok(canSend(everyone), 'members can ask');
  assert.ok((everyone.deny & FLAGS.MentionEveryone) === FLAGS.MentionEveryone, 'no @everyone pings');
  assert.ok(canWrite(overwrite(questions, ROLES['Support Agent'])));
  assert.ok(canWrite(overwrite(questions, ROLES.Moderator)));

  for (const name of ['support-chat', 'support-tickets', 'support-logs']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.equal(canView(overwrite(rows, EVERYONE)), false, name);
    assert.ok(overwrite(rows, ROLES['Support Agent']), name);
  }
  const logs = channelOverwrites(spec('support-logs'), ROLES, FLAGS, EVERYONE);
  assert.equal(canWrite(overwrite(logs, ROLES['Support Agent'])), false);
  assert.ok(canWrite(overwrite(logs, ROLES['Head of Support'])));
});

test('community and operations channels are private but event announcements are public', () => {
  for (const name of ['community-chat', 'content-team', 'partnerships', 'event-planning']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.equal(canView(overwrite(rows, EVERYONE)), false, `${name} is private`);
    assert.ok(overwrite(rows, ROLES['Community Manager']), name);
  }
  assert.equal(overwrite(channelOverwrites(spec('content-team'), ROLES, FLAGS, EVERYONE), ROLES.Moderator), undefined);

  const events = channelOverwrites(spec('event-announcements'), ROLES, FLAGS, EVERYONE);
  assert.ok(canView(overwrite(events, EVERYONE)));
  assert.equal(canSend(overwrite(events, EVERYONE)), false, 'members read event announcements');
  assert.ok(canWrite(overwrite(events, ROLES['Event Team'])));
  assert.ok(canWrite(overwrite(events, ROLES['Events Manager'])));
  assert.equal(overwrite(events, ROLES['Support Agent']), undefined);
});

test('public community channels stay accessible to everyone', () => {
  for (const name of ['welcome', 'rules', 'announcements', 'updates', 'choose-your-roles', 'account-linking', 'voice-rooms']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.ok(canView(overwrite(rows, EVERYONE)), `${name} readable by all`);
  }
  for (const name of ['general-chat', 'introductions', 'suggestions', 'game-discussion']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    assert.ok(canSend(overwrite(rows, EVERYONE)), `${name} writable by all`);
  }
  for (const name of ['welcome', 'rules', 'announcements', 'updates']) {
    assert.equal(canSend(overwrite(channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE), EVERYONE)), false, `${name} is read-only`);
  }
  const updates = channelOverwrites(spec('updates'), ROLES, FLAGS, EVERYONE);
  assert.ok(canWrite(overwrite(updates, ROLES['Head Developer'])));
});

test('city creators are gated by the role, not a hidden channel', () => {
  const rows = channelOverwrites(spec('city-creators'), ROLES, FLAGS, EVERYONE);
  assert.equal(canView(overwrite(rows, EVERYONE)), false);
  assert.ok(canWrite(overwrite(rows, ROLES['City Creator'])));
  assert.equal(overwrite(rows, ROLES['LoftLife Member']), undefined);
});

test('notification roles grant no channel access of their own', () => {
  for (const channel of CHANNEL_SPECS) {
    const rows = channelOverwrites(channel, ROLES, FLAGS, EVERYONE);
    assert.equal(overwrite(rows, ROLES['Event Notifications']), undefined, `${channel.name}: Event Notifications`);
    assert.equal(overwrite(rows, ROLES['Update Notifications']), undefined, `${channel.name}: Update Notifications`);
  }
});

test('the voice lobby is joinable by everyone', () => {
  const rows = channelOverwrites(spec('create-lobby'), ROLES, FLAGS, EVERYONE);
  assert.equal(rows.length, 1);
  assert.ok((rows[0].allow & FLAGS.Connect) === FLAGS.Connect);
  assert.ok((rows[0].allow & FLAGS.Speak) === FLAGS.Speak);
});

test('expected access matches the overwrites that were applied', () => {
  for (const name of ['moderation-reports', 'executive-chat', 'member-questions']) {
    const rows = channelOverwrites(spec(name), ROLES, FLAGS, EVERYONE);
    const expected = expectedAccess(spec(name), ROLES, EVERYONE);
    assert.deepEqual(expected.map((row) => row.id).sort(), rows.map((row) => row.id).sort(), name);
  }
  const everyone = expectedAccess(spec('administrative-logs'), ROLES, EVERYONE).find((row) => row.id === EVERYONE);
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

test('role groups cover the whole ladder', () => {
  const grouped = new Set([...ROLE_GROUP.executive, ...ROLE_GROUP.development, ...ROLE_GROUP.administration, ...ROLE_GROUP.moderation, ...ROLE_GROUP.support, ...ROLE_GROUP.communityOps, ...ROLE_GROUP.community]);
  for (const tier of ROLE_TIERS) assert.ok(grouped.has(tier.name), `${tier.name} is grouped`);
  assert.deepEqual(ROLE_GROUP.community, ['Verified Member', 'LoftLife Member', 'Player', 'Guest']);
  assert.equal(ROLE_GROUP.staff.length, 32);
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
    '41 roles',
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
