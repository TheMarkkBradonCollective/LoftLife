/**
 * LoftLife Discord role hierarchy and permission policy.
 *
 * The canonical ladder is exactly the 41 roles below, highest first, in the
 * seven departments the organisation actually uses: Executive Leadership,
 * Development, Administration, Moderation, Support, Community & Operations and
 * Community Members. Every role carries its own shade of one continuous
 * pink → purple → blue gradient, so the server reads as one identity.
 *
 * Discord permissions are attached to the tiers that do the work, never to
 * every staff role:
 *
 * - `Administrator` belongs to Founder alone; leadership gets narrow bits.
 * - Development tiers get technical coordination bits only. A developer can
 *   never kick, ban, time out or assign roles just because they write code.
 * - Administration and Moderation get the member-management bits; Support and
 *   Community & Operations get channel-level access instead.
 * - Community tiers carry no permissions at all; their access comes from
 *   channel overwrites.
 *
 * Three working roles sit *outside* the 41-role ladder because the platform,
 * not a human, drives them: `City Creator` (approved city ownership) and the
 * two optional notification roles offered in #choose-your-roles. They are
 * listed in SUPPLEMENTAL_ROLE_SPECS so /update keeps them working without
 * polluting the official hierarchy.
 *
 * Older servers carry plural/short aliases (`Founders`, `Directors`,
 * `Management`, `Administrators`, `Moderators`, `Support Team`, `Member`) and
 * obsolete roles. Reconciliation renames aliases in place so role IDs, members
 * and channel overwrites survive, folds members of obsolete roles into the
 * replacement tier, and only then deletes the obsolete role.
 *
 * Nothing in this module talks to the Discord API; the gateway passes in role
 * objects. That keeps ordering, migration and authorization rules unit-tested
 * without a live guild.
 */

const hex = (value) => Number.parseInt(String(value).replace('#', ''), 16);

/** The seven departments the hierarchy is organised into. */
export const ROLE_DEPARTMENTS = Object.freeze([
  { key: 'executive', label: 'Executive Leadership' },
  { key: 'development', label: 'Development Team' },
  { key: 'administration', label: 'Administration' },
  { key: 'moderation', label: 'Moderation' },
  { key: 'support', label: 'Support Team' },
  { key: 'community-ops', label: 'Community & Operations' },
  { key: 'community', label: 'Community Members' },
]);

/** Departments whose members count as internal staff. */
const STAFF_DEPARTMENTS = new Set([
  'executive',
  'development',
  'administration',
  'moderation',
  'support',
]);

/** Departments authorised to act on members (kick, ban, timeout, warn). */
const MODERATING_DEPARTMENTS = new Set(['executive', 'administration', 'moderation']);

/** Tiers that may assign and remove hierarchy roles through the bot. */
const ROLE_MANAGERS = new Set([
  'founder',
  'co-founder',
  'executive-director',
  'director',
  'assistant-director',
]);

/**
 * Roles shown as their own member-list group. Hoisting all 41 would turn the
 * sidebar into a wall, so only leadership, department heads and the community
 * status roles get a heading.
 */
const HOISTED = new Set([
  'founder',
  'co-founder',
  'executive-director',
  'director',
  'assistant-director',
  'head-developer',
  'head-administrator',
  'head-moderator',
  'head-of-support',
  'community-manager',
  'verified-member',
  'loftlife-member',
  'player',
  'guest',
]);

/* ------------------------------ permissions ------------------------------ */

const CO_FOUNDER = [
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
];
const EXECUTIVE = [
  'ManageRoles',
  'ManageChannels',
  'ManageMessages',
  'ModerateMembers',
  'KickMembers',
  'BanMembers',
  'ManageThreads',
  'ManageEvents',
  'ViewAuditLog',
];
const DIRECTOR = [...EXECUTIVE];
const ASSISTANT_DIRECTOR = [
  'ManageChannels',
  'ManageMessages',
  'ModerateMembers',
  'ManageThreads',
  'ManageEvents',
  'ViewAuditLog',
];

const HEAD_DEVELOPER = ['ManageChannels', 'ManageThreads', 'ManageWebhooks', 'ViewAuditLog'];
const LEAD_DEVELOPER = ['ManageThreads', 'ViewAuditLog'];
const SENIOR_DEVELOPER = ['ManageThreads'];

const HEAD_ADMINISTRATOR = [
  'ManageChannels',
  'ManageMessages',
  'ModerateMembers',
  'KickMembers',
  'BanMembers',
  'ManageThreads',
  'ViewAuditLog',
];
const SENIOR_ADMINISTRATOR = [...HEAD_ADMINISTRATOR];
const ADMINISTRATOR = [
  'ManageMessages',
  'ModerateMembers',
  'KickMembers',
  'BanMembers',
  'ManageThreads',
  'ViewAuditLog',
];
const JUNIOR_ADMINISTRATOR = ['ManageMessages', 'ModerateMembers', 'ManageThreads'];

const HEAD_MODERATOR = [
  'ManageMessages',
  'ModerateMembers',
  'KickMembers',
  'BanMembers',
  'ManageThreads',
  'ViewAuditLog',
];
const MODERATOR = ['ManageMessages', 'ModerateMembers', 'KickMembers', 'BanMembers', 'ManageThreads'];
const TRIAL_MODERATOR = ['ManageMessages', 'ModerateMembers', 'ManageThreads'];

const HEAD_OF_SUPPORT = ['ManageThreads', 'ViewAuditLog'];
const SUPPORT_COORDINATOR = ['ManageThreads'];

const COMMUNITY_MANAGER = ['ManageEvents', 'ManageThreads'];
const EVENTS_MANAGER = ['ManageEvents'];

/* ------------------------------- the ladder ------------------------------ */

/**
 * Ordered definitions, highest first. Rank is derived from the position in this
 * list (41 for Founder down to 1 for Guest), so it can never drift.
 */
const TIER_DEFINITIONS = [
  // 1–5 Executive Leadership ---------------------------------------------------
  {
    key: 'founder',
    name: 'Founder',
    department: 'executive',
    color: 'FF4FA3',
    permissions: ['Administrator'],
    duties: 'Owns the project and the server; the only role with Administrator.',
    extra: { manualOnly: true },
  },
  {
    key: 'co-founder',
    name: 'Co-Founder',
    department: 'executive',
    color: 'F956AD',
    permissions: CO_FOUNDER,
    duties: 'Shares ownership authority with the Founder, including role and server settings.',
    extra: { manualOnly: true },
  },
  {
    key: 'executive-director',
    name: 'Executive Director',
    department: 'executive',
    color: 'F35FB7',
    permissions: EXECUTIVE,
    duties: 'Runs organisational direction, department heads and staff appointments.',
    extra: { manualOnly: true },
  },
  {
    key: 'director',
    name: 'Director',
    department: 'executive',
    color: 'ED69C1',
    permissions: DIRECTOR,
    duties: 'Owns a department end to end and approves its staff changes.',
    extra: { manualOnly: true },
  },
  {
    key: 'assistant-director',
    name: 'Assistant Director',
    department: 'executive',
    color: 'E772CB',
    permissions: ASSISTANT_DIRECTOR,
    duties: 'Supports a Director and covers delegated leadership duties.',
    extra: { manualOnly: true },
  },

  // 6–18 Development Team ------------------------------------------------------
  {
    key: 'head-developer',
    name: 'Head Developer',
    department: 'development',
    color: 'E17BD2',
    permissions: HEAD_DEVELOPER,
    duties: 'Coordinates development, technical configuration and deployment visibility. No moderation or member-ban powers.',
  },
  {
    key: 'lead-developer',
    name: 'Lead Developer',
    department: 'development',
    color: 'D985D9',
    permissions: LEAD_DEVELOPER,
    duties: 'Leads an engineering area, reviews code and coordinates developers.',
  },
  {
    key: 'senior-developer',
    name: 'Senior Developer',
    department: 'development',
    color: 'D08DDF',
    permissions: SENIOR_DEVELOPER,
    duties: 'Reviews code and owns project areas as authorised.',
  },
  {
    key: 'developer',
    name: 'Developer',
    department: 'development',
    color: 'C794E4',
    permissions: [],
    duties: 'Works assigned development resources and code reviews.',
  },
  {
    key: 'junior-developer',
    name: 'Junior Developer',
    department: 'development',
    color: 'BE9AE8',
    permissions: [],
    duties: 'Limited development resources under review.',
  },
  {
    key: 'frontend-developer',
    name: 'Frontend Developer',
    department: 'development',
    color: 'B69FEB',
    permissions: [],
    duties: 'Frontend project access: UI implementation and client work.',
  },
  {
    key: 'backend-developer',
    name: 'Backend Developer',
    department: 'development',
    color: 'ADA3ED',
    permissions: [],
    duties: 'Backend and API project access. Credentials stay separately controlled.',
  },
  {
    key: 'game-systems-developer',
    name: 'Game Systems Developer',
    department: 'development',
    color: 'A5A5EF',
    permissions: [],
    duties: 'Game systems, simulation and economy resources.',
  },
  {
    key: 'ui-ux-designer',
    name: 'UI/UX Designer',
    department: 'development',
    color: '9CA7F0',
    permissions: [],
    duties: 'Design and interface resources, reviews and specifications.',
  },
  {
    key: '3d-artist',
    name: '3D Artist',
    department: 'development',
    color: '94A9F1',
    permissions: [],
    duties: '3D art and asset pipeline resources.',
  },
  {
    key: 'technical-artist',
    name: 'Technical Artist',
    department: 'development',
    color: '8BAEF2',
    permissions: [],
    duties: 'Asset pipeline, shaders, optimisation and art tooling.',
  },
  {
    key: 'qa-lead',
    name: 'QA Lead',
    department: 'development',
    color: '83B1F2',
    permissions: ['ManageThreads'],
    duties: 'Coordinates testing, owns QA reporting and release sign-off.',
  },
  {
    key: 'qa-tester',
    name: 'QA Tester',
    department: 'development',
    color: '7BB5F2',
    permissions: [],
    duties: 'Files and tracks test reports in assigned testing channels.',
  },

  // 19–23 Administration -------------------------------------------------------
  {
    key: 'head-administrator',
    name: 'Head Administrator',
    department: 'administration',
    color: '75B5F2',
    permissions: HEAD_ADMINISTRATOR,
    duties: 'Coordinates administrators, reviews escalated moderation and staff reports, escalates to leadership. Not Founder-level access.',
  },
  {
    key: 'assistant-head-administrator',
    name: 'Assistant Head Administrator',
    department: 'administration',
    color: '6FB4F1',
    permissions: HEAD_ADMINISTRATOR,
    duties: 'Assists the Head Administrator and covers delegated administrative duties.',
  },
  {
    key: 'senior-administrator',
    name: 'Senior Administrator',
    department: 'administration',
    color: '69B2F0',
    permissions: SENIOR_ADMINISTRATOR,
    duties: 'Handles complex administrative cases and helps coordinate staff.',
  },
  {
    key: 'administrator',
    name: 'Administrator',
    department: 'administration',
    color: '63B0EF',
    permissions: ADMINISTRATOR,
    duties: 'Handles routine administration, reports and member escalations.',
  },
  {
    key: 'junior-administrator',
    name: 'Junior Administrator',
    department: 'administration',
    color: '5DAEED',
    permissions: JUNIOR_ADMINISTRATOR,
    duties: 'Limited administrative duties under supervision; no kick or ban.',
  },

  // 24–27 Moderation -----------------------------------------------------------
  {
    key: 'head-moderator',
    name: 'Head Moderator',
    department: 'moderation',
    color: '59ABEB',
    permissions: HEAD_MODERATOR,
    duties: 'Runs moderation, appeals and the moderation log.',
  },
  {
    key: 'senior-moderator',
    name: 'Senior Moderator',
    department: 'moderation',
    color: '55A7E9',
    permissions: MODERATOR,
    duties: 'Handles serious cases and mentors moderators.',
  },
  {
    key: 'moderator',
    name: 'Moderator',
    department: 'moderation',
    color: '51A3E7',
    permissions: MODERATOR,
    duties: 'Enforces the rules: warns, timeouts, kicks, bans and message cleanup.',
  },
  {
    key: 'trial-moderator',
    name: 'Trial Moderator',
    department: 'moderation',
    color: '4E9FE5',
    permissions: TRIAL_MODERATOR,
    duties: 'Supervised moderation: timeouts and message cleanup, no kicks or bans.',
  },

  // 28–32 Support Team ---------------------------------------------------------
  {
    key: 'head-of-support',
    name: 'Head of Support',
    department: 'support',
    color: '4B9BE3',
    permissions: HEAD_OF_SUPPORT,
    duties: 'Runs support workflows, ticket queues and support reporting.',
  },
  {
    key: 'assistant-head-of-support',
    name: 'Assistant Head of Support',
    department: 'support',
    color: '4897E1',
    permissions: SUPPORT_COORDINATOR,
    duties: 'Assists the Head of Support and covers delegated queues.',
  },
  {
    key: 'senior-support',
    name: 'Senior Support',
    department: 'support',
    color: '4593DF',
    permissions: SUPPORT_COORDINATOR,
    duties: 'Handles complex tickets and mentors support agents.',
  },
  {
    key: 'support-agent',
    name: 'Support Agent',
    department: 'support',
    color: '428FDD',
    permissions: [],
    duties: 'Answers member questions and works assigned tickets.',
  },
  {
    key: 'trial-support',
    name: 'Trial Support',
    department: 'support',
    color: '408BDB',
    permissions: [],
    duties: 'Supervised support: member questions and shadowing tickets.',
  },

  // 33–37 Community & Operations ----------------------------------------------
  {
    key: 'community-manager',
    name: 'Community Manager',
    department: 'community-ops',
    color: '3E87D8',
    permissions: COMMUNITY_MANAGER,
    duties: 'Runs community programmes, events and the content team. No staff powers.',
  },
  {
    key: 'events-manager',
    name: 'Events Manager',
    department: 'community-ops',
    color: '3C83D5',
    permissions: EVENTS_MANAGER,
    duties: 'Plans and schedules community events.',
  },
  {
    key: 'event-team',
    name: 'Event Team',
    department: 'community-ops',
    color: '3A7FD2',
    permissions: [],
    duties: 'Runs events on the day in the event channels.',
  },
  {
    key: 'content-creator',
    name: 'Content Creator',
    department: 'community-ops',
    color: '397BCF',
    permissions: [],
    duties: 'Produces community content and media assets.',
  },
  {
    key: 'partnership-manager',
    name: 'Partnership Manager',
    department: 'community-ops',
    color: '3977CC',
    permissions: [],
    duties: 'Manages partner relationships and partnership requests.',
  },

  // 38–41 Community Members ----------------------------------------------------
  {
    key: 'verified-member',
    name: 'Verified Member',
    department: 'community',
    color: '3873C9',
    permissions: [],
    duties: 'Linked a LoftLife account; granted by the bot only.',
    extra: { automationOnly: true },
  },
  {
    key: 'loftlife-member',
    name: 'LoftLife Member',
    department: 'community',
    color: '386FC6',
    permissions: [],
    duties: 'Baseline community role; granted by the bot only.',
    extra: { automationOnly: true, baseline: true },
  },
  {
    key: 'player',
    name: 'Player',
    department: 'community',
    color: '396BC2',
    permissions: [],
    duties: 'Plays LoftLife; granted from live account state.',
    extra: { automationOnly: true },
  },
  {
    key: 'guest',
    name: 'Guest',
    department: 'community',
    color: '64748B',
    permissions: [],
    duties: 'Not linked or not currently playing; granted by the bot only.',
    extra: { automationOnly: true },
  },
];

/** The official 41-role ladder, highest first. */
export const ROLE_TIERS = Object.freeze(
  TIER_DEFINITIONS.map((definition, index) => {
    const { extra = {}, ...rest } = definition;
    return Object.freeze({
      ...rest,
      color: hex(rest.color),
      rank: TIER_DEFINITIONS.length - index,
      staff: STAFF_DEPARTMENTS.has(definition.department),
      moderates: MODERATING_DEPARTMENTS.has(definition.department),
      managesRoles: ROLE_MANAGERS.has(definition.key),
      hoist: HOISTED.has(definition.key),
      mentionable: false,
      ...extra,
    });
  })
);

/**
 * Working roles that are not part of the 41-role ladder: the platform grants
 * City Creator, and members opt into the two notification roles themselves.
 */
export const SUPPLEMENTAL_ROLE_SPECS = Object.freeze([
  {
    key: 'city-creator',
    name: 'City Creator',
    color: hex('A5A5EF'),
    permissions: [],
    automationOnly: true,
    description: 'Approved LoftLife city owner — granted by the platform only',
  },
  {
    key: 'event-notifications',
    name: 'Event Notifications',
    color: hex('B69FEB'),
    permissions: [],
    selfAssignable: true,
    description: 'Opt in to upcoming LoftLife community events',
  },
  {
    key: 'update-notifications',
    name: 'Update Notifications',
    color: hex('7BB5F2'),
    permissions: [],
    selfAssignable: true,
    description: 'Opt in to LoftLife development and release updates',
  },
]);

/** Old names mapped onto the canonical tier they always meant. */
export const ROLE_ALIASES = Object.freeze({
  Founders: 'founder',
  Directors: 'director',
  Management: 'executive-director',
  Administrators: 'administrator',
  Administrator: 'administrator',
  Moderators: 'moderator',
  'Support Team': 'support-agent',
  Support: 'support-agent',
  Member: 'loftlife-member',
  Events: 'event-team',
});

/**
 * Obsolete roles that no longer belong on the ladder. Members are migrated to
 * `into` (a tier key or supplemental role key, or null for a role that is only
 * removed when empty) before the role is deleted.
 */
export const OBSOLETE_ROLES = Object.freeze({
  'LoftLife Administration': {
    into: 'executive-director',
    reason: 'Folded into Executive Leadership',
  },
  'Head Admin': { into: 'head-administrator', reason: 'Short form of Head Administrator' },
  'Creator Community': {
    into: null,
    reason: 'Replaced by City Creator, which the LoftLife backend authorizes',
  },
  'Game Nights': {
    into: 'event-notifications',
    reason: 'Replaced by the Event Notifications opt-in role',
  },
  'Development Updates': {
    into: 'update-notifications',
    reason: 'Replaced by the Update Notifications opt-in role',
  },
});

/** Backwards-compatible alias: the old module called these "redundant". */
export const REDUNDANT_ROLES = Object.freeze(
  Object.fromEntries(
    Object.entries(OBSOLETE_ROLES)
      .filter(([, spec]) => spec.into)
      .map(([name, spec]) => [name, spec.into])
  )
);

/** Roles a member may give themselves in #choose-your-roles. */
export const SELF_ASSIGNABLE_ROLES = Object.freeze(
  SUPPLEMENTAL_ROLE_SPECS.filter((role) => role.selfAssignable).map((role) => ({
    key: role.key,
    name: role.name,
    color: role.color,
    description: role.description,
  }))
);

export const NOTIFICATION_ROLE_NAMES = Object.freeze(
  SELF_ASSIGNABLE_ROLES.map((role) => role.name)
);

/** Community/status roles granted by automation, never by a command. */
export const AUTOMATION_ROLE_NAMES = Object.freeze([
  ...ROLE_TIERS.filter((tier) => tier.automationOnly).map((tier) => tier.name),
  ...SUPPLEMENTAL_ROLE_SPECS.filter((role) => role.automationOnly).map((role) => role.name),
]);

const ALIASES_BY_TIER = Object.freeze(
  ROLE_TIERS.reduce((acc, tier) => {
    acc[tier.key] = Object.keys(ROLE_ALIASES).filter(
      (name) => ROLE_ALIASES[name] === tier.key && name !== tier.name
    );
    return acc;
  }, {})
);

export const TIER_BY_KEY = Object.freeze(
  Object.fromEntries(ROLE_TIERS.map((tier) => [tier.key, tier]))
);

export const TIER_BY_NAME = Object.freeze(
  Object.fromEntries(ROLE_TIERS.map((tier) => [tier.name, tier]))
);

export const TIER_BY_DEPARTMENT = Object.freeze(
  ROLE_DEPARTMENTS.reduce((acc, department) => {
    acc[department.key] = ROLE_TIERS.filter((tier) => tier.department === department.key);
    return acc;
  }, {})
);

export const STAFF_ROLE_NAMES = Object.freeze(
  ROLE_TIERS.filter((tier) => tier.staff).map((tier) => tier.name)
);

/** Tier keys, highest first. */
export const ROLE_TIER_KEYS = Object.freeze(ROLE_TIERS.map((tier) => tier.key));

/** Supplemental specs including their display fields, for setup and docs. */
export const SUPPLEMENTAL_ROLES = Object.freeze(
  SUPPLEMENTAL_ROLE_SPECS.map((role) => ({
    key: role.key,
    name: role.name,
    color: role.color,
    description: role.description,
  }))
);

/** Canonical tier for a role name (including legacy aliases), or null. */
export function tierForRoleName(name) {
  if (!name) return null;
  const clean = String(name).trim();
  if (TIER_BY_NAME[clean]) return TIER_BY_NAME[clean];
  const alias = ROLE_ALIASES[clean];
  return alias ? TIER_BY_KEY[alias] : null;
}

/** Supplemental (non-ladder) role spec for a role name, or null. */
export function supplementalForRoleName(name) {
  if (!name) return null;
  const clean = String(name).trim();
  return SUPPLEMENTAL_ROLE_SPECS.find((role) => role.name === clean) ?? null;
}

/** Highest canonical tier represented in a collection of role names. */
export function highestTierForRoleNames(names) {
  let best = null;
  for (const name of names ?? []) {
    const tier = tierForRoleName(name);
    if (!tier) continue;
    if (!best || tier.rank > best.rank) best = tier;
  }
  return best;
}

export function isStaffTier(tier) {
  return Boolean(tier && tier.staff);
}

/** May this tier act on other members (warn, timeout, kick, ban)? */
export function canModerateAsTier(tier) {
  return Boolean(tier && tier.moderates);
}

/** May this tier assign and remove hierarchy roles through the bot? */
export function canManageRolesAsTier(tier) {
  return Boolean(tier && tier.managesRoles);
}

export function permissionsForTier(tierOrKey) {
  const tier =
    typeof tierOrKey === 'string'
      ? TIER_BY_KEY[tierOrKey] ?? tierForRoleName(tierOrKey)
      : tierOrKey;
  return tier?.permissions ?? [];
}

export function isMachineOnlyRoleName(name) {
  const tier = tierForRoleName(name);
  if (tier) return Boolean(tier.automationOnly);
  return Boolean(supplementalForRoleName(name)?.automationOnly);
}

export function isSelfAssignableRoleName(name) {
  return NOTIFICATION_ROLE_NAMES.includes(String(name ?? '').trim());
}

/** Roles a member may grant themselves through the role picker. */
export function canSelfAssignRole(name) {
  return isSelfAssignableRoleName(name);
}

/**
 * Build the reconciliation plan for a guild's current roles.
 *
 * @param {Array<{id:string,name:string,position:number,managed?:boolean,permissions?:bigint|number}>} roles
 * @param {number} botHighestPosition
 * @param {{memberRoleName?: string}|string} [options]
 */
export function planRoleReconciliation(roles, botHighestPosition, options = {}) {
  const list = Array.isArray(roles) ? roles : [];
  const memberRoleName =
    typeof options === 'string' ? options : options?.memberRoleName ?? 'LoftLife Member';

  const byName = new Map();
  for (const role of list) {
    if (!role?.name || role.name === '@everyone') continue;
    if (!byName.has(role.name)) byName.set(role.name, role);
  }

  const renames = [];
  const creates = [];
  const canonical = [];

  // 1. Resolve each canonical tier to an existing role, preferring the exact
  //    canonical name, then a legacy alias, then the configured baseline name.
  for (const tier of ROLE_TIERS) {
    let existing = byName.get(tier.name) ?? null;
    if (!existing) {
      for (const aliasName of ALIASES_BY_TIER[tier.key] ?? []) {
        existing = byName.get(aliasName) ?? null;
        if (existing) break;
      }
    }
    if (!existing && tier.key === 'loftlife-member' && memberRoleName) {
      existing = byName.get(memberRoleName) ?? null;
    }
    if (existing) {
      const canonicalTaken = byName.get(tier.name) ?? null;
      // Only rename when the canonical name is free; otherwise the alias is a
      // duplicate that gets migrated into the tier and removed afterwards.
      if (existing.name !== tier.name && (!canonicalTaken || canonicalTaken.id === existing.id)) {
        renames.push({ roleId: existing.id, from: existing.name, to: tier.name, tier: tier.key });
        existing = { ...existing, name: tier.name };
      }
      canonical.push({ tier, role: existing, created: false });
    } else {
      creates.push(tier);
      canonical.push({ tier, role: null, created: true });
    }
  }

  // 2. Supplemental roles resolve by exact name only; they are created as-is
  //    and never take over an alias.
  const supplementalExisting = [];
  for (const spec of SUPPLEMENTAL_ROLE_SPECS) {
    const existing = byName.get(spec.name) ?? null;
    if (existing) supplementalExisting.push({ spec, role: existing });
  }

  // 3. Everything left over that resolves onto the ladder is either a
  //    duplicate alias or an explicitly obsolete role. Members move to the
  //    replacement tier, then the role is deleted (never while integration
  //    managed, and never for a role we could not resolve a replacement for
  //    while it still has members).
  const consumed = new Set(canonical.map((entry) => entry.role?.id).filter(Boolean));
  for (const entry of supplementalExisting) consumed.add(entry.role.id);
  const obsolete = [];
  for (const role of list) {
    if (!role?.id || consumed.has(role.id) || role.name === '@everyone') continue;
    const tier = tierForRoleName(role.name);
    const explicit = OBSOLETE_ROLES[role.name] ?? null;
    if (!tier && !explicit) continue;

    const into = tier?.key ?? explicit?.into ?? null;
    const replacement = into ? TIER_BY_KEY[into] ?? SUPPLEMENTAL_ROLE_SPECS.find((item) => item.key === into) : null;
    obsolete.push({
      roleId: role.id,
      from: role.name,
      into,
      managed: Boolean(role.managed),
      reason:
        explicit?.reason ??
        (into ? `Duplicate of the ${replacement?.name ?? into} role` : 'Obsolete role'),
      deleteAfterMigration: !role.managed,
    });
  }

  const orderedCount = ROLE_TIERS.length;
  // Founder and Co-Founder are meant to sit above the bot: Discord forbids the
  // bot from editing or moving a role above its own highest role, so those are
  // reconciled by the owner and reported rather than failing the whole run.
  const aboveBot =
    botHighestPosition > 0
      ? canonical.filter((entry) => entry.role && entry.role.position >= botHighestPosition)
      : [];
  const assignableCount = orderedCount - aboveBot.length;
  const lowestPosition = botHighestPosition - 1 - assignableCount + 1;
  const blockers = [];
  const warnings = [];
  if (botHighestPosition <= 1) {
    blockers.push(
      'The LoftLife bot role is at the bottom of the role list, so it cannot manage anything. ' +
        'Move it above the department roles and below Founder and Co-Founder, then retry.'
    );
  }
  if (aboveBot.length > 0) {
    warnings.push(
      `${aboveBot.map((entry) => entry.tier.name).join(', ')} sit at or above the LoftLife bot role, so the bot leaves them untouched — ` +
        'they stay above the bot as required and are configured by the owner.'
    );
  }
  if (blockers.length === 0 && lowestPosition < 1) {
    // Discord cannot place 41 roles between the bot and @everyone yet. Create
    // and normalize first, then ask for the bot to be raised, rather than
    // refusing to do anything.
    warnings.push(
      `The bot role is at position ${botHighestPosition}; Discord needs room for all ${orderedCount} LoftLife roles below it. ` +
        'Roles will be created and normalized now — drag the LoftLife bot role above the department roles (below Founder and Co-Founder) and run /update again to apply the order.'
    );
  }

  return {
    canonical,
    supplemental: supplementalExisting,
    renames,
    creates,
    obsolete,
    // Kept for older callers/tests: obsolete entries are the old "leftovers".
    leftovers: obsolete,
    orderedCount,
    aboveBot,
    highestAssignablePosition: botHighestPosition - 1,
    positioningBlocked: lowestPosition < 1,
    blockers,
    warnings,
  };
}

/**
 * Positions for the canonical ladder, then any obsolete role that could not be
 * deleted, all descending from just below the bot's highest role.
 */
export function orderedRoleIds(plan, { resolvedRoles = {} } = {}) {
  const ids = [];
  for (const entry of plan.canonical) {
    const id = entry.role?.id ?? resolvedRoles[entry.tier.key];
    if (id) ids.push(id);
  }
  for (const entry of plan.obsolete ?? plan.leftovers ?? []) {
    if (entry.deleteAfterMigration) continue;
    ids.push(entry.roleId ?? entry.role?.id);
  }
  return [...new Set(ids.filter(Boolean))];
}

/** Build setPositions payload from an ordered id list. */
export function positionPayload(ids, highestAssignablePosition) {
  return ids.map((id, index) => ({ role: id, position: highestAssignablePosition - index }));
}

/**
 * Whether `actor` may manage `targetRole`.
 *
 * Rules:
 * - The guild owner may manage anything below the bot role.
 * - Founder may be managed by the guild owner or another Founder only.
 * - Only executive leadership may assign hierarchy roles through the bot.
 * - Community/status roles are granted by automation, never by hand.
 * - A tier may only manage strictly lower tiers (no peer or self edits).
 * - Discord's own position rule applies too: the actor's highest role and the
 *   bot's role must both sit above the target.
 */
export function canManageRole(
  { actorTiers, actorIsOwner, actorHighestPosition },
  { targetTier, targetName, targetPosition, botHighestPosition }
) {
  if (actorIsOwner) return { allowed: true };
  if (!targetTier) {
    const supplemental = supplementalForRoleName(targetName);
    if (supplemental) {
      return {
        allowed: false,
        reason: `${supplemental.name} is granted automatically and cannot be assigned by hand.`,
      };
    }
    return { allowed: false, reason: 'That role is outside the LoftLife hierarchy.' };
  }
  if (targetTier.key === 'founder') {
    return {
      allowed: false,
      reason: 'Founder can only be managed by the server owner or another Founder.',
    };
  }
  if (targetTier.automationOnly) {
    return {
      allowed: false,
      reason: `${targetTier.name} is granted automatically from LoftLife and cannot be assigned by hand.`,
    };
  }
  if (!actorTiers) return { allowed: false, reason: 'Your role is not a LoftLife staff tier.' };
  if (!canManageRolesAsTier(actorTiers)) {
    return {
      allowed: false,
      reason: 'Only executive leadership can assign or remove LoftLife roles.',
    };
  }
  if (actorTiers.rank <= targetTier.rank) {
    return { allowed: false, reason: 'You can only manage roles below your own tier.' };
  }
  if (Number.isFinite(actorHighestPosition) && actorHighestPosition <= targetPosition) {
    return {
      allowed: false,
      reason: 'Your Discord role sits below that role; ask an administrator to move it.',
    };
  }
  if (Number.isFinite(botHighestPosition) && botHighestPosition <= targetPosition) {
    return { allowed: false, reason: 'The bot role is below that role, so it cannot assign it.' };
  }
  return { allowed: true };
}

/** True when the tier can act on lower-tier members (kick, ban, timeout). */
export function canModerateMember(actorTiers, targetTiers) {
  if (!actorTiers || !canModerateAsTier(actorTiers)) return false;
  if (!targetTiers) return true;
  if (targetTiers.key === 'founder') return false;
  return actorTiers.rank > targetTiers.rank;
}

/** Human-readable hierarchy used by /update, /help and setup embeds. */
export function describeHierarchy() {
  return ROLE_TIERS.map((tier, index) => `${index + 1}. ${tier.name}`).join('\n');
}

/** Hierarchy grouped by department, for embeds that need readable headings. */
export function describeHierarchyBySection() {
  return ROLE_DEPARTMENTS.map((department) => {
    const lines = TIER_BY_DEPARTMENT[department.key].map((tier) => `• **${tier.name}**`);
    return `**${department.label}**\n${lines.join('\n')}`;
  }).join('\n\n');
}
