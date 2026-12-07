import assert from 'node:assert/strict';
import test from 'node:test';
import { ChannelType, PermissionsBitField } from 'discord.js';
import { CHANNEL_SPECS, PRIVATE_CATEGORY_NAMES, specByName } from '../lib/layout.mjs';
import { ROLE_TIERS } from '../lib/roles.mjs';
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
  constructor() {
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
    this.permissionOverwrites = new FakeOverwrites();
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
  };
  guild.roles = new Coll();
  guild.roles.cache = guild.roles;
  guild.roles.everyone = { id: 'everyone' };
  for (const role of roles) {
    guild.roles.set(role.id, {
      ...role,
      edit: async () => {},
      setName: async () => {},
      delete: async () => {},
    });
  }
  guild.roles.create = async (options) => {
    const role = {
      id: String((guild._next += 1)),
      name: options.name,
      permissions: { bitfield: options.permissions ?? 0n },
      color: options.color ?? 0,
      position: 0,
      edit: async () => {},
    };
    guild.createdRoles.push(role.name);
    guild.roles.set(role.id, role);
    return role;
  };
  guild.roles.fetch = async () => guild.roles;

  guild.channels = new Coll();
  guild.channels.cache = new Coll();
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

test('a fresh server receives exactly the eight roles and every channel', async () => {
  const guild = fakeGuild();
  const state = {};
  const summary = await setupCommunityServer(guild, { config, state });

  assert.equal(guild.createdRoles.length, 8, 'exactly the eight official roles');
  for (const tier of ROLE_TIERS) {
    assert.ok(guild.roles.find((role) => role.name === tier.name), `${tier.name} role`);
  }
  assert.equal(summary.rolesVerified, 8);

  const names = [...guild.channels.cache.values()].map((channel) => channel.name);
  for (const spec of CHANNEL_SPECS) {
    const expected = spec.name === 'create-lobby' ? config.names.createChannel : spec.name;
    assert.ok(names.includes(expected), `#${expected} exists`);
  }
  assert.deepEqual(summary.privacyIssues, []);
  assert.equal(summary.privacyChecked, CHANNEL_SPECS.length);
  assert.ok(state.logChannelId, 'the audit log is recorded for the gateway');
  assert.ok(state.modLogChannelId, 'the moderation log target is recorded');
  assert.ok(state.categoryId, 'the voice category is recorded for Join-to-Create');
  assert.ok(state.supportChannelId && state.reportsChannelId);
  assert.ok(summary.lobby?.id);
  assert.ok(summary.embeds.posted >= 4, 'the guides are posted');
});

test('running /setup twice creates nothing new and keeps channel IDs', async () => {
  const guild = fakeGuild();
  const state = {};
  await setupCommunityServer(guild, { config, state });
  const channelsAfterFirst = snapshot(guild);
  const idsAfterFirst = [...guild.channels.cache.values()]
    .map((channel) => `${channel.name}:${channel.id}`)
    .sort();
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
  assert.equal(second.embeds.posted, 0, 'guides are edited, not reposted');
  assert.ok(second.embeds.updated >= 4);
  assert.deepEqual(second.privacyIssues, []);
});

test('legacy channels and categories are reused and renamed in place', async () => {
  const guild = fakeGuild({
    channels: [
      { id: 'c1', name: 'EXECUTIVE HEADQUARTERS', type: ChannelType.GuildCategory },
      { id: 'c2', name: 'START HERE', type: ChannelType.GuildCategory },
      { id: 'c3', name: 'HELP & SUPPORT', type: ChannelType.GuildCategory },
      { id: '1', name: 'founder-headquarters', type: ChannelType.GuildText, parentId: 'c1' },
      { id: '2', name: 'member-support', type: ChannelType.GuildText, parentId: 'c3' },
      { id: '3', name: 'rules', type: ChannelType.GuildText, parentId: 'c2' },
      { id: '4', name: 'mod-log', type: ChannelType.GuildText, parentId: 'c3' },
    ],
  });

  await setupCommunityServer(guild, { config, state: {} });
  const byId = (id) => guild.channels.cache.get(id);

  assert.equal(byId('1').name, 'staff-chat', 'leadership room renamed in place');
  assert.equal(byId('2').name, 'player-help', 'member support renamed in place');
  assert.equal(byId('3').name, 'rules', 'public rules kept');
  assert.equal(byId('4').name, 'audit-log', 'mod-log renamed in place');

  const staff = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === 'STAFF'
  );
  const game = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === 'LOFTLIFE GAME'
  );
  assert.equal(byId('1').parentId, staff.id, 'staff channel moved');
  assert.equal(byId('2').parentId, game.id, 'player help moved into LOFTLIFE GAME');
  assert.ok(
    ![...guild.channels.cache.values()].some(
      (channel) =>
        channel.type === ChannelType.GuildCategory &&
        ['START HERE', 'EXECUTIVE HEADQUARTERS', 'HELP & SUPPORT'].includes(channel.name)
    ),
    'legacy category names are gone'
  );

  const auditLog = byId('4');
  const spec = specByName('audit-log');
  const issues = verifyChannelAccess(
    auditLog,
    spec,
    Object.fromEntries(ROLE_TIERS.map((tier) => [tier.name, guild.roles.find((role) => role.name === tier.name)?.id])),
    'everyone'
  );
  assert.deepEqual(issues, [], 'history-bearing channels receive the new access rules');
});

test('private categories deny @everyone, public categories stay open', async () => {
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
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === 'INFORMATION'
  );
  assert.equal(publicCategory.permissionOverwrites.cache.get('everyone'), undefined);
});
