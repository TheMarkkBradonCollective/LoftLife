import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authorize,
  canViewLinkDetails,
  checkModerationTarget,
  checkRoleAssignment,
  checkSelfAssignment,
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
const everyoneRole = { id: 'everyone-role', name: '@everyone' };

test('everyone can use community commands', () => {
  for (const tier of ['guest', 'player', 'loftlife-member', 'verified-member']) {
    const result = authorize({ member: fakeMember(), guild, minTier: tier });
    assert.equal(result.allowed, true, `${tier} must not gate commands`);
  }
});

test('plain members cannot use staff commands', () => {
  for (const tier of [
    'support-agent',
    'trial-moderator',
    'moderator',
    'head-moderator',
    'junior-administrator',
    'administrator',
    'head-administrator',
    'head-developer',
    'director',
    'founder',
  ]) {
    const result = authorize({ member: fakeMember({ roles: ['LoftLife Member'] }), guild, minTier: tier });
    assert.equal(result.allowed, false, `${tier} must be denied`);
    assert.match(result.reason, /requires/i);
  }
});

test('tier thresholds are enforced in order', () => {
  const support = fakeMember({ roles: ['Support Agent'] });
  assert.equal(authorize({ member: support, guild, minTier: 'support-agent' }).allowed, true);
  assert.equal(authorize({ member: support, guild, minTier: 'trial-moderator' }).allowed, false);

  const headSupport = fakeMember({ roles: ['Head of Support'] });
  assert.equal(authorize({ member: headSupport, guild, minTier: 'support-agent' }).allowed, true);
  assert.equal(authorize({ member: headSupport, guild, minTier: 'moderator' }).allowed, false, 'support is not moderation');

  const headMod = fakeMember({ roles: ['Head Moderator'] });
  assert.equal(authorize({ member: headMod, guild, minTier: 'moderator' }).allowed, true);
  assert.equal(authorize({ member: headMod, guild, minTier: 'administrator' }).allowed, false);

  const admin = fakeMember({ roles: ['Administrator'] });
  assert.equal(authorize({ member: admin, guild, minTier: 'administrator' }).allowed, true);
  assert.equal(authorize({ member: admin, guild, minTier: 'director' }).allowed, false);

  const director = fakeMember({ roles: ['Director'] });
  assert.equal(authorize({ member: director, guild, minTier: 'director' }).allowed, true);
  assert.equal(authorize({ member: director, guild, minTier: 'founder' }).allowed, false);

  const developer = fakeMember({ roles: ['Head Developer'] });
  const developerMod = authorize({ member: developer, guild, minTier: 'trial-moderator' });
  assert.equal(developerMod.allowed, false, 'developers do not moderate');
  assert.match(developerMod.reason, /moderation powers/);
  assert.equal(authorize({ member: developer, guild, minTier: 'administrator' }).allowed, false, 'developers are not administrators');
});

test('rank alone is not authority: the capability must be in the tier', () => {
  const juniorAdmin = fakeMember({ roles: ['Junior Administrator'] });
  assert.equal(juniorAdmin.roles.cache.length, 1);
  assert.equal(
    authorize({ member: juniorAdmin, guild, minTier: 'moderator', capability: 'BanMembers' }).allowed,
    false,
    'Junior Administrator ranks above Moderator but cannot ban'
  );
  assert.equal(
    authorize({ member: juniorAdmin, guild, minTier: 'trial-moderator', capability: 'ModerateMembers' }).allowed,
    true
  );

  const trialMod = fakeMember({ roles: ['Trial Moderator'] });
  assert.equal(
    authorize({ member: trialMod, guild, minTier: 'trial-moderator', capability: 'KickMembers' }).allowed,
    false
  );
  assert.equal(
    authorize({ member: trialMod, guild, minTier: 'trial-moderator', capability: 'ManageMessages' }).allowed,
    true
  );

  const moderator = fakeMember({ roles: ['Moderator'] });
  assert.equal(
    authorize({ member: moderator, guild, minTier: 'moderator', capability: 'BanMembers' }).allowed,
    true
  );

  const headDeveloper = fakeMember({ roles: ['Head Developer'] });
  assert.equal(
    authorize({ member: headDeveloper, guild, minTier: 'trial-moderator', capability: 'ModerateMembers' }).allowed,
    false
  );
});

test('only the owner or a Founder is a platform administrator', () => {
  // A raw Discord Administrator bit on a community role is not authority on
  // its own: least privilege requires the Founder role or the server owner.
  const rawAdmin = fakeMember({ roles: ['LoftLife Member'], admin: true });
  assert.equal(isPlatformAdmin(rawAdmin, guild), false);
  assert.equal(authorize({ member: rawAdmin, guild, minTier: 'administrator' }).allowed, false);

  assert.equal(isPlatformAdmin(fakeMember({ roles: ['Co-Founder'] }), guild), false, 'Co-Founder is not a platform admin');
  assert.equal(authorize({ member: fakeMember({ roles: ['Co-Founder'] }), guild, minTier: 'founder' }).allowed, false);

  const founder = fakeMember({ roles: ['Founder'] });
  assert.equal(isPlatformAdmin(founder, guild), true);
  assert.equal(authorize({ member: founder, guild, minTier: 'founder' }).allowed, true);

  const owner = fakeMember({ id: 'owner' });
  assert.equal(isPlatformAdmin(owner, guild), true);
  assert.equal(authorize({ member: owner, guild, minTier: 'founder' }).allowed, true);
});

test('senior tiers rank above junior staff tiers', () => {
  assert.equal(hasTierAtLeast(fakeMember({ roles: ['Director'] }), 'administrator'), true);
  assert.equal(hasTierAtLeast(fakeMember({ roles: ['Moderator'] }), 'head-moderator'), false);
  assert.equal(hasTierAtLeast(fakeMember({ roles: ['Community Manager'] }), 'administrator'), false);
  assert.equal(hasTierAtLeast(fakeMember({ roles: ['Guest'] }), 'support-agent'), false);
});

test('legacy role names count toward the tier', () => {
  assert.equal(memberTier(fakeMember({ roles: ['Moderators'] })).name, 'Moderator');
  assert.equal(memberTier(fakeMember({ roles: ['Support'] })).name, 'Support Agent');
  assert.equal(memberTier(fakeMember({ roles: ['Member'] })).name, 'LoftLife Member');
  assert.equal(memberTier(fakeMember({ roles: ['Administrator'] })).name, 'Administrator');
  assert.equal(memberTier(fakeMember({ roles: ['Management'] })).name, 'Executive Director');
});

test('Founder is protected from everyone except the owner', () => {
  const actor = fakeMember({ id: '5', roles: ['Administrator'], position: 50 });
  const founder = fakeMember({ id: '6', roles: ['Founder'], position: 40 });
  const refusal = checkModerationTarget({
    actor,
    target: founder,
    guild,
    botMember: fakeMember({ position: 90 }),
    action: 'ban',
  });
  assert.match(refusal, /Founder/);

  const owner = fakeMember({ id: 'owner', position: 100 });
  assert.equal(
    checkModerationTarget({
      actor: owner,
      target: founder,
      guild,
      botMember: fakeMember({ position: 90 }),
      action: 'ban',
    }),
    null
  );
});

test('moderators cannot act on peers or higher tiers', () => {
  const actor = fakeMember({ id: '5', roles: ['Moderator'], position: 50 });
  const peer = fakeMember({ id: '6', roles: ['Moderator'], position: 40 });
  assert.match(
    checkModerationTarget({
      actor,
      target: peer,
      guild,
      botMember: fakeMember({ position: 90 }),
      action: 'kick',
    }),
    /at or above your own tier/
  );
  const guest = fakeMember({ id: '7', roles: ['Guest'], position: 10 });
  assert.equal(
    checkModerationTarget({
      actor,
      target: guest,
      guild,
      botMember: fakeMember({ position: 90 }),
      action: 'kick',
    }),
    null
  );
});

test('development, support and community tiers cannot moderate anyone', () => {
  const guest = fakeMember({ id: '9', roles: ['Guest'], position: 10 });
  for (const roleName of ['Head Developer', 'Developer', 'Head of Support', 'Support Agent', 'Community Manager', 'Event Team']) {
    const actor = fakeMember({ id: '5', roles: [roleName], position: 90 });
    assert.match(
      checkModerationTarget({
        actor,
        target: guest,
        guild,
        botMember: fakeMember({ position: 95 }),
        action: 'ban',
      }),
      /staff role|moderation powers/,
      roleName
    );
  }
});

test('role position and self/bot guards are enforced', () => {
  const actor = fakeMember({ id: '5', roles: ['Moderator'], position: 20 });
  const higherMember = fakeMember({ id: '6', roles: ['Guest'], position: 30 });
  assert.match(
    checkModerationTarget({
      actor,
      target: higherMember,
      guild,
      botMember: fakeMember({ position: 90 }),
      action: 'kick',
    }),
    /below theirs/
  );
  assert.match(
    checkModerationTarget({
      actor,
      target: actor,
      guild,
      botMember: fakeMember({ position: 90 }),
      action: 'kick',
    }),
    /yourself/
  );
  assert.match(
    checkModerationTarget({
      actor,
      target: fakeMember({ id: '8', roles: ['Guest'], position: 5 }),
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
    checkModerationTarget({
      actor,
      target: owner,
      guild,
      botMember: fakeMember({ position: 90 }),
      action: 'ban',
    }),
    /server owner/
  );
});

test('only notification roles can be self-assigned', () => {
  const member = fakeMember();
  for (const name of ['Event Notifications', 'Update Notifications']) {
    assert.equal(
      checkSelfAssignment({ member, guild, role: { id: name, name } }).allowed,
      true,
      name
    );
  }
  for (const name of ['Moderator', 'Administrator', 'Event Team', 'City Creator', 'Verified Member']) {
    const result = checkSelfAssignment({ member, guild, role: { id: name, name } });
    assert.equal(result.allowed, false, name);
    assert.match(result.reason, /not available for self-assignment/);
  }
  assert.equal(
    checkSelfAssignment({ member, guild, role: everyoneRole }).allowed,
    false,
    '@everyone is never self-assignable'
  );
  assert.equal(
    checkSelfAssignment({
      member,
      guild,
      role: { id: 'x', name: 'Event Notifications', managed: true },
    }).allowed,
    false,
    'integration-managed roles are refused'
  );
});

test('role assignment respects the hierarchy and automation-only roles', () => {
  const director = fakeMember({ id: '5', roles: ['Director'], position: 50 });
  const bot = fakeMember({ position: 90 });
  assert.equal(
    checkRoleAssignment({
      actor: director,
      targetRole: { id: 'admin', name: 'Administrator', position: 40 },
      guild,
      botMember: bot,
    }).allowed,
    true
  );
  assert.equal(
    checkRoleAssignment({
      actor: director,
      targetRole: { id: 'founder', name: 'Founder', position: 60 },
      guild,
      botMember: bot,
    }).allowed,
    false
  );
  assert.equal(
    checkRoleAssignment({
      actor: fakeMember({ id: '6', roles: ['Administrator'], position: 50 }),
      targetRole: { id: 'mod', name: 'Moderator', position: 40 },
      guild,
      botMember: bot,
    }).allowed,
    false,
    'administration cannot assign roles'
  );
  assert.equal(
    checkRoleAssignment({
      actor: fakeMember({ id: '7', roles: ['Head Developer'], position: 70 }),
      targetRole: { id: 'dev', name: 'Junior Developer', position: 40 },
      guild,
      botMember: bot,
    }).allowed,
    false,
    'development cannot assign roles'
  );
  const cityCreator = checkRoleAssignment({
    actor: director,
    targetRole: { id: 'city', name: 'City Creator', position: 10 },
    guild,
    botMember: bot,
  });
  assert.equal(cityCreator.allowed, false, 'City Creator is backend-authorized only');
  assert.match(cityCreator.reason, /automatically/);
});

test('link details are staff-only', () => {
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['LoftLife Member'] })), false);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Guest'] })), false);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Support Agent'] })), true);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Developer'] })), true);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Moderator'] })), true);
  assert.equal(canViewLinkDetails(fakeMember({ roles: ['Community Manager'] })), false, 'community is not staff');
});
