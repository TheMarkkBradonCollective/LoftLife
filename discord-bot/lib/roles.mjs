/**
 * The official FRIENDR Discord role hierarchy.
 *
 * Exactly eight roles, highest first, each carrying the `LoftLife | ` prefix:
 *
 *   1. LoftLife | Founder
 *   2. LoftLife | Director
 *   3. LoftLife | Management
 *   4. LoftLife | Administrator
 *   5. LoftLife | Moderator
 *   6. LoftLife | Support
 *   7. LoftLife | City Creator
 *   8. LoftLife | Member
 *
 * The six staff roles are the same six roles the in-game administration system
 * uses (`founder`, `director`, `management`, `administrator`, `moderator`,
 * `support`), so the two surfaces cannot describe different authority models.
 * City Creator and Member are the two community roles; City Creator is
 * authorized by approved city ownership on the platform, never by hand.
 *
 * Permission policy (least privilege):
 * - `Administrator` belongs to Founder alone. No other role — staff included —
 *   receives it.
 * - `ManageRoles` belongs to Founder, Director and Management, because those
 *   are the tiers the platform lets appoint staff. Nobody can grant a role at
 *   or above their own tier, and Founder is owner-only.
 * - Moderators can time members out and clean up messages; they cannot kick or
 *   ban. Kick/ban belong to Administrator and above, and the command layer also
 *   demands the capability bit, not just the rank.
 * - Support carries thread management for tickets and no member moderation.
 * - City Creator and Member carry no permissions at all; their access comes
 *   from channel overwrites.
 *
 * Older servers carried a much larger ladder (41 roles plus aliases and
 * notification opt-ins). `ROLE_ALIASES` maps every one of those names onto the
 * role it now means, so reconciliation renames in place where possible,
 * migrates members, and only then retires the old role. Nothing with history
 * is deleted while members remain, and integration-managed roles are kept.
 *
 * Nothing here talks to Discord; `role-sync.mjs` applies the plan.
 */

export const ROLE_PREFIX = 'LoftLife | ';

const hex = (value) => Number.parseInt(String(value).replace('#', ''), 16);

/**
 * The shared FRIENDR palette. These are the same shades the platform
 * administration surfaces use for the same six staff tiers, so a member sees
 * one identity across the game and Discord. Every role has its own colour.
 */
export const ROLE_COLORS = Object.freeze({
  founder: 'FF4FA3',
  director: 'F35FB7',
  management: 'E772CB',
  administrator: '63B0EF',
  moderator: '51A3E7',
  support: '428FDD',
  'city-creator': 'A5A5EF',
  member: '386FC6',
});

/** Compact platform staff mapping: platform role id → Discord tier key. */
export const PLATFORM_STAFF_TO_TIER = Object.freeze({
  founder: 'founder',
  director: 'director',
  management: 'management',
  administrator: 'administrator',
  admin: 'administrator',
  moderator: 'moderator',
  support: 'support',
  staff: 'support',
});

/** Role groups used by channel overwrites and by the tests. */
export const ROLE_GROUP = Object.freeze({
  founder: ['LoftLife | Founder'],
  leadership: ['LoftLife | Founder', 'LoftLife | Director', 'LoftLife | Management'],
  administration: ['LoftLife | Administrator'],
  moderation: [
    'LoftLife | Founder',
    'LoftLife | Director',
    'LoftLife | Management',
    'LoftLife | Administrator',
    'LoftLife | Moderator',
  ],
  support: [
    'LoftLife | Founder',
    'LoftLife | Director',
    'LoftLife | Management',
    'LoftLife | Administrator',
    'LoftLife | Support',
  ],
  staff: [
    'LoftLife | Founder',
    'LoftLife | Director',
    'LoftLife | Management',
    'LoftLife | Administrator',
    'LoftLife | Moderator',
    'LoftLife | Support',
  ],
  cityCreator: ['LoftLife | City Creator'],
  member: ['LoftLife | Member'],
});

/** Departments used for headings in embeds and documentation. */
export const ROLE_DEPARTMENTS = Object.freeze([
  { key: 'leadership', label: 'Leadership' },
  { key: 'administration', label: 'Administration' },
  { key: 'moderation', label: 'Moderation' },
  { key: 'support', label: 'Support' },
  { key: 'creators', label: 'City Creators' },
  { key: 'community', label: 'Community' },
]);

const STAFF_KEYS = new Set(['founder', 'director', 'management', 'administrator', 'moderator', 'support']);

/** Tiers that may act on members (warn, timeout, kick, ban). */
const MODERATING_KEYS = new Set(['founder', 'director', 'management', 'administrator', 'moderator']);

/** Tiers that may assign and remove hierarchy roles through the bot. */
const ROLE_MANAGER_KEYS = new Set(['founder', 'director', 'management']);

/**
 * Which tiers each manager may appoint. Mirrors the platform's appointment
 * rules: a Director appoints Management downwards; Management appoints
 * Moderator and Support. Nobody appoints Founder (owner only) and City Creator
 * is granted by the platform from approved city ownership.
 */
export const ASSIGNABLE_TARGETS = Object.freeze({
  founder: ['director', 'management', 'administrator', 'moderator', 'support'],
  director: ['management', 'administrator', 'moderator', 'support'],
  management: ['moderator', 'support'],
});

/* ------------------------------ permissions ------------------------------ */

const DIRECTOR_PERMISSIONS = [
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
const MANAGEMENT_PERMISSIONS = [
  'ManageRoles',
  'ManageChannels',
  'ManageMessages',
  'ModerateMembers',
  'KickMembers',
  'ManageThreads',
  'ManageEvents',
  'ViewAuditLog',
];
const ADMINISTRATOR_PERMISSIONS = [
  'ManageChannels',
  'ManageMessages',
  'ModerateMembers',
  'KickMembers',
  'BanMembers',
  'ManageThreads',
  'ViewAuditLog',
];
const MODERATOR_PERMISSIONS = ['ManageMessages', 'ModerateMembers', 'ManageThreads'];
const SUPPORT_PERMISSIONS = ['ManageThreads'];

/* ------------------------------- the ladder ------------------------------ */

const TIER_DEFINITIONS = [
  {
    key: 'founder',
    department: 'leadership',
    color: ROLE_COLORS.founder,
    permissions: ['Administrator'],
    hoist: true,
    duties: 'Owns FRIENDR and the server; the only role with Administrator.',
    extra: { manualOnly: true },
  },
  {
    key: 'director',
    department: 'leadership',
    color: ROLE_COLORS.director,
    permissions: DIRECTOR_PERMISSIONS,
    hoist: true,
    duties: 'Leadership oversight and staff appointments (Management and below).',
  },
  {
    key: 'management',
    department: 'leadership',
    color: ROLE_COLORS.management,
    permissions: MANAGEMENT_PERMISSIONS,
    hoist: true,
    duties: 'Daily operations; appoints Moderators and Support.',
  },
  {
    key: 'administrator',
    department: 'administration',
    color: ROLE_COLORS.administrator,
    permissions: ADMINISTRATOR_PERMISSIONS,
    hoist: true,
    duties: 'Administration channels, reports, kicks and bans. No role assignment.',
  },
  {
    key: 'moderator',
    department: 'moderation',
    color: ROLE_COLORS.moderator,
    permissions: MODERATOR_PERMISSIONS,
    hoist: true,
    duties: 'Moderation channels, timeouts and message cleanup. No kicks or bans.',
  },
  {
    key: 'support',
    department: 'support',
    color: ROLE_COLORS.support,
    permissions: SUPPORT_PERMISSIONS,
    hoist: true,
    duties: 'Support tickets and player help. No member moderation.',
  },
  {
    key: 'city-creator',
    department: 'creators',
    color: ROLE_COLORS['city-creator'],
    permissions: [],
    hoist: true,
    duties: 'Approved city owner. Granted from approved city ownership only.',
    extra: { automationOnly: true },
  },
  {
    key: 'member',
    department: 'community',
    color: ROLE_COLORS.member,
    permissions: [],
    hoist: false,
    duties: 'Community member. Baseline role; no permissions, channel access only.',
    extra: { automationOnly: true, baseline: true },
  },
];

/** The official eight-role ladder, highest first. */
export const ROLE_TIERS = Object.freeze(
  TIER_DEFINITIONS.map((definition, index) => {
    const { extra = {}, ...rest } = definition;
    return Object.freeze({
      ...rest,
      name: `${ROLE_PREFIX}${titleFor(rest.key)}`,
      color: hex(rest.color),
      rank: TIER_DEFINITIONS.length - index,
      staff: STAFF_KEYS.has(rest.key),
      moderates: MODERATING_KEYS.has(rest.key),
      managesRoles: ROLE_MANAGER_KEYS.has(rest.key),
      mentionable: false,
      ...extra,
    });
  })
);

function titleFor(key) {
  switch (key) {
    case 'founder':
      return 'Founder';
    case 'director':
      return 'Director';
    case 'management':
      return 'Management';
    case 'administrator':
      return 'Administrator';
    case 'moderator':
      return 'Moderator';
    case 'support':
      return 'Support';
    case 'city-creator':
      return 'City Creator';
    case 'member':
    default:
      return 'Member';
  }
}

/**
 * Old names, mapped onto the role they now mean. Every name from the previous
 * 41-role ladder is here, so a legacy server converges on the eight roles
 * instead of keeping parallel duplicates.
 */
export const ROLE_ALIASES = Object.freeze({
  // Direct spellings and plurals.
  Founders: 'founder',
  'LoftLife Founder': 'founder',
  'FRIENDR Founder': 'founder',
  Directors: 'director',
  'LoftLife Director': 'director',
  'FRIENDR Director': 'director',
  Management: 'management',
  Managers: 'management',
  Administrator: 'administrator',
  Administrators: 'administrator',
  Admin: 'administrator',
  Admins: 'administrator',
  Moderator: 'moderator',
  Moderators: 'moderator',
  'Support Team': 'support',
  Support: 'support',
  'Support Agent': 'support',
  'Senior Support': 'support',
  'Trial Support': 'support',
  'Head of Support': 'support',
  'Assistant Head of Support': 'support',
  CityCreator: 'city-creator',
  'City Creators': 'city-creator',
  'Creator Community': 'city-creator',
  Member: 'member',
  Members: 'member',
  'LoftLife Member': 'member',
  'FRIENDR Member': 'member',
  'Verified Member': 'member',
  Player: 'member',
  Guest: 'member',

  // Previous executive tiers.
  'Co-Founder': 'director',
  'Executive Director': 'director',
  'Assistant Director': 'director',
  'LoftLife Administration': 'director',
  'FRIENDR Administration': 'director',

  // Previous development tiers: no development role exists in the official
  // hierarchy, so those staff fold into Support, which has staff visibility
  // and no member moderation.
  'Head Developer': 'support',
  'Lead Developer': 'support',
  'Senior Developer': 'support',
  Developer: 'support',
  'Junior Developer': 'support',
  'Frontend Developer': 'support',
  'Backend Developer': 'support',
  'Game Systems Developer': 'support',
  'UI/UX Designer': 'support',
  '3D Artist': 'support',
  'Technical Artist': 'support',
  'QA Lead': 'support',
  'QA Tester': 'support',

  // Previous administration and moderation tiers.
  'Head Administrator': 'administrator',
  'Head Admin': 'administrator',
  'Assistant Head Administrator': 'administrator',
  'Senior Administrator': 'administrator',
  'Junior Administrator': 'administrator',
  'Head Moderator': 'moderator',
  'Senior Moderator': 'moderator',
  'Trial Moderator': 'moderator',

  // Previous community & operations tiers.
  'Community Manager': 'support',
  'Events Manager': 'support',
  'Event Team': 'support',
  Events: 'support',
  'Content Creator': 'member',
  'Partnership Manager': 'member',

  // Retired opt-in notification roles.
  'Event Notifications': 'member',
  'Update Notifications': 'member',
  'Game Nights': 'member',
  'Development Updates': 'member',
});

/**
 * Roles that are deliberately retired even though an alias may not exist for
 * them. Members are moved to `into` before deletion; a role with no
 * replacement is only removed when empty.
 */
export const OBSOLETE_ROLES = Object.freeze({
  'Creator Community': {
    into: 'city-creator',
    reason: 'Replaced by the LoftLife | City Creator role, which the platform authorizes',
  },
  'Event Notifications': { into: 'member', reason: 'Opt-in notification roles were retired' },
  'Update Notifications': { into: 'member', reason: 'Opt-in notification roles were retired' },
  'Game Nights': { into: 'member', reason: 'Opt-in notification roles were retired' },
  'Development Updates': { into: 'member', reason: 'Opt-in notification roles were retired' },
});

/** Backwards-compatible alias for callers that used the old name. */
export const REDUNDANT_ROLES = Object.freeze(
  Object.fromEntries(
    Object.entries(OBSOLETE_ROLES)
      .filter(([, spec]) => spec.into)
      .map(([name, spec]) => [name, spec.into])
  )
);

/** The hierarchy no longer has self-assignable or supplemental roles. */
export const SUPPLEMENTAL_ROLE_SPECS = Object.freeze([]);
export const SUPPLEMENTAL_ROLES = Object.freeze([]);
export const SELF_ASSIGNABLE_ROLES = Object.freeze([]);
export const NOTIFICATION_ROLE_NAMES = Object.freeze([]);
export const AUTOMATION_ROLE_NAMES = Object.freeze(
  ROLE_TIERS.filter((tier) => tier.automationOnly).map((tier) => tier.name)
);

const ALIASES_BY_TIER = Object.freeze(
  ROLE_TIERS.reduce((acc, tier) => {
    acc[tier.key] = Object.keys(ROLE_ALIASES).filter(
      (name) => ROLE_ALIASES[name] === tier.key && normalizeRoleName(name) !== tier.name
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

/**
 * Normalize a role name so a legacy name, a differently-cased name, or a name
 * that already carries the prefix all resolve to the canonical form. The prefix
 * is stripped repeatedly, so `LoftLife | LoftLife | Founder` can never become a
 * real role.
 */
export function normalizeRoleName(name) {
  let clean = String(name ?? '').trim();
  while (/^loftlife\s*\|\s*/i.test(clean)) {
    clean = clean.replace(/^loftlife\s*\|\s*/i, '').trim();
  }
  clean = clean.replace(/^loftlife\s+/i, '').trim();
  return clean;
}

/** Canonical role name for a tier key. */
export function canonicalRoleName(key) {
  return TIER_BY_KEY[key]?.name ?? null;
}

/** Canonical tier for a role name (including legacy aliases), or null. */
export function tierForRoleName(name) {
  if (!name) return null;
  const clean = normalizeRoleName(name);
  if (!clean) return null;
  const exact = TIER_BY_NAME[`${ROLE_PREFIX}${clean}`];
  if (exact) return exact;
  const byBare = ROLE_TIERS.find((tier) => tier.key === clean.toLowerCase());
  if (byBare) return byBare;
  const alias = ROLE_ALIASES[clean] ?? ROLE_ALIASES[canonicalCase(clean)];
  return alias ? TIER_BY_KEY[alias] : null;
}

/** The canonical casing used by ROLE_ALIASES, for case-insensitive lookup. */
function canonicalCase(name) {
  const lowered = String(name).toLowerCase();
  const found = Object.keys(ROLE_ALIASES).find((key) => key.toLowerCase() === lowered);
  return found ?? name;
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
  return Boolean(tierForRoleName(name)?.automationOnly);
}

export function isSelfAssignableRoleName() {
  return false;
}

export function canSelfAssignRole() {
  return false;
}

/** Tiers this manager may appoint; Founder cannot assign Founder. */
export function assignableTargetKeys(tierOrKey) {
  const key = typeof tierOrKey === 'string' ? tierOrKey : tierOrKey?.key;
  return ASSIGNABLE_TARGETS[key] ?? [];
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
    typeof options === 'string' ? options : options?.memberRoleName ?? TIER_BY_KEY.member.name;

  const byName = new Map();
  for (const role of list) {
    if (!role?.name || role.name === '@everyone') continue;
    if (!byName.has(role.name)) byName.set(role.name, role);
  }

  const renames = [];
  const creates = [];
  const canonical = [];

  // 1. Resolve each canonical tier to an existing role: exact canonical name
  //    first, then an old alias, then the configured baseline name.
  for (const tier of ROLE_TIERS) {
    let existing = byName.get(tier.name) ?? null;
    if (!existing) {
      for (const aliasName of ALIASES_BY_TIER[tier.key] ?? []) {
        existing = byName.get(aliasName) ?? null;
        if (existing) break;
      }
    }
    if (!existing) {
      const loose = [...byName.values()].find(
        (role) => role.name !== tier.name && tierForRoleName(role.name)?.key === tier.key
      );
      existing = loose ?? null;
    }
    if (!existing && tier.key === 'member' && memberRoleName) {
      const configured = byName.get(memberRoleName) ?? null;
      if (configured) existing = configured;
    }
    if (existing) {
      const canonicalTaken = byName.get(tier.name) ?? null;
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

  // 2. Anything left over that resolves onto the ladder is a duplicate of an
  //    official role, or an explicitly retired role. Members move to the
  //    replacement, then the role is deleted (never while integration-managed,
  //    and never when a member could not be migrated).
  const consumed = new Set(canonical.map((entry) => entry.role?.id).filter(Boolean));
  const obsolete = [];
  for (const role of list) {
    if (!role?.id || consumed.has(role.id) || role.name === '@everyone') continue;
    const tier = tierForRoleName(role.name);
    const explicit = OBSOLETE_ROLES[role.name] ?? null;
    if (!tier && !explicit) continue;

    const into = tier?.key ?? explicit?.into ?? null;
    const replacement = into ? TIER_BY_KEY[into] : null;
    obsolete.push({
      roleId: role.id,
      from: role.name,
      into,
      managed: Boolean(role.managed),
      reason:
        explicit?.reason ??
        (into ? `Duplicate of ${replacement?.name ?? into}` : 'Obsolete role'),
      deleteAfterMigration: !role.managed,
    });
  }

  const orderedCount = ROLE_TIERS.length;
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
      'The FRIENDR bot role is at the bottom of the role list, so it cannot manage anything. ' +
        'Move it above the FRIENDR roles in Server Settings → Roles, then retry.'
    );
  }
  if (aboveBot.length > 0) {
    warnings.push(
      `${aboveBot.map((entry) => entry.tier.name).join(', ')} sit at or above the FRIENDR bot role, so the bot leaves them untouched — ` +
        'they are configured by the owner.'
    );
  }
  if (blockers.length === 0 && lowestPosition < 1) {
    warnings.push(
      `The bot role is at position ${botHighestPosition}; Discord needs room for all ${orderedCount} FRIENDR roles below it. ` +
        'Roles are created and normalized now — drag the FRIENDR bot role above the FRIENDR roles and run /update again to apply the order.'
    );
  }

  return {
    canonical,
    supplemental: [],
    renames,
    creates,
    obsolete,
    // Kept for older callers/tests.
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
 * - The guild owner may manage anything the bot can reach.
 * - Founder can only be managed by the server owner or another Founder.
 * - Only Founder, Director and Management may assign hierarchy roles at all,
 *   and only the tiers their appointment scope covers.
 * - City Creator and Member are granted by automation, never by hand.
 * - A tier may only manage strictly lower tiers.
 * - Discord's own position rule applies: actor and bot must sit above target.
 */
export function canManageRole(
  { actorTiers, actorIsOwner, actorHighestPosition },
  { targetTier, targetName, targetPosition, botHighestPosition }
) {
  if (!targetTier) {
    return {
      allowed: false,
      reason: `${targetName ?? 'That role'} is outside the FRIENDR hierarchy.`,
    };
  }
  if (actorIsOwner) return { allowed: true };
  if (targetTier.key === 'founder') {
    return {
      allowed: false,
      reason: 'Founder can only be managed by the server owner.',
    };
  }
  if (targetTier.automationOnly) {
    return {
      allowed: false,
      reason: `${targetTier.name} is granted automatically from FRIENDR and cannot be assigned by hand.`,
    };
  }
  if (!actorTiers) return { allowed: false, reason: 'Your role is not a FRIENDR staff tier.' };
  if (!canManageRolesAsTier(actorTiers)) {
    return { allowed: false, reason: 'Only Founder, Director or Management can assign FRIENDR roles.' };
  }
  if (!assignableTargetKeys(actorTiers).includes(targetTier.key)) {
    return {
      allowed: false,
      reason: `${actorTiers.name} cannot appoint ${targetTier.name}.`,
    };
  }
  if (actorTiers.rank <= targetTier.rank) {
    return { allowed: false, reason: 'You can only manage roles below your own tier.' };
  }
  if (Number.isFinite(actorHighestPosition) && actorHighestPosition <= targetPosition) {
    return {
      allowed: false,
      reason: 'Your Discord role sits below that role; ask the owner to move it.',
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

/** Hierarchy grouped for embeds that need readable headings. */
export function describeHierarchyBySection() {
  return ROLE_DEPARTMENTS.map((department) => {
    const lines = TIER_BY_DEPARTMENT[department.key].map((tier) => `• **${tier.name}**`);
    return `**${department.label}**\n${lines.join('\n')}`;
  }).join('\n\n');
}
