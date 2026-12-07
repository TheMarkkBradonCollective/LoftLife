import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileRoles, permissionBits } from '../lib/role-sync.mjs';
import { ROLE_TIERS, SUPPLEMENTAL_ROLE_SPECS, permissionsForTier } from '../lib/roles.mjs';

/** Minimal discord.js-shaped guild: only what role reconciliation touches. */
class FakeCollection extends Map {
  find(predicate) {
    for (const value of this.values()) if (predicate(value)) return value;
    return undefined;
  }
  filter(predicate) {
    return new FakeCollection([...this.entries()].filter(([, value]) => predicate(value)));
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

class FakeMember {
  constructor(guild, id, tag) {
    this.guild = guild;
    this.id = id;
    this.user = { tag };
    this.roles = {
      cache: new FakeCollection(),
      add: async (role) => {
        this.roles.cache.set(role.id, role);
        role._members.add(this);
      },
      remove: async (role) => {
        this.roles.cache.delete(role.id);
        role._members.delete(this);
      },
    };
  }
}

class FakeRole {
  constructor(
    guild,
    { id, name, position, permissions = 0n, members = [], managed = false, color = 0, hoist = false }
  ) {
    this.guild = guild;
    this.id = id;
    this.name = name;
    this.position = position;
    this.permissions = { bitfield: permissions };
    this.mentionable = false;
    this.hoist = hoist;
    this.color = color;
    this.managed = managed;
    this._members = new Set();
    this.edits = [];
    for (const member of members) {
      this._members.add(member);
      member.roles.cache.set(this.id, this);
    }
  }

  get members() {
    return new FakeCollection([...this._members].map((member) => [member.id, member]));
  }

  async edit(patch) {
    this.edits.push(patch);
    if (patch.color !== undefined) this.color = patch.color;
    if (patch.hoist !== undefined) this.hoist = patch.hoist;
    if (patch.permissions !== undefined) this.permissions = { bitfield: BigInt(patch.permissions) };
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
    for (const member of this._members) member.roles.cache.delete(this.id);
  }
}

function fakeGuild(roleSpecs, members = []) {
  const guild = {
    id: 'guild',
    ownerId: 'owner',
    roles: new FakeCollection(),
    positions: [],
    created: [],
    _nextId: 500,
  };
  guild.roles.cache = new FakeCollection();
  for (const member of members) guild[member.id] = member;
  for (const spec of roleSpecs) {
    const roleMembers = (spec.memberIds ?? []).map((id) => members.find((m) => m.id === id)).filter(Boolean);
    const role = new FakeRole(guild, { ...spec, members: roleMembers });
    guild.roles.cache.set(role.id, role);
  }
  guild.roles.create = async (options) => {
    const role = new FakeRole(guild, {
      id: String((guild._nextId += 1)),
      name: options.name,
      position: 0,
      permissions: options.permissions ?? 0n,
      color: options.color ?? 0,
      hoist: options.hoist ?? false,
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
    fetch: async () => new FakeCollection(members.map((member) => [member.id, member])),
  };
  return guild;
}

const botMember = { roles: { highest: { position: 100 } } };

function roleById(guild, id) {
  return guild.roles.cache.get(id);
}

test('legacy names are renamed in place and the full 41-role ladder is ordered', async () => {
  const founder = new FakeMember(null, '200', 'founder#2000');
  const guild = fakeGuild(
    [
      { id: '1', name: '@everyone', position: 0 },
      { id: '2', name: 'Founders', position: 40, memberIds: ['200'] },
      { id: '3', name: 'Directors', position: 39 },
      { id: '4', name: 'Management', position: 38 },
      { id: '5', name: 'Administrators', position: 37 },
      { id: '6', name: 'Head Moderator', position: 36 },
      { id: '7', name: 'Moderators', position: 35 },
      { id: '8', name: 'Support', position: 34 },
      { id: '9', name: 'Verified Member', position: 33 },
      { id: '10', name: 'Member', position: 32 },
      { id: '11', name: 'Player', position: 31 },
      { id: '12', name: 'Guest', position: 30 },
      { id: '13', name: 'Event Team', position: 29 },
      { id: '14', name: 'Events', position: 28 },
      { id: '15', name: 'Development Updates', position: 27 },
    ],
    [founder]
  );
  founder.guild = guild;

  const report = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });

  assert.deepEqual([...report.renamed].sort(), [
    'Founders → Founder',
    'Directors → Director',
    'Management → Executive Director',
    'Administrators → Administrator',
    'Moderators → Moderator',
    'Support → Support Agent',
    'Member → LoftLife Member',
  ].sort());
  assert.ok(report.created.includes('City Creator'), 'City Creator is kept for the platform');
  assert.ok(report.created.includes('Update Notifications'), 'notification roles keep working');
  assert.deepEqual(report.deleted.sort(), ['Development Updates', 'Events']);
  assert.equal(roleById(guild, '2').name, 'Founder');
  assert.equal(roleById(guild, '3').name, 'Director');
  assert.equal(report.orderedCorrectly, true);

  const topFortyOne = guild.positions
    .slice(0, 41)
    .map((entry) => roleById(guild, entry.role).name);
  assert.deepEqual(topFortyOne, ROLE_TIERS.map((tier) => tier.name));
  for (let index = 1; index < topFortyOne.length; index += 1) {
    assert.ok(guild.positions[index - 1].position > guild.positions[index].position);
  }

  // Existing assignments survive the rename.
  assert.ok(founder.roles.cache.has('2'), 'the Founder kept their role');
});

test('duplicate and obsolete roles are migrated, verified and deleted', async () => {
  const member = new FakeMember(null, '300', 'member#3000');
  const guild = fakeGuild(
    [
      { id: '1', name: '@everyone', position: 0 },
      { id: '20', name: 'Founder', position: 40 },
      { id: '21', name: 'Moderator', position: 39 },
      { id: '22', name: 'Moderators', position: 38, memberIds: ['300'] },
      { id: '23', name: 'LoftLife Administration', position: 37, memberIds: ['300'] },
      { id: '24', name: 'Creator Community', position: 36, memberIds: ['300'] },
    ],
    [member]
  );
  member.guild = guild;

  const report = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });

  assert.deepEqual(report.deleted.sort(), ['LoftLife Administration', 'Moderators']);
  assert.ok(report.retained.some((entry) => entry.startsWith('Creator Community')));
  assert.equal(roleById(guild, '22'), undefined, 'duplicate alias deleted');
  assert.equal(roleById(guild, '23'), undefined, 'obsolete role deleted');
  assert.ok(roleById(guild, '24'), 'a role that still has members is retained');
  assert.ok(member.roles.cache.has('21'), 'member moved into Moderator');
  const executive = guild.roles.cache.find((role) => role.name === 'Executive Director');
  assert.ok(member.roles.cache.has(executive.id), 'member moved into Executive Director');
  assert.ok(report.migrated.some((entry) => entry.includes('Moderators → Moderator')));
  assert.ok(report.audit.some((entry) => entry.action === 'role.deleted'));
});

test('integration-managed obsolete roles are never deleted', async () => {
  const guild = fakeGuild([
    { id: '1', name: '@everyone', position: 0 },
    { id: '30', name: 'LoftLife Administration', position: 20, managed: true },
  ]);
  const report = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });
  assert.ok(roleById(guild, '30'), 'managed role stays');
  assert.ok(report.retained.some((entry) => entry.startsWith('LoftLife Administration')));
});

test('a bot role below everything fails before changing anything', async () => {
  const guild = fakeGuild([
    { id: '1', name: '@everyone', position: 0 },
    { id: '2', name: 'Founder', position: 1 },
  ]);
  await assert.rejects(
    () => reconcileRoles(guild, { roles: { highest: { position: 1 } } }, { memberRoleName: 'Member' }),
    /at the bottom of the role list/
  );
  assert.equal(guild.positions.length, 0);
  assert.equal(guild.created.length, 0);
});

test('a crowded role list creates roles, then asks for the bot role to be raised', async () => {
  const guild = fakeGuild([{ id: '1', name: '@everyone', position: 0 }]);
  const report = await reconcileRoles(guild, { roles: { highest: { position: 5 } } }, { memberRoleName: 'Member' });
  assert.equal(report.created.includes('Guest'), true);
  assert.equal(report.orderedCorrectly, false);
  assert.match(report.warnings.join(' '), /drag the LoftLife bot role/i);
  assert.ok(report.kept.some((entry) => entry.includes('Role order was not applied')));
  assert.equal(guild.positions.length, 0, 'no impossible position payload is sent');
});

test('every role receives its exact permissions, colour and hoist', async () => {
  const guild = fakeGuild([{ id: '1', name: '@everyone', position: 0 }]);
  const report = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });
  assert.deepEqual(report.permissionIssues, []);
  for (const tier of ROLE_TIERS) {
    const role = guild.roles.cache.find((item) => item.name === tier.name);
    assert.ok(role, `${tier.name} exists`);
    assert.equal(role.color, tier.color, `${tier.name} colour`);
    assert.equal(role.hoist, tier.hoist, `${tier.name} hoist`);
    assert.equal(
      BigInt(role.permissions.bitfield),
      permissionBits(permissionsForTier(tier)),
      `${tier.name} permissions`
    );
  }
  for (const spec of SUPPLEMENTAL_ROLE_SPECS) {
    const role = guild.roles.cache.find((item) => item.name === spec.name);
    assert.ok(role, `${spec.name} exists`);
    assert.equal(role.color, spec.color, `${spec.name} colour`);
    assert.equal(BigInt(role.permissions.bitfield), 0n, `${spec.name} has no permissions`);
  }
  const founder = guild.roles.cache.find((role) => role.name === 'Founder');
  assert.ok((BigInt(founder.permissions.bitfield) & permissionBits(['Administrator'])) !== 0n);
  const headDeveloper = guild.roles.cache.find((role) => role.name === 'Head Developer');
  assert.equal(BigInt(headDeveloper.permissions.bitfield) & permissionBits(['BanMembers']), 0n);
});

test('reconciliation is idempotent', async () => {
  const guild = fakeGuild([{ id: '1', name: '@everyone', position: 0 }]);
  await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });
  const createdAfterFirst = [...guild.created];
  const second = await reconcileRoles(guild, botMember, { memberRoleName: 'Member' });
  assert.deepEqual(second.created, []);
  assert.deepEqual(second.renamed, []);
  assert.deepEqual(second.deleted, []);
  assert.deepEqual(guild.created, createdAfterFirst, 'no duplicate roles on a second run');
  assert.equal(second.orderedCorrectly, true);
  assert.deepEqual(second.permissionIssues, []);
  assert.equal(guild.roles.cache.filter((role) => role.name === 'Moderator').size, 1);
});

test('Founder and Co-Founder stay above the bot and are never edited or moved', async () => {
  const guild = fakeGuild([
    { id: '1', name: '@everyone', position: 0 },
    { id: '2', name: 'Founder', position: 60 },
    { id: '3', name: 'Co-Founder', position: 59 },
    { id: '4', name: 'Moderators', position: 5 },
  ]);
  const bot = { roles: { highest: { position: 58 } } };

  const report = await reconcileRoles(guild, bot, {});

  assert.equal(roleById(guild, '2').edits.length, 0, 'Founder is left untouched');
  assert.equal(roleById(guild, '3').edits.length, 0, 'Co-Founder is left untouched');
  assert.equal(roleById(guild, '2').position, 60);
  assert.equal(roleById(guild, '3').position, 59);
  assert.ok(
    !guild.positions.some((entry) => entry.role === '2' || entry.role === '3'),
    'the position payload never tries to move a role above the bot'
  );
  assert.equal(roleById(guild, '4').name, 'Moderator');
  const ladder = [...guild.roles.cache.values()];
  const executiveDirector = ladder.find((role) => role.name === 'Executive Director');
  assert.equal(executiveDirector.position, 57, 'Executive Director starts just below the bot');
  assert.equal(roleById(guild, '4').position, 34, 'Moderator keeps its ladder slot below the bot');
  assert.equal(roleById(guild, '4').color, 0x51a3e7);
  assert.ok(report.warnings.some((warning) => warning.includes('Founder, Co-Founder')));
  assert.ok(report.kept.some((line) => line.startsWith('Founder:')));
  assert.equal(report.orderedCorrectly, true);
  assert.ok(!report.permissionIssues.some((line) => line.startsWith('Founder')));
});
