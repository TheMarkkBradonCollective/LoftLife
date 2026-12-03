import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authorize,
  canViewLinkDetails,
  checkModerationTarget,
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

test('everyone can use member commands', () => {
  const result = authorize({ member: fakeMember(), guild, minTier: 'member' });
  assert.equal(result.allowed, true);
});

test('plain members cannot use staff commands', () => {
  for (const tier of ['support', 'moderator', 'administrator', 'management', 'director', 'founder']) {
    const result = authorize({ member: fakeMember({ roles: ['Member'] }), guild, minTier: tier });
    assert.equal(result.allowed, false, `${tier} must be denied`);
    assert.match(result.reason, /requires/i);
  }
});

test('tier thresholds are enforced in order', () => {
  const support = fakeMember({ roles: ['Support'] });
  assert.equal(authorize({ member: support, guild, minTier: 'support' }).allowed, true);
  assert.equal(authorize({ member: support, guild, minTier: 'moderator' }).allowed, false);

  const moderator = fakeMember({ roles: ['Moderator'] });
  assert.equal(authorize({ member: moderator, guild, minTier: 'moderator' }).allowed, true);
  assert.equal(authorize({ member: moderator, guild, minTier: 'administrator' }).allowed, false);

  const admin = fakeMember({ roles: ['Administrator'] });
  assert.equal(authorize({ member: admin, guild, minTier: 'administrator' }).allowed, true);
  assert.equal(authorize({ member: admin, guild, minTier: 'management' }).allowed, false);
});

test('Discord administrators and the guild owner can run staff commands', () => {
  const admin = fakeMember({ admin: true });
  assert.equal(isPlatformAdmin(admin, guild), true);
  assert.equal(authorize({ member: admin, guild, minTier: 'management' }).allowed, true);
  const owner = fakeMember({ id: 'owner' });
  assert.equal(authorize({ member: owner, guild, minTier: 'founder' }).allowed, true);
});

test('role aliases count toward the tier', () => {
  assert.equal(memberTier(fakeMember({ roles: ['Moderators'] })).name, 'Moderator');
  assert.equal(memberTier(fakeMember({ roles: ['Support Team'] })).name, 'Support');
  assert.equal(memberTier(fakeMember({ roles: ['LoftLife Member'] })).name, 'Member');
});

test('Founder is protected from everyone except the owner', () => {
  const actor = fakeMember({ id: '5', roles: ['Administrator'], position: 50 });
  const founder = fakeMember({ id: '6', roles: ['Founder'], position: 40 });
  const refusal = checkModerationTarget({ actor, target: founder, guild, botMember: fakeMember({ position: 90 }), action: 'ban' });
  assert.match(refusal, /Founder/);

  const owner = fakeMember({ id: 'owner', position: 100 });
  assert.equal(
    checkModerationTarget({ actor: owner, target: founder, guild, botMember: fakeMember({ position: 90 }), action: 'ban' }),
    null
  );
});

test('moderators cannot act on peers or higher tiers', () => {
  const actor = fakeMember({ id: '5', roles: ['Moderator'], position: 50 });
  const peer = fakeMember({ id: '6', roles: ['Moderator'], position: 40 });
  assert.match(
    checkModerationTarget({ actor, target: peer, guild, botMember: fakeMember({ position: 90 }), action: 'kick' }),
    /at or above your own tier/
  );
  const member = fakeMember({ id: '7', roles: ['Member'], position: 10 });
  assert.equal(
    checkModerationTarget({ actor, target: member, guild, botMember: fakeMember({ position: 90 }), action: 'kick' }),
    null
  );
});

test('role position and self/bot guards are enforced', () => {
  const actor = fakeMember({ id: '5', roles: ['Moderator'], position: 20 });
  const higherMember = fakeMember({ id: '6', roles: ['Member'], position: 30 });
  assert.match(
    checkModerationTarget({ actor, target: higherMember, guild, botMember: fakeMember({ position: 90 }), action: 'kick' }),
    /below theirs/
  );
  assert.match(
    checkModerationTarget({ actor, target: actor, guild, botMember: fakeMember({ position: 90 }), action: 'kick' }),
    /yourself/
  );
  assert.match(
    checkModerationTarget({
      actor,
      target: fakeMember({ id: '8', roles: ['Member'], position: 5 }),
      guild,
      botMember: fakeMember({ position: 3 }),
      action: 'kick',
    }),
    /role is below/
  );
});

test('the server owner cannot be moderated', () => {
  const actor = fakeMember({ id: '5', roles: ['Administrator'], position: 50 });
  const owner = fakeMember({ id: 'owner', position: 40 });
  assert.match(
    checkModerationTarget({ actor, target: owner, guild, botMember: fakeMember({ position: 90 }), action: 'ban' }),
    /server owner/
  );
});

test('link details are staff-only', () => {
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Member'] })), false);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Support'] })), true);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Moderator'] })), true);
});
