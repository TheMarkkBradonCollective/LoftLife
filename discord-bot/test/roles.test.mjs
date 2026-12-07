import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTOMATION_ROLE_NAMES,
  NOTIFICATION_ROLE_NAMES,
  OBSOLETE_ROLES,
  ROLE_ALIASES,
  ROLE_TIERS,
  SELF_ASSIGNABLE_ROLES,
  canManageRole,
  canModerateMember,
  canSelfAssignRole,
  describeHierarchy,
  highestTierForRoleNames,
  orderedRoleIds,
  permissionsForTier,
  planRoleReconciliation,
  positionPayload,
  tierForRoleName,
} from '../lib/roles.mjs';

const role = (id, name, position, permissions = 0n) => ({ id, name, position, permissions });

const EXPECTED_ORDER = [
  'Founder',
  'Directors',
  'Management',
  'Administrators',
  'Head Moderator',
  'Moderator',
  'Support Team',
  'City Creator',
  'Verified Member',
  'LoftLife Member',
  'Player',
  'Guest',
  'Event Team',
  'Event Notifications',
  'Update Notifications',
];

test('canonical hierarchy is exactly the requested fifteen tiers, highest first', () => {
  assert.deepEqual(ROLE_TIERS.map((tier) => tier.name), EXPECTED_ORDER);
  const ranks = ROLE_TIERS.map((tier) => tier.rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => b - a), 'ranks descend');
  assert.equal(new Set(ranks).size, ranks.length, 'ranks are unique');
});

test('every requested role colour is exact', () => {
  const colors = Object.fromEntries(ROLE_TIERS.map((tier) => [tier.name, tier.color]));
  assert.deepEqual(colors, {
    Founder: 0xf1c40f,
    Directors: 0x9b59b6,
    Management: 0x3498db,
    Administrators: 0xe74c3c,
    'Head Moderator': 0xe67e22,
    Moderator: 0x2ecc71,
    'Support Team': 0x1abc9c,
    'City Creator': 0x00bcd4,
    'Verified Member': 0x3498db,
    'LoftLife Member': 0x95a5a6,
    Player: 0x5865f2,
    Guest: 0x7f8c8d,
    'Event Team': 0xeb459e,
    'Event Notifications': 0x9b59b6,
    'Update Notifications': 0x5865f2,
  });
});

test('only Founder receives unrestricted Administrator', () => {
  for (const tier of ROLE_TIERS) {
    const hasAdmin = permissionsForTier(tier).includes('Administrator');
    assert.equal(hasAdmin, tier.name === 'Founder', `${tier.name} Administrator mismatch`);
  }
  assert.deepEqual(permissionsForTier('Moderator'), ['ModerateMembers', 'ManageMessages', 'ManageThreads']);
  assert.deepEqual(permissionsForTier('City Creator'), []);
  assert.deepEqual(permissionsForTier('Guest'), []);
});

test('legacy names resolve onto the new canonical tiers', () => {
  assert.equal(tierForRoleName('Founders').key, 'founder');
  assert.equal(tierForRoleName('Director').key, 'directors');
  assert.equal(tierForRoleName('Administrator').key, 'administrators');
  assert.equal(tierForRoleName('Moderators').key, 'moderator');
  assert.equal(tierForRoleName('Support').key, 'support-team');
  assert.equal(tierForRoleName('Member').key, 'loftlife-member');
  assert.equal(tierForRoleName('Events').key, 'event-notifications');
  assert.equal(tierForRoleName('Development Updates').key, 'update-notifications');
  assert.equal(tierForRoleName('Head Moderator').key, 'head-moderator');
  assert.equal(tierForRoleName('Head Administrator'), null);
  assert.equal(tierForRoleName('Not a LoftLife role'), null);
});

test('notification roles are the only self-assignable roles', () => {
  assert.deepEqual(NOTIFICATION_ROLE_NAMES, ['Event Notifications', 'Update Notifications']);
  assert.deepEqual(SELF_ASSIGNABLE_ROLES.map((item) => item.name), NOTIFICATION_ROLE_NAMES);
  assert.equal(canSelfAssignRole('Event Notifications'), true);
  assert.equal(canSelfAssignRole('Update Notifications'), true);
  assert.equal(canSelfAssignRole('Moderator'), false);
  assert.equal(canSelfAssignRole('Event Team'), false);
  assert.equal(canSelfAssignRole('City Creator'), false);
  assert.deepEqual([...AUTOMATION_ROLE_NAMES].sort(), [
    'City Creator',
    'Guest',
    'LoftLife Member',
    'Player',
    'Verified Member',
  ]);
});

test('a fresh server plans all fifteen tiers and no blockers', () => {
  const plan = planRoleReconciliation([role('1', '@everyone', 0)], 40);
  assert.equal(plan.creates.length, 15);
  assert.deepEqual(plan.creates.map((tier) => tier.name), EXPECTED_ORDER);
  assert.equal(plan.blockers.length, 0);
  assert.ok(plan.highestAssignablePosition > 0);
});

test('aliases are renamed in place instead of duplicated', () => {
  const roles = [
    role('10', 'Founders', 30),
    role('11', 'Director', 29),
    role('12', 'Management', 28),
    role('13', 'Administrator', 27),
    role('14', 'Moderators', 26),
    role('15', 'Support', 25),
    role('16', 'Member', 24),
  ];
  const plan = planRoleReconciliation(roles, 40);
  assert.deepEqual(plan.renames.map((rename) => `${rename.from}->${rename.to}`), [
    'Founders->Founder',
    'Director->Directors',
    'Administrator->Administrators',
    'Moderators->Moderator',
    'Support->Support Team',
    'Member->LoftLife Member',
  ]);
  assert.equal(plan.obsolete.length, 0, 'no duplicate roles are left behind');
  assert.equal(plan.creates.length, 8, 'only genuinely missing tiers are created');
});

test('a duplicate alias is migrated and retired when both names exist', () => {
  const roles = [
    role('20', 'Founder', 30),
    role('21', 'Moderator', 29),
    role('22', 'Moderators', 28),
  ];
  const plan = planRoleReconciliation(roles, 40);
  assert.equal(plan.renames.length, 0);
  assert.equal(plan.obsolete.length, 1);
  assert.equal(plan.obsolete[0].from, 'Moderators');
  assert.equal(plan.obsolete[0].into, 'moderator');
  assert.equal(plan.obsolete[0].deleteAfterMigration, true);
  const order = orderedRoleIds(plan, { resolvedRoles: { founder: '20', moderator: '21' } });
  assert.equal(order[0], '20');
  assert.ok(!order.includes('22'), 'retired duplicates are not positioned');
});

test('obsolete leadership roles fold into Administrators', () => {
  const roles = [
    role('30', 'Head Administrator', 40),
    role('31', 'LoftLife Administration', 39),
    role('32', 'Head Admin', 38),
  ];
  const plan = planRoleReconciliation(roles, 50);
  assert.deepEqual(
    plan.obsolete.map((item) => `${item.from}->${item.into}`),
    [
      'Head Administrator->administrators',
      'LoftLife Administration->administrators',
      'Head Admin->administrators',
    ]
  );
  assert.deepEqual(Object.keys(OBSOLETE_ROLES).sort(), [
    'Creator Community',
    'Head Admin',
    'Head Administrator',
    'LoftLife Administration',
  ]);
});

test('integration-managed obsolete roles are never scheduled for deletion', () => {
  const plan = planRoleReconciliation(
    [{ id: '40', name: 'LoftLife Administration', position: 10, managed: true }],
    50
  );
  assert.equal(plan.obsolete[0].deleteAfterMigration, false);
});

test('the bot role must sit above the full ladder', () => {
  const plan = planRoleReconciliation([role('1', '@everyone', 0)], 8);
  assert.ok(plan.blockers.length > 0);
  assert.match(plan.blockers.join(' '), /too low|below/);
});

test('positions descend from just below the bot role', () => {
  const plan = planRoleReconciliation([], 100);
  const ids = ROLE_TIERS.map((tier) => tier.key);
  const payload = positionPayload(ids, plan.highestAssignablePosition);
  assert.equal(payload[0].position, 99);
  assert.equal(payload.at(-1).position, 99 - ids.length + 1);
});

test('Founder can only be managed by the owner or another Founder', () => {
  const founder = tierForRoleName('Founder');
  const director = tierForRoleName('Directors');
  assert.equal(
    canManageRole(
      { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
      { targetTier: founder, targetPosition: 80, botHighestPosition: 100 }
    ).allowed,
    false
  );
  assert.equal(
    canManageRole(
      { actorTiers: director, actorIsOwner: true, actorHighestPosition: 90 },
      { targetTier: founder, targetPosition: 80, botHighestPosition: 100 }
    ).allowed,
    true
  );
});

test('staff can only assign strictly lower tiers', () => {
  const director = tierForRoleName('Directors');
  assert.equal(
    canManageRole(
      { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
      {
        targetTier: tierForRoleName('Administrators'),
        targetPosition: 80,
        botHighestPosition: 100,
      }
    ).allowed,
    true,
    'Directors manage the administration tier'
  );
  const administrator = tierForRoleName('Administrators');
  assert.equal(
    canManageRole(
      { actorTiers: administrator, actorIsOwner: false, actorHighestPosition: 70 },
      { targetTier: director, targetPosition: 60, botHighestPosition: 100 }
    ).allowed,
    false,
    'Administrators cannot promote above themselves'
  );
  assert.equal(
    canManageRole(
      { actorTiers: administrator, actorIsOwner: false, actorHighestPosition: 70 },
      {
        targetTier: tierForRoleName('Administrators'),
        targetPosition: 60,
        botHighestPosition: 100,
      }
    ).allowed,
    false,
    'peers cannot be edited'
  );
});

test('automation-only roles cannot be handed out by staff', () => {
  const director = tierForRoleName('Directors');
  for (const name of ['City Creator', 'Verified Member', 'LoftLife Member', 'Player', 'Guest']) {
    const result = canManageRole(
      { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
      { targetTier: tierForRoleName(name), targetPosition: 10, botHighestPosition: 100 }
    );
    assert.equal(result.allowed, false, `${name} must be automation-only`);
    assert.match(result.reason, /automatically/i);
  }
});

test('bots below the target role refuse the assignment', () => {
  const director = tierForRoleName('Directors');
  const result = canManageRole(
    { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
    { targetTier: tierForRoleName('Moderator'), targetPosition: 55, botHighestPosition: 52 }
  );
  assert.equal(result.allowed, false);
  assert.match(result.reason, /bot role/i);
});

test('moderation never reaches Founder or equal tiers', () => {
  const moderator = tierForRoleName('Moderator');
  assert.equal(canModerateMember(moderator, tierForRoleName('Guest')), true);
  assert.equal(canModerateMember(moderator, tierForRoleName('Moderator')), false);
  assert.equal(canModerateMember(moderator, tierForRoleName('Head Moderator')), false);
  assert.equal(canModerateMember(moderator, tierForRoleName('Founder')), false);
  assert.equal(canModerateMember(tierForRoleName('Event Team'), tierForRoleName('Guest')), false);
});

test('highest tier wins when a member holds several roles', () => {
  assert.equal(highestTierForRoleNames(['Player', 'Support Team', 'Management']).name, 'Management');
  assert.equal(highestTierForRoleNames(['Guest', 'Update Notifications']).name, 'Guest');
});

test('the hierarchy description lists every tier in order', () => {
  const description = describeHierarchy();
  for (const name of EXPECTED_ORDER) assert.ok(description.includes(name), name);
  assert.ok(ROLE_ALIASES.Member === 'loftlife-member');
});
