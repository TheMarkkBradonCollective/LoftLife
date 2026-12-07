import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTOMATION_ROLE_NAMES,
  NOTIFICATION_ROLE_NAMES,
  OBSOLETE_ROLES,
  ROLE_ALIASES,
  ROLE_DEPARTMENTS,
  ROLE_TIERS,
  SELF_ASSIGNABLE_ROLES,
  SUPPLEMENTAL_ROLE_SPECS,
  canManageRole,
  canManageRolesAsTier,
  canModerateAsTier,
  canModerateMember,
  canSelfAssignRole,
  describeHierarchy,
  describeHierarchyBySection,
  highestTierForRoleNames,
  orderedRoleIds,
  permissionsForTier,
  planRoleReconciliation,
  positionPayload,
  supplementalForRoleName,
  tierForRoleName,
} from '../lib/roles.mjs';

const role = (id, name, position, permissions = 0n) => ({ id, name, position, permissions });
const color = (hex) => Number.parseInt(hex, 16);

/** The requested catalogue, in the requested order, with the requested shade. */
const EXPECTED = [
  ['Executive Leadership', 'Founder', 'FF4FA3'],
  ['Executive Leadership', 'Co-Founder', 'F956AD'],
  ['Executive Leadership', 'Executive Director', 'F35FB7'],
  ['Executive Leadership', 'Director', 'ED69C1'],
  ['Executive Leadership', 'Assistant Director', 'E772CB'],
  ['Development Team', 'Head Developer', 'E17BD2'],
  ['Development Team', 'Lead Developer', 'D985D9'],
  ['Development Team', 'Senior Developer', 'D08DDF'],
  ['Development Team', 'Developer', 'C794E4'],
  ['Development Team', 'Junior Developer', 'BE9AE8'],
  ['Development Team', 'Frontend Developer', 'B69FEB'],
  ['Development Team', 'Backend Developer', 'ADA3ED'],
  ['Development Team', 'Game Systems Developer', 'A5A5EF'],
  ['Development Team', 'UI/UX Designer', '9CA7F0'],
  ['Development Team', '3D Artist', '94A9F1'],
  ['Development Team', 'Technical Artist', '8BAEF2'],
  ['Development Team', 'QA Lead', '83B1F2'],
  ['Development Team', 'QA Tester', '7BB5F2'],
  ['Administration', 'Head Administrator', '75B5F2'],
  ['Administration', 'Assistant Head Administrator', '6FB4F1'],
  ['Administration', 'Senior Administrator', '69B2F0'],
  ['Administration', 'Administrator', '63B0EF'],
  ['Administration', 'Junior Administrator', '5DAEED'],
  ['Moderation', 'Head Moderator', '59ABEB'],
  ['Moderation', 'Senior Moderator', '55A7E9'],
  ['Moderation', 'Moderator', '51A3E7'],
  ['Moderation', 'Trial Moderator', '4E9FE5'],
  ['Support Team', 'Head of Support', '4B9BE3'],
  ['Support Team', 'Assistant Head of Support', '4897E1'],
  ['Support Team', 'Senior Support', '4593DF'],
  ['Support Team', 'Support Agent', '428FDD'],
  ['Support Team', 'Trial Support', '408BDB'],
  ['Community & Operations', 'Community Manager', '3E87D8'],
  ['Community & Operations', 'Events Manager', '3C83D5'],
  ['Community & Operations', 'Event Team', '3A7FD2'],
  ['Community & Operations', 'Content Creator', '397BCF'],
  ['Community & Operations', 'Partnership Manager', '3977CC'],
  ['Community Members', 'Verified Member', '3873C9'],
  ['Community Members', 'LoftLife Member', '386FC6'],
  ['Community Members', 'Player', '396BC2'],
  ['Community Members', 'Guest', '64748B'],
];

const DEPARTMENT_LABELS = {
  'Executive Leadership': 'executive',
  'Development Team': 'development',
  Administration: 'administration',
  Moderation: 'moderation',
  'Support Team': 'support',
  'Community & Operations': 'community-ops',
  'Community Members': 'community',
};

test('the hierarchy is exactly the 41 requested roles, in the requested order', () => {
  assert.equal(ROLE_TIERS.length, 41);
  assert.deepEqual(
    ROLE_TIERS.map((tier) => tier.name),
    EXPECTED.map(([, name]) => name)
  );
  const ranks = ROLE_TIERS.map((tier) => tier.rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => b - a), 'ranks descend');
  assert.equal(new Set(ranks).size, 41, 'ranks are unique');
  assert.equal(Math.max(...ranks), 41);
  assert.equal(Math.min(...ranks), 1);
});

test('the seven departments hold the requested roles in order', () => {
  assert.deepEqual(
    ROLE_DEPARTMENTS.map((department) => department.label),
    ['Executive Leadership', 'Development Team', 'Administration', 'Moderation', 'Support Team', 'Community & Operations', 'Community Members']
  );
  for (const [label, name] of EXPECTED) {
    const tier = tierForRoleName(name);
    assert.equal(tier.department, DEPARTMENT_LABELS[label], `${name} department`);
  }
  const counts = ROLE_DEPARTMENTS.map(
    (department) => ROLE_TIERS.filter((tier) => tier.department === department.key).length
  );
  assert.deepEqual(counts, [5, 13, 5, 4, 5, 5, 4]);
});

test('every role carries its exact requested colour', () => {
  for (const [, name, hex] of EXPECTED) {
    const tier = tierForRoleName(name);
    assert.equal(tier.color, color(hex), `${name} must be #${hex}`);
    assert.ok(tier.color >= 0x000000 && tier.color <= 0xffffff, `${name} is a valid colour`);
  }
});

test('the palette reads as one pink → purple → blue gradient', () => {
  const colors = ROLE_TIERS.map((tier) => tier.color);
  assert.equal(new Set(colors).size, 41, 'no two roles share a shade');
  const red = (value) => (value >> 16) & 0xff;
  const green = (value) => (value >> 8) & 0xff;
  const blue = (value) => value & 0xff;
  const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

  assert.equal(red(colors[0]), 0xff, 'Founder is the most pink');
  assert.ok(average(colors.slice(0, 5).map(red)) > average(colors.slice(18, 23).map(red)));
  assert.ok(average(colors.slice(18, 23).map(red)) > average(colors.slice(38, 40).map(red)));
  assert.ok(average(colors.slice(0, 5).map(blue)) < average(colors.slice(18, 23).map(blue)));
  assert.ok(
    average(colors.slice(0, 5).map(blue)) < average(colors.slice(38, 40).map(blue)),
    'community is bluer than leadership'
  );
  assert.ok(average(colors.slice(0, 5).map(green)) < average(colors.slice(18, 23).map(green)));
  // Guest is the neutral slate at the foot of the ladder, not a gradient stop.
  assert.equal(colors[40], 0x64748b);
});

test('only Founder receives unrestricted Administrator', () => {
  for (const tier of ROLE_TIERS) {
    const hasAdmin = permissionsForTier(tier).includes('Administrator');
    assert.equal(hasAdmin, tier.name === 'Founder', `${tier.name} Administrator mismatch`);
    assert.equal(permissionsForTier(tier).includes('ManageGuild'), tier.key === 'co-founder', `${tier.name} ManageGuild`);
  }
});

test('leadership is scoped, administration is not Founder-level, community has nothing', () => {
  assert.deepEqual(permissionsForTier('Co-Founder'), [
    'ManageGuild',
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
  assert.deepEqual(permissionsForTier('Assistant Director'), [
    'ManageChannels',
    'ManageMessages',
    'ModerateMembers',
    'ManageThreads',
    'ManageEvents',
    'ViewAuditLog',
  ]);

  const headAdmin = permissionsForTier('Head Administrator');
  assert.ok(!headAdmin.includes('Administrator'), 'never Founder-level access');
  assert.ok(!headAdmin.includes('ManageGuild'), 'cannot change server settings');
  assert.ok(!headAdmin.includes('ManageRoles'), 'role grants stay with executive leadership');
  assert.ok(headAdmin.includes('BanMembers'));
  assert.ok(headAdmin.includes('ViewAuditLog'));

  assert.deepEqual(permissionsForTier('Junior Administrator'), ['ManageMessages', 'ModerateMembers', 'ManageThreads']);
  assert.deepEqual(permissionsForTier('Trial Moderator'), ['ManageMessages', 'ModerateMembers', 'ManageThreads']);
  assert.deepEqual(permissionsForTier('Support Agent'), []);
  assert.deepEqual(permissionsForTier('Community Manager'), ['ManageEvents', 'ManageThreads']);
  for (const name of ['Event Team', 'Content Creator', 'Partnership Manager', 'Verified Member', 'LoftLife Member', 'Player', 'Guest']) {
    assert.deepEqual(permissionsForTier(name), [], `${name} must carry no permissions`);
  }
});

test('development receives technical access only, never moderation or bans', () => {
  assert.deepEqual(permissionsForTier('Head Developer'), [
    'ManageChannels',
    'ManageThreads',
    'ManageWebhooks',
    'ViewAuditLog',
  ]);
  for (const tier of ROLE_TIERS.filter((item) => item.department === 'development')) {
    const bits = permissionsForTier(tier);
    for (const forbidden of ['Administrator', 'KickMembers', 'BanMembers', 'ModerateMembers', 'ManageRoles', 'ManageGuild']) {
      assert.ok(!bits.includes(forbidden), `${tier.name} must not have ${forbidden}`);
    }
    assert.equal(canModerateAsTier(tier), false, `${tier.name} cannot moderate`);
    assert.equal(canManageRolesAsTier(tier), false, `${tier.name} cannot assign roles`);
  }
  assert.equal(canModerateAsTier(tierForRoleName('Head Developer')), false);
  assert.equal(canModerateAsTier(tierForRoleName('Trial Moderator')), true);
  assert.equal(canModerateAsTier(tierForRoleName('Support Agent')), false);
});

test('legacy names resolve onto the new canonical roles', () => {
  assert.equal(tierForRoleName('Founders').key, 'founder');
  assert.equal(tierForRoleName('Directors').key, 'director');
  assert.equal(tierForRoleName('Director').key, 'director');
  assert.equal(tierForRoleName('Management').key, 'executive-director');
  assert.equal(tierForRoleName('Administrators').key, 'administrator');
  assert.equal(tierForRoleName('Administrator').key, 'administrator');
  assert.equal(tierForRoleName('Moderators').key, 'moderator');
  assert.equal(tierForRoleName('Support Team').key, 'support-agent');
  assert.equal(tierForRoleName('Support').key, 'support-agent');
  assert.equal(tierForRoleName('Member').key, 'loftlife-member');
  assert.equal(tierForRoleName('Events').key, 'event-team');
  assert.equal(tierForRoleName('Head Administrator').key, 'head-administrator');
  assert.equal(tierForRoleName('Not a LoftLife role'), null);
  assert.equal(tierForRoleName('City Creator'), null);
  assert.equal(supplementalForRoleName('City Creator').key, 'city-creator');
});

test('notification roles are the only self-assignable roles; City Creator is machine-only', () => {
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
  assert.deepEqual(
    SUPPLEMENTAL_ROLE_SPECS.map((spec) => spec.name),
    ['City Creator', 'Event Notifications', 'Update Notifications'],
    'the working roles never join the 41-role ladder'
  );
});

test('a fresh server plans all 41 roles and no blockers', () => {
  const plan = planRoleReconciliation([role('1', '@everyone', 0)], 60);
  assert.equal(plan.creates.length, 41);
  assert.deepEqual(plan.creates.map((tier) => tier.name), EXPECTED.map(([, name]) => name));
  assert.equal(plan.blockers.length, 0);
  assert.equal(plan.positioningBlocked, false);
  assert.ok(plan.highestAssignablePosition > 0);
});

test('a bot role with no room creates roles and asks to be raised instead of failing', () => {
  const plan = planRoleReconciliation([role('1', '@everyone', 0)], 10);
  assert.equal(plan.blockers.length, 0, 'roles are still created');
  assert.equal(plan.positioningBlocked, true);
  assert.match(plan.warnings.join(' '), /drag the LoftLife bot role/i);
});

test('aliases are renamed in place instead of duplicated', () => {
  const roles = [
    role('10', 'Founders', 30),
    role('11', 'Directors', 29),
    role('12', 'Management', 28),
    role('13', 'Administrators', 27),
    role('14', 'Moderators', 26),
    role('15', 'Support Team', 25),
    role('16', 'Member', 24),
  ];
  const plan = planRoleReconciliation(roles, 60);
  assert.deepEqual(
    plan.renames.map((rename) => `${rename.from}->${rename.to}`).sort(),
    [
      'Founders->Founder',
      'Directors->Director',
      'Management->Executive Director',
      'Administrators->Administrator',
      'Moderators->Moderator',
      'Support Team->Support Agent',
      'Member->LoftLife Member',
    ].sort()
  );
  assert.equal(plan.obsolete.length, 0, 'no duplicate roles are left behind');
  assert.equal(plan.creates.length, 34, 'only genuinely missing tiers are created');
});

test('a duplicate alias is migrated and retired when both names exist', () => {
  const roles = [role('20', 'Founder', 30), role('21', 'Moderator', 29), role('22', 'Moderators', 28)];
  const plan = planRoleReconciliation(roles, 60);
  assert.equal(plan.renames.length, 0);
  assert.equal(plan.obsolete.length, 1);
  assert.equal(plan.obsolete[0].from, 'Moderators');
  assert.equal(plan.obsolete[0].into, 'moderator');
  assert.equal(plan.obsolete[0].deleteAfterMigration, true);
  const order = orderedRoleIds(plan, { resolvedRoles: { founder: '20', moderator: '21' } });
  assert.equal(order[0], '20');
  assert.ok(!order.includes('22'), 'retired duplicates are not positioned');
});

test('obsolete roles fold into their replacements', () => {
  const roles = [
    role('30', 'LoftLife Administration', 40),
    role('31', 'Head Admin', 39),
    role('32', 'Game Nights', 38),
    role('33', 'Development Updates', 37),
    role('34', 'Creator Community', 36),
  ];
  const plan = planRoleReconciliation(roles, 60);
  assert.deepEqual(
    plan.obsolete.map((item) => `${item.from}->${item.into}`),
    [
      'LoftLife Administration->executive-director',
      'Head Admin->head-administrator',
      'Game Nights->event-notifications',
      'Development Updates->update-notifications',
      'Creator Community->null',
    ]
  );
  assert.deepEqual(Object.keys(OBSOLETE_ROLES).sort(), [
    'Creator Community',
    'Development Updates',
    'Game Nights',
    'Head Admin',
    'LoftLife Administration',
  ]);
});

test('integration-managed obsolete roles are never scheduled for deletion', () => {
  const plan = planRoleReconciliation(
    [{ id: '40', name: 'LoftLife Administration', position: 10, managed: true }],
    60
  );
  assert.equal(plan.obsolete[0].deleteAfterMigration, false);
});

test('the bot role below everything is a blocker', () => {
  const plan = planRoleReconciliation([role('1', '@everyone', 0)], 1);
  assert.ok(plan.blockers.length > 0);
  assert.match(plan.blockers.join(' '), /at the bottom of the role list/);
});

test('positions descend from just below the bot role', () => {
  const plan = planRoleReconciliation([], 100);
  const ids = ROLE_TIERS.map((tier) => tier.key);
  const payload = positionPayload(ids, plan.highestAssignablePosition);
  assert.equal(payload[0].position, 99);
  assert.equal(payload.at(-1).position, 99 - ids.length + 1);
  assert.equal(payload.at(-1).position, 59);
});

test('Founder can only be managed by the owner or another Founder', () => {
  const founder = tierForRoleName('Founder');
  const director = tierForRoleName('Director');
  assert.equal(
    canManageRole(
      { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
      { targetTier: founder, targetName: 'Founder', targetPosition: 80, botHighestPosition: 100 }
    ).allowed,
    false
  );
  assert.equal(
    canManageRole(
      { actorTiers: director, actorIsOwner: true, actorHighestPosition: 90 },
      { targetTier: founder, targetName: 'Founder', targetPosition: 80, botHighestPosition: 100 }
    ).allowed,
    true
  );
});

test('only executive leadership may assign hierarchy roles', () => {
  const director = tierForRoleName('Director');
  assert.equal(
    canManageRole(
      { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
      {
        targetTier: tierForRoleName('Administrator'),
        targetName: 'Administrator',
        targetPosition: 70,
        botHighestPosition: 100,
      }
    ).allowed,
    true,
    'Directors appoint administrators'
  );
  assert.equal(
    canManageRole(
      { actorTiers: tierForRoleName('Head Administrator'), actorIsOwner: false, actorHighestPosition: 80 },
      {
        targetTier: tierForRoleName('Moderator'),
        targetName: 'Moderator',
        targetPosition: 60,
        botHighestPosition: 100,
      }
    ).allowed,
    false,
    'Head Administrator cannot assign roles'
  );
  assert.equal(
    canManageRole(
      { actorTiers: tierForRoleName('Head Developer'), actorIsOwner: false, actorHighestPosition: 85 },
      {
        targetTier: tierForRoleName('Junior Administrator'),
        targetName: 'Junior Administrator',
        targetPosition: 60,
        botHighestPosition: 100,
      }
    ).allowed,
    false,
    'developers cannot assign staff roles'
  );
});

test('staff can only assign strictly lower tiers', () => {
  const assistant = tierForRoleName('Assistant Director');
  assert.equal(
    canManageRole(
      { actorTiers: assistant, actorIsOwner: false, actorHighestPosition: 90 },
      {
        targetTier: tierForRoleName('Assistant Director'),
        targetName: 'Assistant Director',
        targetPosition: 80,
        botHighestPosition: 100,
      }
    ).allowed,
    false,
    'peers cannot be edited'
  );
  assert.equal(
    canManageRole(
      { actorTiers: assistant, actorIsOwner: false, actorHighestPosition: 70 },
      {
        targetTier: tierForRoleName('Head Moderator'),
        targetName: 'Head Moderator',
        targetPosition: 80,
        botHighestPosition: 100,
      }
    ).allowed,
    false,
    'position must be below the actor'
  );
});

test('automation-only roles cannot be handed out by staff', () => {
  const director = tierForRoleName('Director');
  for (const name of ['City Creator', 'Verified Member', 'LoftLife Member', 'Player', 'Guest']) {
    const result = canManageRole(
      { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
      { targetTier: tierForRoleName(name), targetName: name, targetPosition: 10, botHighestPosition: 100 }
    );
    assert.equal(result.allowed, false, `${name} must be automation-only`);
    assert.match(result.reason, /automatically/i);
  }
});

test('bots below the target role refuse the assignment', () => {
  const director = tierForRoleName('Director');
  const result = canManageRole(
    { actorTiers: director, actorIsOwner: false, actorHighestPosition: 90 },
    {
      targetTier: tierForRoleName('Moderator'),
      targetName: 'Moderator',
      targetPosition: 55,
      botHighestPosition: 52,
    }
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
  assert.equal(canModerateMember(tierForRoleName('Head Administrator'), tierForRoleName('Moderator')), true);
  assert.equal(canModerateMember(tierForRoleName('Event Team'), tierForRoleName('Guest')), false);
  assert.equal(canModerateMember(tierForRoleName('Community Manager'), tierForRoleName('Guest')), false);
  assert.equal(canModerateMember(tierForRoleName('Support Agent'), tierForRoleName('Guest')), false);
  assert.equal(canModerateMember(tierForRoleName('Developer'), tierForRoleName('Guest')), false);
});

test('highest tier wins when a member holds several roles', () => {
  assert.equal(highestTierForRoleNames(['Player', 'Support Agent', 'Director']).name, 'Director');
  assert.equal(highestTierForRoleNames(['Guest', 'Update Notifications']).name, 'Guest');
  assert.equal(highestTierForRoleNames(['Frontend Developer', 'QA Tester']).name, 'Frontend Developer');
});

test('the hierarchy description lists every role and department', () => {
  const description = describeHierarchy();
  for (const [, name] of EXPECTED) assert.ok(description.includes(name), name);
  assert.ok(ROLE_ALIASES.Member === 'loftlife-member');
  const bySection = describeHierarchyBySection();
  for (const department of ROLE_DEPARTMENTS) assert.ok(bySection.includes(department.label));
  assert.ok(bySection.includes('**Head of Support**'));
});
