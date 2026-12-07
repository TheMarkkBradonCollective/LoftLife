import assert from 'node:assert/strict';
import test from 'node:test';
import { PermissionFlagsBits } from 'discord.js';
import { ROLE_TIERS, TIER_BY_KEY } from '../lib/roles.mjs';
import { permissionBits, reconcileRoles } from '../lib/role-sync.mjs';

class Coll extends Map {
  find(predicate) {
    for (const value of this.values()) if (predicate(value)) return value;
    return undefined;
  }
  filter(predicate) {
    return new Coll([...this.entries()].filter(([, value]) => predicate(value)));
  }
  map(mapper) {
    return [...this.values()].map(mapper);
  }
}

function fakeGuild({ roles = [], botPosition = 20 } = {}) {
  const guild = {
    id: 'guild',
    ownerId: 'owner',
    _next: 500,
    audit: [],
    setPositionsPayload: null,
  };
  guild.roles = new Coll();
  guild.roles.cache = guild.roles;
  guild.roles.everyone = { id: 'everyone', name: '@everyone', position: 0 };

  const buildMember = (id) => {
    const member = {
      id,
      user: { tag: `user-${id}` },
      roles: {
        cache: new Coll(),
        async add(role) {
          member.roles.cache.set(role.id, role);
          role.members?.set?.(member.id, member);
        },
        async remove(role) {
          member.roles.cache.delete(role.id);
          role.members?.delete?.(member.id);
        },
      },
    };
    return member;
  };

  const buildRole = ({ id, name, position = 1, color = 0, permissions = 0n, managed = false, members = [] }) => {
    const role = {
      id,
      name,
      position,
      color,
      managed,
      permissions: { bitfield: BigInt(permissions) },
      members: new Coll(),
      async edit(patch) {
        if (patch.color !== undefined) role.color = patch.color;
        if (patch.permissions !== undefined) role.permissions = { bitfield: BigInt(patch.permissions) };
        if (patch.hoist !== undefined) role.hoist = patch.hoist;
      },
      async setName(next) {
        guild.roles.cache.delete(role.id);
        role.name = next;
        guild.roles.cache.set(role.id, role);
        return role;
      },
      async delete() {
        guild.roles.cache.delete(role.id);
      },
    };
    for (const memberId of members) {
      const member = buildMember(memberId);
      member.roles.cache.set(role.id, role);
      role.members.set(memberId, member);
    }
    guild.roles.cache.set(id, role);
    return role;
  };

  for (const role of roles) buildRole(role);

  guild.roles.create = async (options) => {
    const role = buildRole({
      id: String((guild._next += 1)),
      name: options.name,
      color: options.color ?? 0,
      permissions: options.permissions ?? 0n,
    });
    guild.audit.push(`create:${options.name}`);
    return role;
  };
  guild.roles.fetch = async () => guild.roles.cache;
  guild.roles.setPositions = async (payload) => {
    guild.setPositionsPayload = payload;
    for (const entry of payload) {
      const role = guild.roles.cache.get(entry.role);
      if (role) role.position = entry.position;
    }
  };
  guild.members = {
    fetch: async () => {
      const all = new Coll();
      for (const role of guild.roles.cache.values()) {
        for (const [id, member] of role.members ?? []) all.set(id, member);
      }
      return all;
    },
  };
  guild.botMember = { id: 'bot', roles: { highest: { position: botPosition } } };
  return guild;
}

test('a fresh guild receives the eight official roles with exact colours and permissions', async () => {
  const guild = fakeGuild();
  const report = await reconcileRoles(guild, guild.botMember, {});

  assert.equal(report.created.length, 8);
  assert.deepEqual(report.created, ROLE_TIERS.map((tier) => tier.name));
  assert.deepEqual(report.colorIssues, []);
  assert.deepEqual(report.permissionIssues, []);
  assert.equal(report.orderedCorrectly, true);
  assert.deepEqual(report.hierarchy.map((line) => line.replace(/\s*\(\d+\)$/, '')), ROLE_TIERS.map((tier) => tier.name));

  for (const tier of ROLE_TIERS) {
    const role = guild.roles.cache.find((entry) => entry.name === tier.name);
    assert.equal(role.color, tier.color, `${tier.name} colour`);
    assert.equal(role.permissions.bitfield, permissionBits(tier.permissions), `${tier.name} permissions`);
  }
  const founder = guild.roles.cache.find((role) => role.name === 'LoftLife | Founder');
  assert.equal(founder.permissions.bitfield, PermissionFlagsBits.Administrator);
  const member = guild.roles.cache.find((role) => role.name === 'LoftLife | Member');
  assert.equal(member.permissions.bitfield, 0n);
});

test('running the reconciliation twice is a no-op', async () => {
  const guild = fakeGuild();
  await reconcileRoles(guild, guild.botMember, {});
  const count = guild.roles.cache.size;
  const createdBefore = guild.audit.length;

  const second = await reconcileRoles(guild, guild.botMember, {});
  assert.deepEqual(second.created, []);
  assert.deepEqual(second.renamed, []);
  assert.deepEqual(second.deleted, []);
  assert.equal(guild.roles.cache.size, count);
  assert.equal(guild.audit.length, createdBefore);
});

test('legacy roles are migrated member by member and then deleted', async () => {
  const guild = fakeGuild({
    roles: [
      { id: '1', name: 'Founder', position: 12 },
      { id: '2', name: 'Moderators', position: 11, members: ['m1'] },
      { id: '3', name: 'Support Agent', position: 10, members: ['m2'] },
      { id: '4', name: 'Member', position: 9, members: ['m1', 'm2'] },
      { id: '5', name: 'Verified Member', position: 8, members: ['m1'] },
      { id: '6', name: 'Head Developer', position: 7, members: ['m3'] },
      { id: '7', name: 'Event Notifications', position: 6, members: ['m4'] },
    ],
  });

  const report = await reconcileRoles(guild, guild.botMember, {});

  assert.ok(report.renamed.includes('Founder → LoftLife | Founder'));
  assert.ok(report.renamed.includes('Moderators → LoftLife | Moderator'));
  assert.ok(report.renamed.includes('Support Agent → LoftLife | Support'));
  assert.ok(report.renamed.includes('Member → LoftLife | Member'));
  assert.ok(report.deleted.includes('Verified Member'));
  assert.ok(report.deleted.includes('Head Developer'));
  assert.ok(report.deleted.includes('Event Notifications'));
  assert.ok(report.migrated.some((line) => line.includes('Head Developer → LoftLife | Support')));
  assert.equal(report.orderedCorrectly, true);

  const names = [...guild.roles.cache.values()].map((role) => role.name).sort();
  assert.deepEqual(
    names,
    ROLE_TIERS.map((tier) => tier.name).sort(),
    'only the eight official roles remain'
  );

  const moderator = guild.roles.cache.find((role) => role.name === 'LoftLife | Moderator');
  assert.equal(moderator.members.size, 1, 'the moderator kept their member');
  const member = guild.roles.cache.find((role) => role.name === 'LoftLife | Member');
  assert.equal(member.members.size, 3, 'every legacy community member landed on Member');
});

test('an integration-managed legacy role is retained and reported', async () => {
  const guild = fakeGuild({
    roles: [
      { id: '1', name: 'LoftLife | Member', position: 3 },
      { id: '2', name: 'Guest', position: 2, managed: true, members: ['m1'] },
    ],
  });
  const report = await reconcileRoles(guild, guild.botMember, {});
  assert.ok(report.retained.some((line) => line.startsWith('Guest')));
  assert.ok(guild.roles.cache.has('2'), 'the integration-managed role is untouched');
});

test('a legacy role whose members cannot be migrated is kept', async () => {
  const guild = fakeGuild({
    roles: [
      { id: '1', name: 'LoftLife | Member', position: 3 },
      { id: '2', name: 'Guest', position: 2, members: ['m1'] },
    ],
  });
  const guest = guild.roles.cache.get('2');
  for (const member of guest.members.values()) {
    member.roles.add = async () => {
      throw new Error('Missing Permissions');
    };
  }
  const report = await reconcileRoles(guild, guild.botMember, {});
  assert.ok(report.retained.some((line) => line.includes('Guest')));
  assert.ok(guild.roles.cache.has('2'));
});

test('a drifted colour and permission are corrected and verified', async () => {
  const director = TIER_BY_KEY.director;
  const guild = fakeGuild({
    roles: [
      {
        id: '1',
        name: director.name,
        position: 9,
        color: 0x000000,
        permissions: 0n,
      },
    ],
  });
  const report = await reconcileRoles(guild, guild.botMember, {});
  assert.deepEqual(report.colorIssues, []);
  const role = guild.roles.cache.get('1');
  assert.equal(role.color, director.color);
  assert.equal(role.permissions.bitfield, permissionBits(director.permissions));
});

test('a bot at the bottom of the list is refused rather than half-applying', async () => {
  const guild = fakeGuild({ botPosition: 1 });
  await assert.rejects(() => reconcileRoles(guild, guild.botMember, {}), /bottom of the role list|Manage/i);
});
