/**
 * Unit tests for the single source of truth behind staff authority:
 * `shared/staff-permissions.mjs`. These assertions are the specification —
 * if a role gains a capability it does not own, or a boundary listed in the
 * administration brief disappears, these fail before any request is served.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ASSIGNABLE_ROLES,
  PERMISSIONS,
  PERMISSION_DEFINITIONS,
  ROLE_COLORS,
  ROLE_DEFINITIONS,
  ROLE_HIERARCHY,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
  canAssignRole,
  canModifyStaffAssignment,
  communityRoleFor,
  hasPermission,
  normalizeStaffRole,
  permissionsForRole,
  roleColor,
  roleDisplayName,
} from '../../shared/staff-permissions.mjs';
import { ROLE_COLORS as DISCORD_COLORS, ROLE_TIERS } from '../../discord-bot/lib/roles.mjs';

test('the eight roles appear in the exact required order', () => {
  assert.deepEqual(ROLE_HIERARCHY, [
    'founder', 'director', 'management', 'administrator', 'moderator', 'support', 'city_creator', 'member',
  ]);
  assert.deepEqual(ROLE_DEFINITIONS.map((role) => role.rank), [8, 7, 6, 5, 4, 3, 2, 1]);
});

test('role names carry exactly one LoftLife prefix', () => {
  for (const role of ROLE_DEFINITIONS) {
    assert.equal(role.name, `LoftLife | ${role.title}`);
    assert.equal(role.name.match(/LoftLife/gi)?.length, 1, role.name);
  }
  assert.equal(roleDisplayName('LoftLife | Moderator'), 'LoftLife | Moderator');
  assert.equal(roleDisplayName('loftlife moderator'), 'LoftLife | Moderator');
  assert.equal(roleDisplayName('LoftLife | LoftLife | Support'), 'LoftLife | Support');
});

test('every role has its own colour and the Discord ladder matches exactly', () => {
  const colors = Object.values(ROLE_COLORS);
  assert.equal(new Set(colors).size, colors.length, 'role colours must be unique');
  for (const tier of ROLE_TIERS) {
    const key = tier.key.replace(/-/g, '_');
    assert.equal(ROLE_COLORS[key], DISCORD_COLORS[tier.key], `${tier.key} colour drift`);
  }
  assert.equal(roleColor('founder'), 'FF4FA3');
  assert.equal(roleColor('unknown'), ROLE_COLORS.member);
});

test('permissions are explicit and only Founder holds every capability', () => {
  const all = PERMISSION_DEFINITIONS.map((entry) => entry.key);
  assert.deepEqual([...ROLE_PERMISSIONS.founder].sort(), [...all].sort());
  assert.equal(new Set(all).size, all.length, 'permission keys must be unique');
  for (const role of [...STAFF_ROLES.slice(1), 'city_creator', 'member']) {
    for (const permission of ROLE_PERMISSIONS[role]) {
      assert.ok(all.includes(permission), `${role} has unknown permission ${permission}`);
    }
  }
});

test('Support has support tools but no moderation, account, role or audit authority', () => {
  const support = permissionsForRole('support');
  assert.ok(support.includes(PERMISSIONS.ACCESS_SUPPORT_TOOLS));
  assert.ok(support.includes(PERMISSIONS.MANAGE_SUPPORT_REQUESTS));
  for (const forbidden of [
    PERMISSIONS.MODERATE_PLAYERS, PERMISSIONS.REVIEW_REPORTS, PERMISSIONS.REVIEW_APPEALS,
    PERMISSIONS.MANAGE_PLAYER_ACCOUNTS, PERMISSIONS.ASSIGN_ROLES,
    PERMISSIONS.VIEW_AUDIT_LOGS, PERMISSIONS.MANAGE_ECONOMY,
  ]) {
    assert.equal(hasPermission('support', forbidden), false, `support must not hold ${forbidden}`);
  }
});

test('Moderator, Administrator, Management and Director boundaries are deliberate', () => {
  assert.equal(hasPermission('moderator', PERMISSIONS.REVIEW_REPORTS), true);
  assert.equal(hasPermission('moderator', PERMISSIONS.MODERATE_PLAYERS), true);
  assert.equal(hasPermission('moderator', PERMISSIONS.ASSIGN_ROLES), false);
  assert.equal(hasPermission('moderator', PERMISSIONS.MANAGE_ROOM_PERMISSIONS), false);

  assert.equal(hasPermission('administrator', PERMISSIONS.MANAGE_ROOM_PERMISSIONS), true);
  assert.equal(hasPermission('administrator', PERMISSIONS.ASSIGN_ROLES), false);
  assert.equal(hasPermission('administrator', PERMISSIONS.MANAGE_ECONOMY), false);

  assert.equal(hasPermission('management', PERMISSIONS.ASSIGN_ROLES), true);
  assert.equal(hasPermission('management', PERMISSIONS.MANAGE_CITY_SETTINGS), false);
  assert.equal(hasPermission('management', PERMISSIONS.MANAGE_ECONOMY), false);

  assert.equal(hasPermission('director', PERMISSIONS.MANAGE_CITY_SETTINGS), true);
  assert.equal(hasPermission('director', PERMISSIONS.MANAGE_ECONOMY), true);
  assert.equal(hasPermission('director', PERMISSIONS.MANAGE_COMMUNITY_SETTINGS), true);
});

test('City Creator and Member carry no staff permission at all', () => {
  assert.deepEqual(permissionsForRole('city_creator'), []);
  assert.deepEqual(permissionsForRole('member'), []);
  assert.deepEqual(permissionsForRole('not-a-role'), []);
  assert.equal(communityRoleFor({ ownsApprovedCity: true }), 'city_creator');
  assert.equal(communityRoleFor({ ownsApprovedCity: false }), 'member');
  assert.equal(communityRoleFor({ staffRole: 'support', ownsApprovedCity: true }), 'support');
});

test('appointment rules: Founder protected, rank never widens authority', () => {
  assert.equal(canAssignRole('founder', 'director').allowed, true);
  assert.equal(canAssignRole('founder', 'founder').allowed, false);
  assert.equal(canAssignRole('director', 'management').allowed, true);
  assert.equal(canAssignRole('director', 'director').allowed, false);
  assert.equal(canAssignRole('management', 'support').allowed, true);
  assert.equal(canAssignRole('management', 'administrator').allowed, false);
  assert.equal(canAssignRole('administrator', 'moderator').allowed, false);
  assert.equal(canAssignRole('support', 'moderator').allowed, false);
  for (const automatic of ['city_creator', 'member']) {
    for (const actor of ROLE_HIERARCHY) {
      assert.equal(canAssignRole(actor, automatic).allowed, false, `${actor} must not assign ${automatic}`);
    }
  }
  assert.deepEqual([...ASSIGNABLE_ROLES], ['director', 'management', 'administrator', 'moderator', 'support']);
});

test('full appointment check blocks self changes, protected targets and cross-department scope', () => {
  const base = { actorUserId: 'usr_a', targetUserId: 'usr_b', actorRole: 'management', actorDepartments: ['community'] };
  assert.equal(canModifyStaffAssignment({ ...base, targetRole: null, nextRole: 'support', nextDepartments: ['community'] }).allowed, true);
  assert.equal(canModifyStaffAssignment({ ...base, targetUserId: 'usr_a', targetRole: null, nextRole: 'director', nextDepartments: ['community'] }).allowed, false);
  assert.equal(canModifyStaffAssignment({ ...base, targetRole: 'founder', nextRole: 'support' }).allowed, false);
  assert.equal(canModifyStaffAssignment({ ...base, targetRole: null, nextRole: 'administrator', nextDepartments: ['community'] }).allowed, false);
  assert.equal(canModifyStaffAssignment({ ...base, targetRole: null, nextRole: 'support', nextDepartments: ['finance'] }).allowed, false);
  assert.equal(canModifyStaffAssignment({ ...base, targetRole: null, nextRole: 'support', nextDepartments: [] }).allowed, false);
  // A manager cannot touch a peer or senior even if the target role is otherwise appointable.
  assert.equal(canModifyStaffAssignment({ ...base, targetRole: 'management', nextRole: 'support', nextDepartments: ['community'] }).allowed, false);
  // Removal follows the same rule.
  assert.equal(canModifyStaffAssignment({ ...base, actorRole: 'director', targetRole: 'management', nextRole: null }).allowed, true);
  assert.equal(canModifyStaffAssignment({ ...base, actorRole: 'support', targetRole: 'moderator', nextRole: null }).allowed, false);
});

test('legacy spellings normalize to canonical roles', () => {
  assert.equal(normalizeStaffRole('Admin'), 'administrator');
  assert.equal(normalizeStaffRole('staff'), 'support');
  assert.equal(normalizeStaffRole('player'), 'member');
  assert.equal(normalizeStaffRole('City Creator'), 'city_creator');
  assert.equal(normalizeStaffRole('LoftLife | Director'), 'director');
  assert.equal(normalizeStaffRole('not-real'), null);
});
