import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ROLE_TIERS,
  ROLE_ALIASES,
  REDUNDANT_ROLES,
  canManageRole,
  canModerateMember,
  highestTierForRoleNames,
  orderedRoleIds,
  planRoleReconciliation,
  positionPayload,
  tierForRoleName,
} from '../lib/roles.mjs';

const role = (id, name, position, permissions = 0n) => ({ id, name, position, permissions });

test('canonical hierarchy is exactly the requested seven tiers, highest first', () => {
  assert.deepEqual(
    ROLE_TIERS.map((tier) => tier.name),
    ['Founder', 'Director', 'Management', 'Administrator', 'Moderator', 'Support', 'Member']
  );
  assert.deepEqual(
    ROLE_TIERS.map((tier) => tier.rank),
    [7, 6, 5, 4, 3, 2, 1]
  );
});

test('legacy plural names resolve to their canonical tier', () => {
  assert.equal(tierForRoleName('Founders').key, 'founder');
  assert.equal(tierForRoleName('Directors').key, 'director');
  assert.equal(tierForRoleName('Administrators').key, 'administrator');
  assert.equal(tierForRoleName('Moderators').key, 'moderator');
  assert.equal(tierForRoleName('Support Team').key, 'support');
  assert.equal(tierForRoleName('LoftLife Member').key, 'member');
  assert.equal(tierForRoleName('Head Administrator'), null);
  assert.equal(tierForRoleName('Event Team'), null);
});

test('a fresh server plans all seven tiers and no blockers', () => {
  const plan = planRoleReconciliation([role('1', '@everyone', 0)], 40);
  assert.equal(plan.creates.length, 7);
  assert.deepEqual(plan.creates.map((tier) => tier.name), ROLE_TIERS.map((tier) => tier.name));
  assert.equal(plan.blockers.length, 0);
  assert.ok(plan.highestAssignablePosition > 0);
});

test('aliases are renamed in place instead of duplicated', () => {
  const roles = [
    role('10', 'Founder', 30),
    role('11', 'Directors', 29),
    role('12', 'Management', 28),
    role('13', 'Administrators', 27),
    role('14', 'Moderators', 26),
    role('15', 'Support Team', 25),
    role('16', 'LoftLife Member', 24),
  ];
  const plan = planRoleReconciliation(roles, 40);
  assert.deepEqual(
    plan.renames.map((rename) => `${rename.from}->${rename.to}`),
    [
      'Directors->Director',
      'Administrators->Administrator',
      'Moderators->Moderator',
      'Support Team->Support',
      'LoftLife Member->Member',
    ]
  );
  assert.equal(plan.creates.length, 0, 'no duplicate canonical roles are created');
  assert.equal(plan.leftovers.length, 0);
});

test('when both canonical and alias roles exist the alias is parked below the ladder', () => {
  const roles = [
    role('20', 'Founder', 30),
    role('21', 'Moderator', 29),
    role('22', 'Moderators', 28),
  ];
  const plan = planRoleReconciliation(roles, 40);
  assert.equal(plan.renames.length, 0);
  assert.equal(plan.leftovers.length, 1);
  assert.equal(plan.leftovers[0].role.name, 'Moderators');
  const order = orderedRoleIds(plan, { resolvedRoles: { founder: '20', moderator: '21' } });
  assert.equal(order[0], '20');
  assert.equal(order.at(-1), '22', 'duplicate alias sits at the bottom');
});

test('redundant head roles are folded into their canonical tier', () => {
  const roles = [
    role('30', 'Founder', 40),
    role('31', 'Head Administrator', 39),
    role('32', 'Administrator', 38),
    role('33', 'Head Moderator', 37),
    role('34', 'Moderator', 36),
  ];
  const plan = planRoleReconciliation(roles, 50);
  assert.deepEqual(
    plan.fold.map((item) => `${item.from}->${item.into}`),
    ['Head Administrator->administrator', 'Head Moderator->moderator']
  );
  assert.ok(plan.fold.every((item) => !item.skip));
  assert.deepEqual(Object.keys(REDUNDANT_ROLES).sort(), ['Head Administrator', 'Head Moderator']);
});

test('a redundant role with real permissions is left alone', () => {
  const roles = [role('40', 'Head Administrator', 30, 0x8n)];
  const plan = planRoleReconciliation(roles, 50);
  assert.equal(plan.fold[0].skip, true);
  assert.match(plan.fold[0].reason, /permissions/);
});

test('the bot role must sit above the ladder', () => {
  const plan = planRoleReconciliation([role('1', '@everyone', 0)], 4);
  assert.ok(plan.blockers.length > 0);
  assert.match(plan.blockers[0], /too low|below/);
});

test('positions descend from just below the bot role', () => {
  const plan = planRoleReconciliation([], 100);
  const ids = ROLE_TIERS.map((tier) => tier.key);
  const payload = positionPayload(ids, plan.highestAssignablePosition);
  assert.equal(payload[0].position, 99);
  assert.equal(payload[1].position, 98);
  assert.equal(payload.at(-1).position, 99 - ids.length + 1);
});

test('Founder can only be managed by the owner or another Founder', () => {
  const founder = tierForRoleName('Founder');
  const director = tierForRoleName('Director');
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

test('staff can only manage strictly lower tiers', () => {
  const admin = tierForRoleName('Administrator');
  const mod = tierForRoleName('Moderator');
  const ok = canManageRole(
    { actorTiers: admin, actorIsOwner: false, actorHighestPosition: 60 },
    { targetTier: mod, targetPosition: 50, botHighestPosition: 90 }
  );
  assert.equal(ok.allowed, true);
  const peer = canManageRole(
    { actorTiers: admin, actorIsOwner: false, actorHighestPosition: 60 },
    { targetTier: admin, targetPosition: 50, botHighestPosition: 90 }
  );
  assert.equal(peer.allowed, false);
});

test('bots below the target role refuse the assignment', () => {
  const admin = tierForRoleName('Administrator');
  const mod = tierForRoleName('Moderator');
  const result = canManageRole(
    { actorTiers: admin, actorIsOwner: false, actorHighestPosition: 60 },
    { targetTier: mod, targetPosition: 55, botHighestPosition: 52 }
  );
  assert.equal(result.allowed, false);
  assert.match(result.reason, /bot role/i);
});

test('moderation never reaches Founder or equal tiers', () => {
  const moderator = tierForRoleName('Moderator');
  assert.equal(canModerateMember(moderator, tierForRoleName('Member')), true);
  assert.equal(canModerateMember(moderator, tierForRoleName('Moderator')), false);
  assert.equal(canModerateMember(moderator, tierForRoleName('Founder')), false);
});

test('highest tier wins when a member holds several', () => {
  assert.equal(highestTierForRoleNames(['Member', 'Support', 'Management']).name, 'Management');
});
