import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASSIGNABLE_TARGETS,
  OBSOLETE_ROLES,
  ROLE_ALIASES,
  ROLE_COLORS,
  ROLE_PREFIX,
  ROLE_TIERS,
  TIER_BY_KEY,
  assignableTargetKeys,
  canManageRole,
  canModerateMember,
  describeHierarchy,
  highestTierForRoleNames,
  normalizeRoleName,
  orderedRoleIds,
  permissionsForTier,
  planRoleReconciliation,
  positionPayload,
  tierForRoleName,
} from '../lib/roles.mjs';

const NAMES = [
  'LoftLife | Founder',
  'LoftLife | Director',
  'LoftLife | Management',
  'LoftLife | Administrator',
  'LoftLife | Moderator',
  'LoftLife | Support',
  'LoftLife | City Creator',
  'LoftLife | Member',
];

test('the official hierarchy is exactly eight prefixed roles in order', () => {
  assert.equal(ROLE_TIERS.length, 8);
  assert.deepEqual(
    ROLE_TIERS.map((tier) => tier.name),
    NAMES
  );
  ROLE_TIERS.forEach((tier, index) => {
    assert.equal(tier.rank, 8 - index, `${tier.name} rank`);
    assert.ok(tier.name.startsWith(ROLE_PREFIX), `${tier.name} carries the prefix`);
  });
});

test('no role duplicates the prefix and names normalize to one canonical form', () => {
  for (const name of NAMES) {
    assert.equal(normalizeRoleName(name), name.slice(ROLE_PREFIX.length));
    assert.equal(normalizeRoleName(`LoftLife | ${name}`), name.slice(ROLE_PREFIX.length));
    assert.ok(!name.includes('LoftLife | LoftLife'));
  }
  assert.equal(tierForRoleName('LoftLife | LoftLife | Founder'), TIER_BY_KEY.founder);
});

test('every role has its own colour from the shared palette', () => {
  const colours = new Set(ROLE_TIERS.map((tier) => tier.color));
  assert.equal(colours.size, 8, 'no role reuses another colour');
  for (const tier of ROLE_TIERS) {
    assert.equal(tier.color, Number.parseInt(ROLE_COLORS[tier.key], 16));
  }
  assert.equal(TIER_BY_KEY.founder.color, 0xff4fa3);
  assert.equal(TIER_BY_KEY.member.color, 0x386fc6);
});

test('only Founder carries Administrator', () => {
  for (const tier of ROLE_TIERS) {
    const hasAdmin = tier.permissions.includes('Administrator');
    assert.equal(hasAdmin, tier.key === 'founder', `${tier.name} Administrator bit`);
  }
});

test('permissions follow the least-privilege policy', () => {
  assert.deepEqual(permissionsForTier('director'), [
    'ManageRoles',
    'ManageChannels',
    'ManageMessages',
    'ModerateMembers',
    'KickMembers',
    'BanMembers',
    'ManageThreads',
    'ManageEvents',
    'ManageWebhooks',
    'ViewAuditLog',
    'MentionEveryone',
  ]);
  assert.deepEqual(permissionsForTier('management'), [
    'ManageRoles',
    'ManageChannels',
    'ManageMessages',
    'ModerateMembers',
    'KickMembers',
    'ManageThreads',
    'ManageEvents',
    'ViewAuditLog',
  ]);
  assert.deepEqual(permissionsForTier('moderator'), [
    'ManageMessages',
    'ModerateMembers',
    'ManageThreads',
  ]);
  assert.deepEqual(permissionsForTier('support'), ['ManageThreads']);
  assert.deepEqual(permissionsForTier('city-creator'), []);
  assert.deepEqual(permissionsForTier('member'), []);

  for (const key of ['moderator', 'support', 'city-creator', 'member']) {
    assert.ok(!permissionsForTier(key).includes('KickMembers'), `${key} cannot kick`);
    assert.ok(!permissionsForTier(key).includes('BanMembers'), `${key} cannot ban`);
    assert.ok(!permissionsForTier(key).includes('ManageRoles'), `${key} cannot assign roles`);
  }
});

test('legacy ladder names resolve onto the eight official roles', () => {
  assert.equal(tierForRoleName('Co-Founder').key, 'director');
  assert.equal(tierForRoleName('Executive Director').key, 'director');
  assert.equal(tierForRoleName('Head Administrator').key, 'administrator');
  assert.equal(tierForRoleName('Junior Administrator').key, 'administrator');
  assert.equal(tierForRoleName('Head Moderator').key, 'moderator');
  assert.equal(tierForRoleName('Trial Moderator').key, 'moderator');
  assert.equal(tierForRoleName('Head of Support').key, 'support');
  assert.equal(tierForRoleName('Developer').key, 'support');
  assert.equal(tierForRoleName('Verified Member').key, 'member');
  assert.equal(tierForRoleName('Guest').key, 'member');
  assert.equal(tierForRoleName('City Creators').key, 'city-creator');
  assert.equal(tierForRoleName('Moderators').key, 'moderator');
  assert.equal(tierForRoleName('Support Team').key, 'support');
  assert.equal(tierForRoleName('Not A Role'), null);
  assert.ok(Object.keys(ROLE_ALIASES).length >= 40, 'every old ladder name is mapped');
});

test('highest tier is picked from a role collection', () => {
  const tier = highestTierForRoleNames(['LoftLife | Member', 'LoftLife | Support', 'LoftLife | Director']);
  assert.equal(tier.key, 'director');
  assert.equal(highestTierForRoleNames(['nothing']), null);
});

test('a fresh server creates the eight roles and needs no renames', () => {
  const plan = planRoleReconciliation([], 20);
  assert.equal(plan.creates.length, 8);
  assert.deepEqual(plan.creates.map((tier) => tier.name), NAMES);
  assert.deepEqual(plan.renames, []);
  assert.equal(plan.blockers.length, 0);
  assert.equal(plan.positioningBlocked, false);
  assert.equal(plan.highestAssignablePosition, 19);
});

test('legacy roles are renamed in place, not duplicated', () => {
  const plan = planRoleReconciliation(
    [
      { id: '1', name: 'Founders', position: 9 },
      { id: '2', name: 'Moderators', position: 8 },
      { id: '3', name: 'Support Agent', position: 7 },
      { id: '4', name: 'Member', position: 6 },
      { id: '5', name: 'Verified Member', position: 5 },
    ],
    20
  );
  assert.deepEqual(
    plan.renames.map((entry) => `${entry.from} → ${entry.to}`),
    [
      'Founders → LoftLife | Founder',
      'Moderators → LoftLife | Moderator',
      'Support Agent → LoftLife | Support',
      'Member → LoftLife | Member',
    ]
  );
  // The leftover Verified Member is a duplicate of Member and is retired.
  assert.equal(plan.obsolete.length, 1);
  assert.equal(plan.obsolete[0].from, 'Verified Member');
  assert.equal(plan.obsolete[0].into, 'member');
  assert.equal(plan.creates.length, 4);
});

test('the previous 41-role ladder collapses without leaving orphan roles', () => {
  const legacyNames = [
    'Founder',
    'Co-Founder',
    'Executive Director',
    'Director',
    'Assistant Director',
    'Head Developer',
    'Lead Developer',
    'Senior Developer',
    'Developer',
    'Junior Developer',
    'Frontend Developer',
    'Backend Developer',
    'Game Systems Developer',
    'UI/UX Designer',
    '3D Artist',
    'Technical Artist',
    'QA Lead',
    'QA Tester',
    'Head Administrator',
    'Assistant Head Administrator',
    'Senior Administrator',
    'Administrator',
    'Junior Administrator',
    'Head Moderator',
    'Senior Moderator',
    'Moderator',
    'Trial Moderator',
    'Head of Support',
    'Assistant Head of Support',
    'Senior Support',
    'Support Agent',
    'Trial Support',
    'Community Manager',
    'Events Manager',
    'Event Team',
    'Content Creator',
    'Partnership Manager',
    'Verified Member',
    'LoftLife Member',
    'Player',
    'Guest',
    'City Creator',
    'Event Notifications',
    'Update Notifications',
  ];
  const roles = legacyNames.map((name, index) => ({ id: String(index + 1), name, position: 50 - index }));
  const plan = planRoleReconciliation(roles, 60);
  const canonicalNames = plan.canonical.map((entry) => entry.tier.name);
  assert.deepEqual(canonicalNames, NAMES);
  const deleted = plan.obsolete.map((entry) => entry.from);
  assert.ok(deleted.includes('Head Developer'));
  assert.ok(deleted.includes('Guest'));
  assert.ok(deleted.includes('Verified Member'));
  assert.ok(deleted.includes('Event Notifications'));
  const named = new Set([
    ...canonicalNames,
    ...deleted,
    ...plan.renames.map((entry) => entry.from),
  ]);
  for (const name of legacyNames) assert.ok(named.has(name), `${name} is accounted for`);
  assert.ok(plan.creates.length >= 0);
});

test('integration-managed legacy roles are retained, not deleted', () => {
  const plan = planRoleReconciliation(
    [
      { id: '1', name: 'LoftLife | Member', position: 2 },
      { id: '2', name: 'LoftLife | Support', position: 3 },
      { id: '3', name: 'Support Team', position: 4, managed: true },
    ],
    20
  );
  const managed = plan.obsolete.find((entry) => entry.from === 'Support Team');
  assert.ok(managed);
  assert.equal(managed.managed, true);
  assert.equal(managed.deleteAfterMigration, false);
});

test('Discord role order matches the hierarchy', () => {
  const plan = planRoleReconciliation([], 20);
  const ids = plan.canonical.map((entry, index) => `role-${index}`);
  const payload = positionPayload(ids, plan.highestAssignablePosition);
  assert.deepEqual(
    payload.map((entry) => entry.position),
    [19, 18, 17, 16, 15, 14, 13, 12]
  );
  assert.deepEqual(orderedRoleIds(plan, { resolvedRoles: Object.fromEntries(ROLE_TIERS.map((t, i) => [t.key, `id-${i}`])) }).length, 8);
});

test('a bot at the bottom is a blocker, a low bot is a warning', () => {
  const bottom = planRoleReconciliation([], 1);
  assert.equal(bottom.blockers.length, 1);
  assert.match(bottom.blockers[0], /bottom of the role list/i);

  const low = planRoleReconciliation([], 5);
  assert.equal(low.blockers.length, 0);
  assert.equal(low.positioningBlocked, true);
  assert.match(low.warnings.join(' '), /room for all 8/i);
});

test('role assignment is restricted to leadership and the appointment scope', () => {
  const base = { actorIsOwner: false, actorHighestPosition: 20, botHighestPosition: 19 };
  const target = (key) => ({
    targetTier: TIER_BY_KEY[key],
    targetName: TIER_BY_KEY[key].name,
    targetPosition: 5,
  });

  assert.equal(
    canManageRole({ ...base, actorTiers: TIER_BY_KEY.founder }, target('director')).allowed,
    true
  );
  assert.equal(
    canManageRole({ ...base, actorTiers: TIER_BY_KEY.director }, target('administrator')).allowed,
    true
  );
  assert.equal(
    canManageRole({ ...base, actorTiers: TIER_BY_KEY.management }, target('moderator')).allowed,
    true
  );
  assert.equal(
    canManageRole({ ...base, actorTiers: TIER_BY_KEY.management }, target('administrator')).allowed,
    false,
    'management cannot appoint administrators'
  );
  assert.equal(
    canManageRole({ ...base, actorTiers: TIER_BY_KEY.director }, target('director')).allowed,
    false,
    'no peer edits'
  );
  for (const key of ['administrator', 'moderator', 'support']) {
    assert.equal(
      canManageRole({ ...base, actorTiers: TIER_BY_KEY[key] }, target('moderator')).allowed,
      false,
      `${key} cannot appoint anyone`
    );
  }
  assert.equal(
    canManageRole({ ...base, actorTiers: TIER_BY_KEY.founder }, target('founder')).allowed,
    false,
    'Founder is owner-only'
  );
  for (const key of ['city-creator', 'member']) {
    assert.equal(
      canManageRole({ ...base, actorTiers: TIER_BY_KEY.founder }, target(key)).allowed,
      false,
      `${key} is automation-only`
    );
  }
  assert.equal(
    canManageRole({ ...base, actorTiers: TIER_BY_KEY.founder }, target('member')).reason.includes('automatically'),
    true
  );
  assert.equal(
    canManageRole(
      { ...base, actorIsOwner: true, actorTiers: null },
      target('moderator')
    ).allowed,
    true,
    'the server owner may assign'
  );
});

test('a manager cannot assign a role Discord places above them', () => {
  const result = canManageRole(
    { actorTiers: TIER_BY_KEY.director, actorIsOwner: false, actorHighestPosition: 3, botHighestPosition: 19 },
    { targetTier: TIER_BY_KEY.administrator, targetName: 'x', targetPosition: 5 }
  );
  assert.equal(result.allowed, false);
  assert.match(result.reason, /below that role/i);
});

test('moderation reach stops at your own tier and at Founder', () => {
  assert.equal(canModerateMember(TIER_BY_KEY.moderator, TIER_BY_KEY.member), true);
  assert.equal(canModerateMember(TIER_BY_KEY.moderator, TIER_BY_KEY.moderator), false);
  assert.equal(canModerateMember(TIER_BY_KEY.moderator, TIER_BY_KEY.administrator), false);
  assert.equal(canModerateMember(TIER_BY_KEY.administrator, TIER_BY_KEY.founder), false);
  assert.equal(canModerateMember(TIER_BY_KEY.support, TIER_BY_KEY.member), false);
});

test('the appointment scope is documented per tier', () => {
  assert.deepEqual(assignableTargetKeys('management'), ['moderator', 'support']);
  assert.deepEqual(ASSIGNABLE_TARGETS.director, ['management', 'administrator', 'moderator', 'support']);
  assert.deepEqual(ASSIGNABLE_TARGETS.founder, [
    'director',
    'management',
    'administrator',
    'moderator',
    'support',
  ]);
});

test('obsolete roles keep an explicit migration target', () => {
  for (const [name, spec] of Object.entries(OBSOLETE_ROLES)) {
    assert.ok(spec.reason, `${name} has a reason`);
    assert.ok(spec.into, `${name} has a replacement`);
  }
});

test('describeHierarchy prints the eight roles in order', () => {
  const text = describeHierarchy();
  const lines = text.split('\n');
  assert.equal(lines.length, 8);
  assert.equal(lines[0], '1. LoftLife | Founder');
  assert.equal(lines[7], '8. LoftLife | Member');
});
