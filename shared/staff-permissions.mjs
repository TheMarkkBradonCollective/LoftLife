/**
 * LoftLife staff roles and granular permissions — the single source of truth.
 *
 * The Worker, the in-game administration console, the Discord gateway and the
 * tests all read this module. Authority is never inferred from a role's rank:
 * every capability is listed explicitly in `ROLE_PERMISSIONS`, so a new role
 * starts with no access and a rank change cannot silently widen it.
 *
 * The six staff roles are the platform authority model. `City Creator` and
 * `Member` are community roles: they carry no staff permission at all. City
 * Creator is derived from approved city ownership, never assigned by hand;
 * Member is the baseline for every other account.
 *
 * The eight role keys and colours match `discord-bot/lib/roles.mjs` exactly, so
 * a member sees one identity and one hierarchy across the game and Discord.
 * Discord permissions never grant in-game authority — this module does.
 */

/** Staff roles, highest first. These are the only roles stored in `ll_staff_assignments`. */
export const STAFF_ROLES = Object.freeze([
  'founder',
  'director',
  'management',
  'administrator',
  'moderator',
  'support',
]);

/** Community roles. Neither is a staff appointment. */
export const COMMUNITY_ROLES = Object.freeze(['city_creator', 'member']);

/** The complete eight-role hierarchy, highest first. */
export const ROLE_HIERARCHY = Object.freeze([...STAFF_ROLES, ...COMMUNITY_ROLES]);

/** Roles that may be granted through staff appointment. Founder is protected. */
export const ASSIGNABLE_ROLES = Object.freeze([
  'director',
  'management',
  'administrator',
  'moderator',
  'support',
]);

/** Who may appoint which role. Mirrors the Discord gateway's ASSIGNABLE_TARGETS. */
export const ASSIGNABLE_TARGETS = Object.freeze({
  founder: ['director', 'management', 'administrator', 'moderator', 'support'],
  director: ['management', 'administrator', 'moderator', 'support'],
  management: ['moderator', 'support'],
  administrator: [],
  moderator: [],
  support: [],
  city_creator: [],
  member: [],
});

/**
 * The shared LoftLife palette. Identical to `ROLE_COLORS` in the Discord
 * gateway; `server/test/staff-permissions.test.mjs` fails if they drift.
 */
export const ROLE_COLORS = Object.freeze({
  founder: 'FF4FA3',
  director: 'F35FB7',
  management: 'E772CB',
  administrator: '63B0EF',
  moderator: '51A3E7',
  support: '428FDD',
  city_creator: 'A5A5EF',
  member: '386FC6',
});

/** Display titles. The full name is always `LoftLife | <title>` — never doubled. */
export const ROLE_TITLES = Object.freeze({
  founder: 'Founder',
  director: 'Director',
  management: 'Management',
  administrator: 'Administrator',
  moderator: 'Moderator',
  support: 'Support',
  city_creator: 'City Creator',
  member: 'Member',
});

export const ROLE_PREFIX = 'LoftLife | ';

/** Permission keys. Every gate in the Worker uses one of these constants. */
export const PERMISSIONS = Object.freeze({
  VIEW_ADMIN_DASHBOARD: 'view_admin_dashboard',
  VIEW_STAFF_DIRECTORY: 'view_staff_directory',
  VIEW_PLAYER_PROFILES: 'view_player_profiles',
  MANAGE_PLAYER_ACCOUNTS: 'manage_player_accounts',
  ASSIGN_ROLES: 'assign_roles',
  MODERATE_PLAYERS: 'moderate_players',
  REVIEW_REPORTS: 'review_reports',
  VIEW_MODERATION_HISTORY: 'view_moderation_history',
  REVIEW_APPEALS: 'review_appeals',
  MANAGE_BUILDING_ACCESS: 'manage_building_access',
  MANAGE_PUBLIC_SPACES: 'manage_public_spaces',
  MANAGE_ROOM_PERMISSIONS: 'manage_room_permissions',
  MANAGE_CITY_SETTINGS: 'manage_city_settings',
  MANAGE_APPROVED_ASSETS: 'manage_approved_assets',
  MANAGE_ECONOMY: 'manage_economy',
  MANAGE_ANNOUNCEMENTS: 'manage_announcements',
  MANAGE_COMMUNITY_SETTINGS: 'manage_community_settings',
  ACCESS_SUPPORT_TOOLS: 'access_support_tools',
  MANAGE_SUPPORT_REQUESTS: 'manage_support_requests',
  VIEW_AUDIT_LOGS: 'view_audit_logs',
  VERIFY_PLAYERS: 'verify_players',
});

/** Human-readable catalogue for the dashboard, documentation and tests. */
export const PERMISSION_DEFINITIONS = Object.freeze([
  { key: 'view_admin_dashboard', label: 'View admin dashboard', group: 'Console', description: 'Open the in-game administration console.' },
  { key: 'view_staff_directory', label: 'View staff directory', group: 'Console', description: 'See staff names, roles, colours and departments.' },
  { key: 'view_player_profiles', label: 'View player profiles', group: 'Players', description: 'See permitted account information and public profile fields.' },
  { key: 'manage_player_accounts', label: 'Manage player accounts', group: 'Players', description: 'Create accounts and manage account restrictions.' },
  { key: 'assign_roles', label: 'Assign and remove roles', group: 'Roles', description: 'Appoint or remove staff within the permitted appointment scope.' },
  { key: 'moderate_players', label: 'Moderate players', group: 'Moderation', description: 'Warn, restrict, suspend, escalate and revoke moderation actions.' },
  { key: 'review_reports', label: 'Review reports', group: 'Moderation', description: 'Read the report queue and record outcomes.' },
  { key: 'view_moderation_history', label: 'View moderation history', group: 'Moderation', description: 'Read a player’s warnings, restrictions, notes and reviews.' },
  { key: 'review_appeals', label: 'Review appeals', group: 'Moderation', description: 'Uphold or overturn a moderation action after appeal.' },
  { key: 'manage_building_access', label: 'Manage building access', group: 'Buildings', description: 'Change who may enter official and managed buildings.' },
  { key: 'manage_public_spaces', label: 'Manage public spaces', group: 'Buildings', description: 'Open, close and configure public spaces.' },
  { key: 'manage_room_permissions', label: 'Manage room permissions', group: 'Buildings', description: 'Grant recorded access to a private room without taking ownership.' },
  { key: 'manage_city_settings', label: 'Manage city settings', group: 'City', description: 'Change city-wide rules, status and official settings.' },
  { key: 'manage_approved_assets', label: 'Manage approved assets', group: 'Assets', description: 'Approve, retire and restore catalog assets.' },
  { key: 'manage_economy', label: 'Manage economy', group: 'Economy', description: 'Inspect wallets, adjust balances and issue audited refunds.' },
  { key: 'manage_announcements', label: 'Manage announcements', group: 'Community', description: 'Publish and retire in-game system announcements.' },
  { key: 'manage_community_settings', label: 'Manage community settings', group: 'Community', description: 'Change community-wide configuration.' },
  { key: 'access_support_tools', label: 'Access support tools', group: 'Support', description: 'Open the support queue and read support requests.' },
  { key: 'manage_support_requests', label: 'Manage support requests', group: 'Support', description: 'Assign, answer and close support requests.' },
  { key: 'view_audit_logs', label: 'View audit logs', group: 'Audit', description: 'Read the append-only administrative audit trail.' },
  { key: 'verify_players', label: 'Verify player identities', group: 'Players', description: 'Review identity verification requests and grant or decline VERIFIED status.' },
].map((entry) => Object.freeze(entry)));

const P = PERMISSIONS;
const ALL_PERMISSIONS = PERMISSION_DEFINITIONS.map((entry) => entry.key);

/**
 * Explicit role → permission matrix. Deliberate boundaries:
 * - Support has no moderation, account or audit authority.
 * - Moderator reviews reports and acts on players but cannot assign roles,
 *   change city settings, touch assets, the economy or audit logs.
 * - Administrator adds account, building, room and asset management; still no
 *   role assignment, city settings, community settings or economy.
 * - Management runs daily operations including role assignment (Moderator and
 *   Support only) but not city settings or the economy.
 * - Director has full operational authority below Founder.
 * - City Creator and Member have no staff permissions at all.
 */
export const ROLE_PERMISSIONS = Object.freeze({
  founder: Object.freeze([...ALL_PERMISSIONS]),
  director: Object.freeze([
    P.VIEW_ADMIN_DASHBOARD, P.VIEW_STAFF_DIRECTORY, P.VIEW_PLAYER_PROFILES,
    P.MANAGE_PLAYER_ACCOUNTS, P.ASSIGN_ROLES, P.MODERATE_PLAYERS,
    P.REVIEW_REPORTS, P.VIEW_MODERATION_HISTORY, P.REVIEW_APPEALS,
    P.MANAGE_BUILDING_ACCESS, P.MANAGE_PUBLIC_SPACES, P.MANAGE_ROOM_PERMISSIONS,
    P.MANAGE_CITY_SETTINGS, P.MANAGE_APPROVED_ASSETS, P.MANAGE_ECONOMY,
    P.MANAGE_ANNOUNCEMENTS, P.MANAGE_COMMUNITY_SETTINGS, P.ACCESS_SUPPORT_TOOLS,
    P.MANAGE_SUPPORT_REQUESTS, P.VIEW_AUDIT_LOGS, P.VERIFY_PLAYERS,
  ]),
  management: Object.freeze([
    P.VIEW_ADMIN_DASHBOARD, P.VIEW_STAFF_DIRECTORY, P.VIEW_PLAYER_PROFILES,
    P.MANAGE_PLAYER_ACCOUNTS, P.ASSIGN_ROLES, P.MODERATE_PLAYERS,
    P.REVIEW_REPORTS, P.VIEW_MODERATION_HISTORY, P.REVIEW_APPEALS,
    P.MANAGE_BUILDING_ACCESS, P.MANAGE_PUBLIC_SPACES, P.MANAGE_ROOM_PERMISSIONS,
    P.MANAGE_APPROVED_ASSETS, P.MANAGE_ANNOUNCEMENTS, P.ACCESS_SUPPORT_TOOLS,
    P.MANAGE_SUPPORT_REQUESTS, P.VIEW_AUDIT_LOGS, P.VERIFY_PLAYERS,
  ]),
  administrator: Object.freeze([
    P.VIEW_ADMIN_DASHBOARD, P.VIEW_STAFF_DIRECTORY, P.VIEW_PLAYER_PROFILES,
    P.MANAGE_PLAYER_ACCOUNTS, P.MODERATE_PLAYERS, P.REVIEW_REPORTS,
    P.VIEW_MODERATION_HISTORY, P.MANAGE_BUILDING_ACCESS, P.MANAGE_PUBLIC_SPACES,
    P.MANAGE_ROOM_PERMISSIONS, P.MANAGE_APPROVED_ASSETS, P.ACCESS_SUPPORT_TOOLS,
    P.MANAGE_SUPPORT_REQUESTS, P.VIEW_AUDIT_LOGS, P.VERIFY_PLAYERS,
  ]),
  moderator: Object.freeze([
    P.VIEW_ADMIN_DASHBOARD, P.VIEW_STAFF_DIRECTORY, P.VIEW_PLAYER_PROFILES,
    P.MODERATE_PLAYERS, P.REVIEW_REPORTS, P.VIEW_MODERATION_HISTORY,
    P.ACCESS_SUPPORT_TOOLS,
  ]),
  support: Object.freeze([
    P.VIEW_ADMIN_DASHBOARD, P.VIEW_STAFF_DIRECTORY, P.VIEW_PLAYER_PROFILES,
    P.ACCESS_SUPPORT_TOOLS, P.MANAGE_SUPPORT_REQUESTS,
  ]),
  city_creator: Object.freeze([]),
  member: Object.freeze([]),
});

/** Ordered role metadata for the directory and permission matrix UI. */
export const ROLE_DEFINITIONS = Object.freeze(
  ROLE_HIERARCHY.map((key, index) => Object.freeze({
    key,
    title: ROLE_TITLES[key],
    name: `${ROLE_PREFIX}${ROLE_TITLES[key]}`,
    color: ROLE_COLORS[key],
    rank: ROLE_HIERARCHY.length - index,
    staff: STAFF_ROLES.includes(key),
    permissions: ROLE_PERMISSIONS[key],
  }))
);

const BY_KEY = Object.freeze(Object.fromEntries(ROLE_DEFINITIONS.map((role) => [role.key, role])));

/** Normalise legacy or inconsistent spellings onto a canonical role key. */
export function normalizeStaffRole(value) {
  let cleaned = String(value ?? '').trim().toLowerCase();
  // Strip the prefix repeatedly so `LoftLife | LoftLife | Support` and
  // `LoftLife Support` both resolve; the display name can never double up.
  while (/^loftlife\b/.test(cleaned)) cleaned = cleaned.replace(/^loftlife\s*\|?\s*/, '');
  const raw = cleaned.replace(/[\s-]+/g, '_');
  if (!raw) return null;
  if (BY_KEY[raw]) return raw;
  const aliases = {
    admin: 'administrator',
    admins: 'administrator',
    administrators: 'administrator',
    staff: 'support',
    player: 'member',
    players: 'member',
    member: 'member',
    citycreator: 'city_creator',
    city_creator: 'city_creator',
    creator: 'city_creator',
    owners: 'city_creator',
  };
  return aliases[raw] ?? null;
}

export function isStaffRole(value) {
  return STAFF_ROLES.includes(normalizeStaffRole(value));
}

export function isAssignableRole(value) {
  return ASSIGNABLE_ROLES.includes(normalizeStaffRole(value));
}

/** Role metadata for a key or legacy spelling, or null. */
export function roleDefinition(value) {
  const key = normalizeStaffRole(value);
  return key ? BY_KEY[key] : null;
}

/** Canonical display name, always with exactly one `LoftLife | ` prefix. */
export function roleDisplayName(value) {
  return roleDefinition(value)?.name ?? 'LoftLife | Member';
}

/** Six-digit hex colour without a leading `#`, matching the Discord role. */
export function roleColor(value) {
  return roleDefinition(value)?.color ?? ROLE_COLORS.member;
}

export function roleRank(value) {
  return roleDefinition(value)?.rank ?? 0;
}

/** Explicit permission list. Unknown roles get nothing. */
export function permissionsForRole(value) {
  const key = normalizeStaffRole(value);
  return key ? [...ROLE_PERMISSIONS[key]] : [];
}

/** The only authorization primitive used by request handlers. */
export function hasPermission(roleOrPermissions, permission) {
  if (Array.isArray(roleOrPermissions)) return roleOrPermissions.includes(permission);
  return permissionsForRole(roleOrPermissions).includes(permission);
}

/** City Creator is derived from approved city ownership; staff roles win. */
export function communityRoleFor({ staffRole = null, ownsApprovedCity = false } = {}) {
  const staff = normalizeStaffRole(staffRole);
  if (staff && isStaffRole(staff)) return staff;
  return ownsApprovedCity ? 'city_creator' : 'member';
}

/**
 * May `actorRole` appoint `targetRole` at all?
 * @returns {{allowed: boolean, reason: string}}
 */
export function canAssignRole(actorRole, targetRole) {
  const actor = normalizeStaffRole(actorRole);
  const target = normalizeStaffRole(targetRole);
  if (!actor || !target) return { allowed: false, reason: 'Unknown role.' };
  if (target === 'founder') return { allowed: false, reason: 'Founder seats are protected and cannot be assigned.' };
  if (target === 'city_creator' || target === 'member') {
    return { allowed: false, reason: `${ROLE_TITLES[target]} is granted automatically from platform state, not by hand.` };
  }
  if (!hasPermission(actor, PERMISSIONS.ASSIGN_ROLES)) {
    return { allowed: false, reason: `${ROLE_TITLES[actor]} cannot assign roles.` };
  }
  if (!ASSIGNABLE_TARGETS[actor].includes(target)) {
    return { allowed: false, reason: `${ROLE_TITLES[actor]} cannot appoint ${ROLE_TITLES[target]}.` };
  }
  return { allowed: true, reason: 'Allowed.' };
}

/**
 * Full appointment check, including self-changes, protected targets, rank and
 * department scope. `actorDepartments` is only enforced for non-Founders.
 *
 * @param {{ actorRole?: string | null, actorDepartments?: string[], actorUserId?: string, targetUserId?: string, targetRole?: string | null, nextRole?: string | null, nextDepartments?: string[], targetIsFounder?: boolean }} input
 * @returns {{ allowed: boolean, reason: string }}
 */
export function canModifyStaffAssignment({
  actorRole,
  actorDepartments = [],
  actorUserId = '',
  targetUserId = '',
  targetRole = null,
  nextRole = null,
  nextDepartments = [],
  targetIsFounder = false,
} = {}) {
  if (!actorUserId || !targetUserId) return { allowed: false, reason: 'Missing account.' };
  if (actorUserId === targetUserId) return { allowed: false, reason: 'You cannot change your own staff assignment.' };
  if (targetIsFounder || normalizeStaffRole(targetRole) === 'founder') {
    return { allowed: false, reason: 'Founder appointments are protected and cannot be changed here.' };
  }
  if (nextRole === null) {
    if (!hasPermission(actorRole, PERMISSIONS.ASSIGN_ROLES)) return { allowed: false, reason: 'Role assignment permission is required.' };
    if (!isStaffRole(targetRole)) return { allowed: false, reason: 'That account does not hold a staff role.' };
    if (!canAssignRole(actorRole, targetRole).allowed) return { allowed: false, reason: `You cannot remove a ${ROLE_TITLES[normalizeStaffRole(targetRole)]}.` };
    return { allowed: true, reason: 'Allowed.' };
  }
  const appointment = canAssignRole(actorRole, nextRole);
  if (!appointment.allowed) return appointment;
  if (targetRole && roleRank(targetRole) >= roleRank(actorRole)) {
    return { allowed: false, reason: 'You cannot modify a staff member at or above your own tier.' };
  }
  if (normalizeStaffRole(actorRole) !== 'founder') {
    const actorScope = new Set(actorDepartments);
    if (!nextDepartments.length) return { allowed: false, reason: 'Choose at least one department.' };
    if (nextDepartments.some((department) => !actorScope.has(department))) {
      return { allowed: false, reason: 'You can only assign staff within your own departments.' };
    }
  }
  return { allowed: true, reason: 'Allowed.' };
}

/** Roles that may be named in an audit record, for validation. */
export function isKnownRole(value) {
  return Boolean(normalizeStaffRole(value));
}

/** Directory groups used by the dashboard and documentation. */
export const ROLE_GROUPS = Object.freeze([
  { key: 'leadership', label: 'Leadership', roles: ['founder', 'director', 'management'] },
  { key: 'administration', label: 'Administration', roles: ['administrator'] },
  { key: 'moderation', label: 'Moderation', roles: ['moderator'] },
  { key: 'support', label: 'Support', roles: ['support'] },
  { key: 'creators', label: 'City Creators', roles: ['city_creator'] },
  { key: 'community', label: 'Community', roles: ['member'] },
].map((group) => Object.freeze(group)));

export const STAFF_DIRECTORY_ROLES = Object.freeze([...STAFF_ROLES, 'city_creator']);
