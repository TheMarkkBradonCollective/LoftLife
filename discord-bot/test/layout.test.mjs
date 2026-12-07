import assert from 'node:assert/strict';
import test from 'node:test';
import { ChannelType, PermissionsBitField } from 'discord.js';
import {
  CATEGORY_ORDER,
  CHANNEL_NAMES,
  CHANNEL_SPECS,
  LEGACY_CATEGORY_NAMES,
  PRIVATE_CATEGORY_NAMES,
  accessLevelFor,
  categoryOverwrites,
  channelsForRole,
  channelOverwrites,
  expectedAccess,
  findDuplicateChannels,
  isPrivateCategory,
  privateChannelNames,
  specByName,
} from '../lib/layout.mjs';
import { ROLE_GROUP, ROLE_TIERS } from '../lib/roles.mjs';
import { EMBED_MARKER, setupEmbeds } from '../lib/embeds.mjs';

const FLAGS = PermissionsBitField.Flags;
const EVERYONE = 'everyone';
const ROLE_IDS = Object.freeze(Object.fromEntries(ROLE_TIERS.map((tier) => [tier.name, `id:${tier.key}`])));

const rowsFor = (name) => channelOverwrites(specByName(name), ROLE_IDS, FLAGS, EVERYONE);
const rowFor = (rows, id) => rows.find((row) => row.id === id);
const can = (row, flag) => Boolean(row && BigInt(row.allow) & BigInt(flag) && !(BigInt(row.deny) & BigInt(flag)));

test('the seven requested categories exist in order, plus the preserved voice lounges', () => {
  assert.deepEqual(CATEGORY_ORDER, [
    'INFORMATION',
    'COMMUNITY',
    'LOFTLIFE GAME',
    'CITY CREATORS',
    'SUPPORT',
    'STAFF',
    'DEVELOPMENT',
    'VOICE LOUNGES',
  ]);
  assert.deepEqual(PRIVATE_CATEGORY_NAMES, ['CITY CREATORS', 'SUPPORT', 'STAFF', 'DEVELOPMENT']);
});

test('every requested channel exists exactly once', () => {
  const expected = {
    INFORMATION: ['welcome', 'announcements', 'rules', 'updates', 'game-information'],
    COMMUNITY: ['general', 'introductions', 'media', 'suggestions', 'questions'],
    'LOFTLIFE GAME': ['game-news', 'building-updates', 'character-updates', 'events', 'player-help'],
    'CITY CREATORS': ['creator-announcements', 'creator-discussion', 'asset-updates', 'creator-support'],
    SUPPORT: ['support-tickets', 'bug-reports', 'account-help', 'technical-support'],
    STAFF: ['staff-announcements', 'staff-chat', 'moderation', 'reports', 'staff-resources', 'audit-log'],
    DEVELOPMENT: ['development-updates', 'testing', 'release-notes', 'known-issues'],
    'VOICE LOUNGES': ['voice-rooms', 'create-lobby'],
  };
  for (const [category, names] of Object.entries(expected)) {
    const actual = CHANNEL_SPECS.filter((spec) => spec.category === category).map((spec) => spec.name);
    assert.deepEqual(actual, names, category);
  }
  const names = CHANNEL_SPECS.map((spec) => spec.name);
  assert.equal(new Set(names).size, names.length, 'no duplicate channel names');
  assert.deepEqual(new Set(Object.values(CHANNEL_NAMES)).size, Object.values(CHANNEL_NAMES).length);
});

test('legacy channel names are unique so a rename can never claim two channels', () => {
  const seen = new Map();
  for (const spec of CHANNEL_SPECS) {
    for (const legacy of new Set([spec.name, ...(spec.legacy ?? [])])) {
      const lower = legacy.toLowerCase();
      assert.ok(!seen.has(lower), `${legacy} claimed by ${seen.get(lower)} and ${spec.name}`);
      seen.set(lower, spec.name);
    }
  }
});

test('private categories deny @everyone at category level', () => {
  for (const name of PRIVATE_CATEGORY_NAMES) {
    assert.equal(isPrivateCategory(name), true);
    const rows = categoryOverwrites(name, ROLE_IDS, FLAGS, EVERYONE);
    assert.equal(rows.length, 1);
    assert.ok(BigInt(rows[0].deny) & BigInt(FLAGS.ViewChannel), name);
  }
  assert.deepEqual(categoryOverwrites('INFORMATION', ROLE_IDS, FLAGS, EVERYONE), []);
});

test('staff channels are invisible to members and visible to every staff tier', () => {
  for (const name of ['staff-announcements', 'staff-chat', 'staff-resources']) {
    const rows = rowsFor(name);
    assert.ok(!can(rowFor(rows, EVERYONE), FLAGS.ViewChannel), `${name} hides @everyone`);
    for (const staff of ROLE_GROUP.staff) {
      assert.ok(
        can(rowFor(rows, ROLE_IDS[staff]), FLAGS.ViewChannel),
        `${staff} can view ${name}`
      );
    }
    assert.equal(rowFor(rows, ROLE_IDS['LoftLife | Member']), undefined, `${name} has no member row`);
  }
  // Casework channels are narrower than the whole staff list.
  for (const name of ['moderation', 'reports', 'audit-log']) {
    const rows = rowsFor(name);
    assert.ok(!can(rowFor(rows, EVERYONE), FLAGS.ViewChannel), `${name} hides @everyone`);
    assert.ok(can(rowFor(rows, ROLE_IDS['LoftLife | Moderator']), FLAGS.ViewChannel), `${name} moderation`);
    assert.ok(can(rowFor(rows, ROLE_IDS['LoftLife | Director']), FLAGS.ViewChannel), `${name} leadership`);
    assert.equal(rowFor(rows, ROLE_IDS['LoftLife | Member']), undefined, `${name} has no member row`);
  }
  assert.ok(!can(rowFor(rowsFor('audit-log'), ROLE_IDS['LoftLife | Support']), FLAGS.ViewChannel));
});

test('support channels are staff-only except the public intake', () => {
  const tickets = rowsFor('support-tickets');
  assert.ok(!can(rowFor(tickets, EVERYONE), FLAGS.ViewChannel));
  assert.ok(can(rowFor(tickets, ROLE_IDS['LoftLife | Support']), FLAGS.SendMessages));
  assert.ok(can(rowFor(tickets, ROLE_IDS['LoftLife | Administrator']), FLAGS.ViewChannel));

  for (const name of ['bug-reports', 'technical-support']) {
    const rows = rowsFor(name);
    assert.ok(can(rowFor(rows, EVERYONE), FLAGS.SendMessages), `${name} is public intake`);
  }
  const accountHelp = rowsFor('account-help');
  assert.ok(can(rowFor(accountHelp, EVERYONE), FLAGS.ViewChannel));
  assert.ok(!can(rowFor(accountHelp, EVERYONE), FLAGS.SendMessages), 'account help is guidance, not a public thread');
});

test('city creator channels are private to creators and leadership', () => {
  for (const name of ['creator-announcements', 'creator-discussion', 'asset-updates', 'creator-support']) {
    const rows = rowsFor(name);
    assert.ok(!can(rowFor(rows, EVERYONE), FLAGS.ViewChannel), `${name} is private`);
    assert.ok(can(rowFor(rows, ROLE_IDS['LoftLife | City Creator']), FLAGS.ViewChannel), `${name} creator view`);
    assert.equal(rowFor(rows, ROLE_IDS['LoftLife | Member']), undefined, `${name} no member access`);
    assert.ok(can(rowFor(rows, ROLE_IDS['LoftLife | Director']), FLAGS.ViewChannel), `${name} leadership view`);
  }
  assert.ok(can(rowFor(rowsFor('creator-discussion'), ROLE_IDS['LoftLife | City Creator']), FLAGS.SendMessages));
  assert.ok(can(rowFor(rowsFor('creator-announcements'), ROLE_IDS['LoftLife | Director']), FLAGS.SendMessages));
  assert.ok(channelsForRole('LoftLife | City Creator').length >= 4);
});

test('public channels are readable and the right ones are writable', () => {
  for (const name of ['welcome', 'announcements', 'rules', 'updates', 'game-information', 'game-news', 'release-notes']) {
    const rows = rowsFor(name);
    assert.ok(can(rowFor(rows, EVERYONE), FLAGS.ViewChannel), `${name} readable`);
    assert.ok(!can(rowFor(rows, EVERYONE), FLAGS.SendMessages), `${name} read-only`);
  }
  for (const name of ['general', 'introductions', 'media', 'suggestions', 'questions', 'player-help', 'testing']) {
    const rows = rowsFor(name);
    assert.ok(can(rowFor(rows, EVERYONE), FLAGS.SendMessages), `${name} writable`);
  }
});

test('moderators manage community channels without granting Administrator', () => {
  const rows = rowsFor('general');
  const moderator = rowFor(rows, ROLE_IDS['LoftLife | Moderator']);
  assert.ok(can(moderator, FLAGS.ManageMessages));
  assert.ok(!can(moderator, FLAGS.Administrator));
  assert.equal(rowFor(rows, ROLE_IDS['LoftLife | Member']), undefined, 'members rely on @everyone, not an overwrite');
});

test('Founder reaches every private surface automatically', () => {
  for (const name of privateChannelNames()) {
    const rows = rowsFor(name);
    assert.ok(
      can(rowFor(rows, ROLE_IDS['LoftLife | Founder']), FLAGS.ViewChannel),
      `${name} founder view`
    );
  }
});

test('the voice lobby lets everyone connect and does not allow text chat', () => {
  const rows = rowsFor('create-lobby');
  assert.equal(rows.length, 1);
  assert.ok(can(rows[0], FLAGS.Connect));
  assert.ok(can(rows[0], FLAGS.Speak));
  assert.ok(!can(rows[0], FLAGS.SendMessages));
  assert.equal(specByName('create-lobby').type, 'voice');
});

test('expected access matches the overwrite plan exactly', () => {
  for (const spec of CHANNEL_SPECS) {
    const rows = channelOverwrites(spec, ROLE_IDS, FLAGS, EVERYONE);
    const expected = expectedAccess(spec, ROLE_IDS, EVERYONE);
    assert.equal(rows.length, expected.length, spec.name);
    for (const row of expected) {
      const overwrite = rows.find((entry) => entry.id === row.id);
      assert.ok(overwrite, `${spec.name} ${row.id} overwrite`);
      const view = can(overwrite, FLAGS.ViewChannel);
      assert.equal(view, row.view, `${spec.name} ${row.id} view`);
      if (spec.type !== 'voice') {
        assert.equal(can(overwrite, FLAGS.SendMessages), row.send, `${spec.name} ${row.id} send`);
      }
    }
  }
});

test('duplicate detection finds same-name siblings only', () => {
  const groups = findDuplicateChannels([
    { name: 'general', parentId: 'a', type: ChannelType.GuildText },
    { name: 'general', parentId: 'a', type: ChannelType.GuildText },
    { name: 'general', parentId: 'b', type: ChannelType.GuildText },
    { name: 'rules', parentId: 'a', type: ChannelType.GuildText },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].length, 2);
});

test('role groups cover the hierarchy and no retired role', () => {
  const all = new Set(Object.values(ROLE_GROUP).flat());
  for (const tier of ROLE_TIERS) assert.ok(all.has(tier.name), `${tier.name} in a group`);
  const staff = ROLE_GROUP.staff;
  assert.equal(staff.length, 6);
  assert.ok(!staff.includes('LoftLife | Member'));
  assert.ok(!staff.includes('LoftLife | City Creator'));
});

test('every setup embed targets a real channel and carries a unique marker', () => {
  const names = new Set(CHANNEL_SPECS.map((spec) => spec.name));
  const entries = setupEmbeds();
  assert.ok(entries.length >= 4);
  const markers = new Set();
  for (const entry of entries) {
    assert.ok(names.has(entry.channel), `#${entry.channel} exists`);
    assert.ok(entry.embed.title, 'has a title');
    const marker = `${EMBED_MARKER} · ${entry.channel} · ${entry.key}`;
    assert.ok(!markers.has(marker));
    markers.add(marker);
  }
  const text = entries.map((entry) => entry.embed.description).join('\n');
  assert.ok(!/41 roles/i.test(text), 'the old 41-role copy is gone');
});

test('access levels are inspectable for the permission matrix', () => {
  assert.equal(accessLevelFor(specByName('general'), 'LoftLife | Moderator'), 'manage');
  assert.equal(accessLevelFor(specByName('general'), 'LoftLife | Member'), null);
  assert.equal(accessLevelFor(specByName('support-tickets'), 'LoftLife | Support'), 'write');
});

test('legacy category names are all retired names, not live ones', () => {
  for (const name of LEGACY_CATEGORY_NAMES) {
    assert.ok(!CATEGORY_ORDER.includes(name), `${name} is not a live category`);
  }
});
