import assert from 'node:assert/strict';
import test from 'node:test';
import { ChannelType, PermissionsBitField } from 'discord.js';
import { PRIVATE_CATEGORY_NAMES, CHANNEL_SPECS } from '../lib/layout.mjs';
import { ROLE_TIERS, SUPPLEMENTAL_ROLE_SPECS } from '../lib/roles.mjs';
import { setupCommunityServer, verifyChannelAccess } from '../lib/setup.mjs';

/** Minimal discord.js-shaped guild for the layout provisioner. */
class Coll extends Map {
  find(predicate) {
    for (const value of this.values()) if (predicate(value)) return value;
    return undefined;
  }
  filter(predicate) {
    return new Coll([...this.entries()].filter(([, value]) => predicate(value)));
  }
  first() {
    return this.values().next().value;
  }
  some(predicate) {
    return [...this.values()].some(predicate);
  }
  map(mapper) {
    return [...this.values()].map(mapper);
  }
}

class FakeOverwrites {
  constructor(channel) {
    this.channel = channel;
    this.cache = new Coll();
  }
  async set(rows) {
    this.cache = new Coll();
    for (const row of rows) {
      this.cache.set(row.id, {
        id: row.id,
        allow: new PermissionsBitField(row.allow),
        deny: new PermissionsBitField(row.deny),
      });
    }
  }
}

class FakeChannel {
  constructor(guild, { id, name, type, parentId = null, topic = null }) {
    this.guild = guild;
    this.id = id;
    this.name = name;
    this.type = type;
    this.parentId = parentId;
    this.topic = topic;
    this.rateLimitPerUser = 0;
    this.lastMessageId = null;
    this._messages = [];
    this.permissionOverwrites = new FakeOverwrites(this);
    this.sent = 0;
    this.client = { user: { id: guild.botId } };
  }
  isTextBased() {
    return this.type === ChannelType.GuildText;
  }
  get messages() {
    return {
      fetch: async () => new Coll(this._messages.map((message, index) => [String(index), message])),
    };
  }
  async send(payload) {
    this.sent += 1;
    this._messages.push({
      author: { id: this.guild.botId },
      embeds: payload.embeds ?? [],
      edit: async () => this._messages.at(-1),
    });
    return this._messages.at(-1);
  }
  async edit(_payload) {
    return this;
  }
  async setName(name) {
    this.guild.channels.cache.delete(this.id);
    this.name = name;
    this.guild.channels.cache.set(this.id, this);
    return this;
  }
  async setParent(parentId) {
    this.parentId = parentId;
    return this;
  }
  async setTopic(topic) {
    this.topic = topic;
    return this;
  }
  async setRateLimitPerUser(seconds) {
    this.rateLimitPerUser = seconds;
    return this;
  }
  async delete() {
    this.guild.channels.cache.delete(this.id);
  }
}

function fakeGuild({ channels = [], roles = [] } = {}) {
  const guild = {
    id: 'guild',
    name: 'LoftLife',
    ownerId: 'owner',
    botId: 'bot',
    _next: 1000,
    createdChannels: [],
    createdRoles: [],
    roleEdits: [],
  };
  guild.roles = new Coll();
  guild.roles.cache = guild.roles;
  guild.roles.everyone = { id: 'everyone' };
  for (const role of roles) {
    guild.roles.set(role.id, { ...role, edit: async (patch) => guild.roleEdits.push({ name: role.name, patch }) });
  }
  guild.roles.create = async (options) => {
    const role = {
      id: String((guild._next += 1)),
      name: options.name,
      permissions: { bitfield: options.permissions ?? 0n },
      color: options.color ?? 0,
      edit: async (patch) => guild.roleEdits.push({ name: options.name, patch }),
    };
    guild.createdRoles.push(role.name);
    guild.roles.set(role.id, role);
    return role;
  };
  guild.roles.fetch = async () => guild.roles;

  guild.channels = new Coll();
  guild.channels.cache = new Coll();
  guild.channels.everyone = guild.roles.everyone;
  for (const spec of channels) {
    const channel = new FakeChannel(guild, spec);
    guild.channels.cache.set(channel.id, channel);
  }
  guild.channels.create = async (options) => {
    const channel = new FakeChannel(guild, {
      id: String((guild._next += 1)),
      name: options.name,
      type: options.type,
      parentId: options.parent?.id ?? options.parent ?? null,
      topic: options.topic ?? null,
    });
    if (options.permissionOverwrites) await channel.permissionOverwrites.set(options.permissionOverwrites);
    guild.createdChannels.push(channel.name);
    guild.channels.cache.set(channel.id, channel);
    return channel;
  };
  guild.channels.fetch = async () => guild.channels.cache;
  guild.channels.setPositions = async () => {};
  guild.members = { fetch: async () => new Coll() };
  return guild;
}

const config = { names: { createChannel: '➕ Create a Room' } };

function snapshot(guild) {
  return [...guild.channels.cache.values()]
    .map((channel) => `${channel.type}:${channel.name}:${channel.parentId}`)
    .sort();
}

test('a fresh server receives every role and channel exactly once', async () => {
  const guild = fakeGuild();
  const state = {};
  const summary = await setupCommunityServer(guild, { config, state });

  for (const tier of ROLE_TIERS) assert.ok(guild.roles.find((role) => role.name === tier.name), `${tier.name} role`);
  for (const spec of SUPPLEMENTAL_ROLE_SPECS) {
    assert.ok(guild.roles.find((role) => role.name === spec.name), `${spec.name} role`);
  }
  assert.equal(guild.createdRoles.length, 44, '41 ladder roles plus 3 working roles');

  const names = [...guild.channels.cache.values()].map((channel) => channel.name);
  for (const spec of CHANNEL_SPECS) {
    const expected = spec.name === 'create-lobby' ? config.names.createChannel : spec.name;
    assert.ok(names.includes(expected), `#${expected} exists`);
  }
  assert.equal(summary.privacyIssues.length, 0, summary.privacyIssues.join('; '));
  assert.equal(summary.privacyChecked, CHANNEL_SPECS.length);
  assert.ok(state.logChannelId, 'the administrative log is recorded for the gateway');
  assert.ok(state.modLogChannelId, 'the moderation log is recorded for the gateway');
  assert.ok(state.categoryId, 'the voice category is recorded for Join-to-Create');
  assert.ok(summary.lobby?.id);
  assert.ok(summary.embeds.posted >= 10, 'branded guides are posted');
});

test('running /setup twice creates nothing new and keeps channel IDs', async () => {
  const guild = fakeGuild();
  const state = {};
  await setupCommunityServer(guild, { config, state });
  const channelsAfterFirst = snapshot(guild);
  const idsAfterFirst = [...guild.channels.cache.values()].map((channel) => `${channel.name}:${channel.id}`).sort();
  const rolesAfterFirst = guild.createdRoles.length;
  const categoriesAfterFirst = [...guild.channels.cache.values()].filter(
    (channel) => channel.type === ChannelType.GuildCategory
  ).length;

  const second = await setupCommunityServer(guild, { config, state });

  assert.deepEqual(second.created, [], 'no duplicate roles or channels');
  assert.deepEqual(second.renamed, []);
  assert.deepEqual(second.duplicatesRemoved, []);
  assert.equal(guild.createdRoles.length, rolesAfterFirst, 'no duplicate roles');
  assert.deepEqual(snapshot(guild), channelsAfterFirst, 'channel layout is unchanged');
  assert.deepEqual(
    [...guild.channels.cache.values()].map((channel) => `${channel.name}:${channel.id}`).sort(),
    idsAfterFirst,
    'channel IDs are preserved'
  );
  assert.equal(
    [...guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildCategory).length,
    categoriesAfterFirst,
    'no duplicate categories'
  );
  assert.equal(second.embeds.posted, 0, 'embeds are edited, not reposted');
  assert.ok(second.embeds.updated >= 10);
  assert.deepEqual(second.privacyIssues, []);
});

test('legacy channels are reused, renamed and moved into the new categories', async () => {
  const guild = fakeGuild({
    channels: [
      { id: 'c1', name: 'LEADERSHIP', type: ChannelType.GuildCategory },
      { id: 'c2', name: 'START HERE', type: ChannelType.GuildCategory },
      { id: 'c3', name: 'SUPPORT', type: ChannelType.GuildCategory },
      { id: '1', name: 'founder-headquarters', type: ChannelType.GuildText, parentId: 'c1' },
      { id: '2', name: 'member-support', type: ChannelType.GuildText, parentId: 'c3' },
      { id: '3', name: 'rules', type: ChannelType.GuildText, parentId: 'c2' },
      { id: '4', name: 'mod-log', type: ChannelType.GuildText, parentId: 'c3' },
    ],
  });

  await setupCommunityServer(guild, { config, state: {} });

  const byId = (id) => guild.channels.cache.get(id);
  assert.equal(byId('1').name, 'executive-chat', 'leadership room renamed in place');
  assert.equal(byId('2').name, 'member-questions', 'support channel renamed in place');
  assert.equal(byId('3').name, 'rules', 'public rules kept');
  assert.equal(byId('4').name, 'moderation-logs', 'mod-log renamed in place');

  const executive = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === 'EXECUTIVE HEADQUARTERS'
  );
  const support = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === 'SUPPORT'
  );
  assert.equal(byId('1').parentId, executive.id, 'executive channel moved');
  assert.equal(byId('2').parentId, support.id, 'support channel moved');
  assert.ok(
    ![...guild.channels.cache.values()].some(
      (channel) =>
        channel.type === ChannelType.GuildCategory &&
        ['START HERE', 'COMMUNITY', 'EVENTS', 'LEADERSHIP'].includes(channel.name)
    ),
    'legacy category names are gone'
  );

  const moderationLog = byId('4');
  assert.equal(
    verifyChannelAccess(moderationLog, CHANNEL_SPECS.find((spec) => spec.name === 'moderation-logs'), {
      'Head Moderator': guild.roles.find((role) => role.name === 'Head Moderator')?.id,
    }, 'everyone').length,
    0,
    'history-bearing channels receive the new access rules'
  );
});

test('private department categories deny @everyone', async () => {
  const guild = fakeGuild();
  await setupCommunityServer(guild, { config, state: {} });
  for (const name of PRIVATE_CATEGORY_NAMES) {
    const category = guild.channels.cache.find(
      (channel) => channel.type === ChannelType.GuildCategory && channel.name === name
    );
    const overwrite = category.permissionOverwrites.cache.get('everyone');
    assert.ok(overwrite.deny.has(PermissionsBitField.Flags.ViewChannel), name);
  }
  const publicCategory = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === 'PUBLIC COMMUNITY'
  );
  assert.equal(publicCategory.permissionOverwrites.cache.get('everyone'), undefined);
});
