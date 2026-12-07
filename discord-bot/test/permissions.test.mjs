import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authorize,
  canAssignAnyRole,
  canViewLinkDetails,
  checkModerationTarget,
  checkRoleAssignment,
  hasTierAtLeast,
  isPlatformAdmin,
  memberTier,
} from '../lib/permissions.mjs';

function fakeMember({ id = '1', roles = [], position = 10, admin = false, bot = false } = {}) {
  return {
    id,
    bot,
    user: { tag: `user-${id}`, bot },
    roles: {
      cache: roles.map((name, index) => ({ id: `${name}-${index}`, name })),
      highest: { position },
    },
    permissions: { has: (flag) => admin && flag === 'Administrator' },
  };
}

const guild = { ownerId: 'owner' };

test('community roles never gate commands', () => {
  for (const tier of ['member', 'city-creator']) {
    const result = authorize({ member: fakeMember(), guild, minTier: tier });
    assert.equal(result.allowed, true, `${tier} must not gate commands`);
  }
});

test('plain members cannot use staff commands', () => {
  for (const tier of ['support', 'moderator', 'administrator', 'management', 'director', 'founder']) {
    const result = authorize({ member: fakeMember({ roles: ['LoftLife | Member'] }), guild, minTier: tier });
    assert.equal(result.allowed, false, `${tier} must be denied`);
    assert.match(result.reason, /requires/i);
  }
});

test('tier thresholds are enforced in order', () => {
  const support = fakeMember({ roles: ['LoftLife | Support'] });
  assert.equal(authorize({ member: support, guild, minTier: 'support' }).allowed, true);
  assert.equal(authorize({ member: support, guild, minTier: 'moderator' }).allowed, false);

  const moderator = fakeMember({ roles: ['LoftLife | Moderator'] });
  assert.equal(authorize({ member: moderator, guild, minTier: 'moderator' }).allowed, true);
  assert.equal(authorize({ member: moderator, guild, minTier: 'administrator' }).allowed, false);

  const admin = fakeMember({ roles: ['LoftLife | Administrator'] });
  assert.equal(authorize({ member: admin, guild, minTier: 'administrator' }).allowed, true);
  assert.equal(authorize({ member: admin, guild, minTier: 'management' }).allowed, false);

  const director = fakeMember({ roles: ['LoftLife | Director'] });
  assert.equal(authorize({ member: director, guild, minTier: 'director' }).allowed, true);
  assert.equal(authorize({ member: director, guild, minTier: 'founder' }).allowed, false);
});

test('rank alone is not authority: the capability must be in the role', () => {
  const moderator = fakeMember({ roles: ['LoftLife | Moderator'] });
  assert.equal(
    authorize({ member: moderator, guild, minTier: 'moderator', capability: 'ModerateMembers' }).allowed,
    true
  );
  assert.equal(
    authorize({ member: moderator, guild, minTier: 'moderator', capability: 'BanMembers' }).allowed,
    false,
    'a moderator cannot ban'
  );
  assert.equal(
    authorize({ member: moderator, guild, minTier: 'moderator', capability: 'KickMembers' }).allowed,
    false,
    'a moderator cannot kick'
  );

  const admin = fakeMember({ roles: ['LoftLife | Administrator'] });
  assert.equal(
    authorize({ member: admin, guild, minTier: 'administrator', capability: 'BanMembers' }).allowed,
    true
  );

  const management = fakeMember({ roles: ['LoftLife | Management'] });
  assert.equal(
    authorize({ member: management, guild, minTier: 'management', capability: 'BanMembers' }).allowed,
    false,
    'management cannot ban'
  );
});

test('support is staff but is not moderation', () => {
  const support = fakeMember({ roles: ['LoftLife | Support'] });
  const result = authorize({ member: support, guild, minTier: 'moderator' });
  assert.equal(result.allowed, false);
  assert.match(result.reason, /moderation powers|requires/i);
});

test('a raw Administrator bit is not LoftLife authority', () => {
  const impostor = fakeMember({ roles: ['Random Admin'], admin: true });
  assert.equal(isPlatformAdmin(impostor, guild), false);
  assert.equal(authorize({ member: impostor, guild, minTier: 'moderator' }).allowed, false);
});

test('owner and Founder are platform administrators', () => {
  assert.equal(isPlatformAdmin(fakeMember({ id: 'owner' }), guild), true);
  assert.equal(isPlatformAdmin(fakeMember({ roles: ['LoftLife | Founder'] }), guild), true);
  assert.equal(isPlatformAdmin(fakeMember({ roles: ['LoftLife | Director'] }), guild), false);
});

test('legacy role names still resolve for authorization', () => {
  assert.equal(memberTier(fakeMember({ roles: ['Moderators'] })).key, 'moderator');
  assert.equal(memberTier(fakeMember({ roles: ['Support Agent'] })).key, 'support');
  assert.equal(memberTier(fakeMember({ roles: ['Member'] })).key, 'member');
  assert.equal(memberTier(fakeMember({ roles: ['Management'] })).key, 'management');
  assert.equal(memberTier(fakeMember({ roles: ['Head Developer'] })).key, 'support');
});

test('hasTierAtLeast compares ranks', () => {
  assert.equal(hasTierAtLeast(fakeMember({ roles: ['LoftLife | Management'] }), 'moderator'), true);
  assert.equal(hasTierAtLeast(fakeMember({ roles: ['LoftLife | Moderator'] }), 'management'), false);
});

test('moderation targets are protected by rank, ownership and Founder', () => {
  const actor = fakeMember({ id: 'actor', roles: ['LoftLife | Moderator'], position: 12 });
  const target = fakeMember({ id: 'target', roles: ['LoftLife | Member'], position: 2 });
  assert.equal(
    checkModerationTarget({ actor, target, guild, botMember: fakeMember({ id: 'bot', position: 30 }), action: 'time out' }),
    null
  );
  assert.match(
    checkModerationTarget({ actor, target: actor, guild, botMember: null, action: 'warn' }),
    /yourself/i
  );
  assert.match(
    checkModerationTarget({
      actor,
      target: fakeMember({ id: 'owner' }),
      guild,
      botMember: null,
      action: 'kick',
    }),
    /owner/i
  );
  assert.match(
    checkModerationTarget({
      actor,
      target: fakeMember({ id: 'founder', roles: ['LoftLife | Founder'], position: 40 }),
      guild,
      botMember: null,
      action: 'kick',
    }),
    /protected/i
  );
  assert.match(
    checkModerationTarget({
      actor,
      target: fakeMember({ id: 'peer', roles: ['LoftLife | Moderator'], position: 13 }),
      guild,
      botMember: fakeMember({ id: 'bot', position: 30 }),
      action: 'warn',
    }),
    /at or above/i
  );
  assert.match(
    checkModerationTarget({
      actor,
      target,
      guild,
      botMember: fakeMember({ id: 'bot', position: 1 }),
      action: 'kick',
    }),
    /my role is below/i
  );
});

test('role assignment respects the appointment scope and bot position', () => {
  const guildOwned = { ownerId: 'owner' };
  const botMember = fakeMember({ id: 'bot', position: 30 });
  const director = fakeMember({ roles: ['LoftLife | Director'], position: 29 });
  const roleOf = (name, position) => ({ name, position });

  assert.deepEqual(
    checkRoleAssignment({
      actor: director,
      targetRole: roleOf('LoftLife | Administrator', 10),
      guild: guildOwned,
      botMember,
    }),
    { allowed: true }
  );
  assert.equal(
    checkRoleAssignment({
      actor: director,
      targetRole: roleOf('LoftLife | Founder', 40),
      guild: guildOwned,
      botMember,
    }).allowed,
    false
  );
  assert.equal(
    checkRoleAssignment({
      actor: fakeMember({ roles: ['LoftLife | Administrator'], position: 28 }),
      targetRole: roleOf('LoftLife | Moderator', 10),
      guild: guildOwned,
      botMember,
    }).allowed,
    false,
    'administrators do not assign roles'
  );
  assert.equal(
    checkRoleAssignment({
      actor: fakeMember({ id: 'owner' }),
      targetRole: roleOf('LoftLife | Member', 1),
      guild: guildOwned,
      botMember,
    }).allowed,
    true,
    'the owner may assign'
  );
});

test('link details and role panels are staff-only', () => {
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['LoftLife | Support'] })), true);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['LoftLife | Member'] })), false);
  assert.equal(canAssignAnyRole(fakeMember({ roles: ['LoftLife | Management'] })), true);
  assert.equal(canAssignAnyRole(fakeMember({ roles: ['LoftLife | Moderator'] })), false);
});
