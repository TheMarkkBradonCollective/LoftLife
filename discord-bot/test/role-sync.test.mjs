import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileRoles } from '../lib/role-sync.mjs';

/** Minimal discord.js-shaped guild: only what role reconciliation touches. */
class FakeCollection extends Map {
  find(predicate) {
    for (const value of this.values()) if (predicate(value)) return value;
    return undefined;
  }
  filter(predicate) {
    return new FakeCollection([...this.entries()].filter(([, value]) => predicate(value)));
  }
}

class FakeRole {
  constructor(guild, { id, name, position, permissions = 0n, members = [], managedByBot = true }) {
    this.guild = guild;
    this.id = id;
    this.name = name;
    this.position = position;
    this.permissions = { bitfield: permissions };
    this.mentionable = false;
    this.hoist = false;
    this.color = 0;
    this.managedByBot = managedByBot;
    this._members = new Set(members);
    this.edits = [];
  }

  get members() {
    return new FakeCollection([...this._members].map((m) => [m.id, m]));
  }

  async edit(patch) {
    this.edits.push(patch);
    if (patch.color !== undefined) this.color = patch.color;
    if (patch.hoist !== undefined) this.hoist = patch.hoist;
    return this;
  }

  async setName(name) {
    this.guild.roles.cache.delete(this.id);
    this.name = name;
    this.guild.roles.cache.set(this.id, this);
    return this;
  }

  async delete() {
    this.guild.roles.cache.delete(this.id);
  }
}

function fakeGuild(roleSpecs, members = []) {
  const guild = {
    id: 'guild',
    ownerId: 'owner',
    roles: new FakeCollection(),
    positions: [],
    created: [],
    _nextId: 100,
  };
  guild.roles.cache = new FakeCollection();
  for (const spec of roleSpecs) {
    const role = new FakeRole(guild, spec);
    guild.roles.cache.set(role.id, role);
  }
  guild.roles.create = async (options) => {
    const role = new FakeRole(guild, {
      id: String((guild._nextId += 1)),
      name: options.name,
      position: 0,
    });
    guild.created.push(role.name);
    guild.roles.cache.set(role.id, role);
    return role;
  };
  guild.roles.setPositions = async (payload) => {
    guild.positions = payload;
    for (const entry of payload) {
      const role = guild.roles.cache.get(entry.role);
      if (role) role.position = entry.position;
    }
  };
  guild.roles.fetch = async () => guild.roles.cache;
  guild.members = {
    fetch: async () => new FakeCollection(members.map((m) => [m.id, m])),
  };
  return guild;
}

const botMember = { roles: { highest: { position: 100 } } };

function fakeMember(id, tag) {
  return {
    id,
    user: { tag },
    roles: { add: async () => {}, remove: async () => {} },
  };
}

test('reconciliation creates the full ladder, renames aliases and never touches Founder', async () => {
  const guild = fakeGuild([
    { id: '1', name: '@everyone', position: 0 },
    { id: '2', name: 'Founder', position: 20 },
    { id: '3', name: 'Directors', position: 19 },
    { id: '4', name: 'Management', position: 18 },
    { id: '5', name: 'Administrators', position: 17 },
    { id: '6', name: 'Moderators', position: 16 },
    { id: '7', name: 'Support Team', position: 15 },
    { id: '8', name: 'LoftLife Member', position: 14 },
  ]);

  const report = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });

  assert.deepEqual(report.renamed.sort(), [
    'Administrators → Administrator',
    'Directors → Director',
    'LoftLife Member → Member',
    'Moderators → Moderator',
    'Support Team → Support',
  ]);
  // Role IDs survive the rename.
  assert.equal(guild.roles.cache.get('3').name, 'Director');
  assert.equal(guild.roles.cache.get('8').name, 'Member');
  assert.equal(report.created.includes('Founder'), false);

  const canonical = ['Founder', 'Director', 'Management', 'Administrator', 'Moderator', 'Support', 'Member'];
  const topSeven = guild.positions
    .slice(0, 7)
    .map((entry) => guild.roles.cache.get(entry.role).name);
  assert.deepEqual(topSeven, canonical);
  for (let index = 1; index < 7; index += 1) {
    assert.ok(guild.positions[index - 1].position > guild.positions[index].position);
  }
  assert.equal(report.orderedCorrectly, true);
});

test('redundant head roles are migrated and parked, not deleted', async () => {
  const member = fakeMember('500', 'member#5000');
  const guild = fakeGuild(
    [
      { id: '1', name: '@everyone', position: 0 },
      { id: '2', name: 'Founder', position: 20 },
      { id: '3', name: 'Management', position: 19 },
      { id: '4', name: 'Head Administrator', position: 18, members: [member] },
      { id: '5', name: 'Administrators', position: 17 },
    ],
    [member]
  );

  const report = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });

  assert.ok(report.parked.includes('Head Administrator'));
  assert.deepEqual(report.migrated, ['member#5000: Head Administrator → Administrator']);
  const parked = guild.roles.cache.get('4');
  assert.equal(parked.name, 'Legacy · Head Administrator');
  assert.ok(parked, 'the role still exists for audit');
  // Parked below every canonical tier.
  const position = guild.positions.find((entry) => entry.role === '4').position;
  const adminPosition = guild.positions.find(
    (entry) => guild.roles.cache.get(entry.role).name === 'Administrator'
  ).position;
  assert.ok(position < adminPosition);
});

test('a redundant role that still has permissions is left untouched', async () => {
  const guild = fakeGuild([
    { id: '1', name: '@everyone', position: 0 },
    { id: '2', name: 'Founder', position: 20 },
    { id: '3', name: 'Head Moderator', position: 19, permissions: 0x8n },
  ]);

  const report = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });
  assert.equal(guild.roles.cache.get('3').name, 'Head Moderator');
  assert.ok(report.kept.some((entry) => entry.startsWith('Head Moderator')));
});

test('a bot role that is too low fails before changing anything', async () => {
  const guild = fakeGuild([
    { id: '1', name: '@everyone', position: 0 },
    { id: '2', name: 'Founder', position: 9 },
  ]);
  await assert.rejects(
    () => reconcileRoles(guild, { roles: { highest: { position: 5 } } }, { memberRoleName: 'Member' }),
    /too low|below/
  );
  assert.equal(guild.positions.length, 0);
  assert.equal(guild.created.length, 0);
});
