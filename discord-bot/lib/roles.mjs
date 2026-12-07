/**
 * LoftLife Discord role hierarchy and permission policy.
 *
 * The canonical ladder is exactly the fifteen tiers below, highest first.
 * Every tier is one role: three leadership tiers, three moderation/support
 * tiers, five community tiers and three events/notification tiers.
 *
 * Discord permissions are attached to the tiers that actually do the work.
 * Unrestricted `Administrator` is granted to Founder only; Directors and
 * Management get narrowly scoped management bits, and community tiers get no
 * permissions at all — their access comes from channel overwrites.
 *
 * Older servers carry plural/short aliases (`Directors`, `Administrators`,
 * `Moderators`, `Support Team`, `Support`, `LoftLife Member`, `Member`) and
 * obsolete roles (`Founders`, `LoftLife Administration`, `Head Administrator`,
 * `Head Admin`, legacy self-assign notification roles). Reconciliation renames
 * aliases in place so role IDs, members and channel overwrites survive, folds
 * members of obsolete roles into the replacement tier, and only then deletes
 * the obsolete role.
 *
 * Nothing in this module talks to the Discord API; the gateway passes in role
 * objects. That keeps ordering, migration and authorization rules unit-tested
 * without a live guild.
 */

/** The four sections the hierarchy is presented in. */
export const ROLE_SECTIONS = Object.freeze([
  { key: 'leadership', label: 'Leadership & Administration' },
  { key: 'moderation', label: 'Moderation & Support' },
  { key: 'community', label: 'Community' },
  { key: 'events', label: 'Events & Notifications' },
]);

/**
 * Canonical tiers, highest first.
 *
 * - `section`    presentation group (see ROLE_SECTIONS)
 * - `rank`       relative authority; higher wins
 * - `staff`      may moderate and use staff tooling
 * - `permissions` Discord permission names, resolved by the gateway
 * - `automationOnly` never assignable through a staff command
 * - `selfAssignable` can be toggled by the member in #choose-your-roles
 */
export const ROLE_TIERS = Object.freeze([
  {
    key: 'founder',
    name: 'Founder',
    section: 'leadership',
    rank: 15,
    color: 0xf1c40f,
    hoist: true,
    staff: true,
    manualOnly: true,
    permissions: ['Administrator'],
  },
  {
    key: 'directors',
    name: 'Directors',
    section: 'leadership',
    rank: 14,
    color: 0x9b59b6,
    hoist: true,
    staff: true,
    permissions: ['ManageRoles', 'ManageChannels', 'ManageThreads', 'ManageEvents', 'ViewAuditLog'],
  },
  {
    key: 'management',
    name: 'Management',
    section: 'leadership',
    rank: 13,
    color: 0x3498db,
    hoist: true,
    staff: true,
    permissions: ['ManageChannels', 'ManageThreads', 'ManageEvents', 'ViewAuditLog'],
  },
  {
    key: 'administrators',
    name: 'Administrators',
    section: 'leadership',
    rank: 12,
    color: 0xe74c3c,
    hoist: true,
    staff: true,
    permissions: [
      'KickMembers',
      'BanMembers',
      'ManageMessages',
      'ModerateMembers',
      'ManageThreads',
      'ViewAuditLog',
    ],
  },
  {
    key: 'head-moderator',
    name: 'Head Moderator',
    section: 'moderation',
    rank: 11,
    color: 0xe67e22,
    hoist: true,
    staff: true,
    permissions: ['ModerateMembers', 'ManageMessages', 'ManageThreads', 'ViewAuditLog'],
  },
  {
    key: 'moderator',
    name: 'Moderator',
    section: 'moderation',
    rank: 10,
    color: 0x2ecc71,
    hoist: true,
    staff: true,
    permissions: ['ModerateMembers', 'ManageMessages', 'ManageThreads'],
  },
  {
    key: 'support-team',
    name: 'Support Team',
    section: 'moderation',
    rank: 9,
    color: 0x1abc9c,
    hoist: true,
    staff: true,
    permissions: ['ManageThreads'],
  },
  {
    key: 'city-creator',
    name: 'City Creator',
    section: 'community',
    rank: 8,
    color: 0x00bcd4,
    hoist: false,
    staff: false,
    automationOnly: true,
    permissions: [],
  },
  {
    key: 'verified-member',
    name: 'Verified Member',
    section: 'community',
    rank: 7,
    color: 0x3498db,
    hoist: false,
    staff: false,
    automationOnly: true,
    permissions: [],
  },
  {
    key: 'loftlife-member',
    name: 'LoftLife Member',
    section: 'community',
    rank: 6,
    color: 0x95a5a6,
    hoist: false,
    staff: false,
    automationOnly: true,
    baseline: true,
    permissions: [],
  },
  {
    key: 'player',
    name: 'Player',
    section: 'community',
    rank: 5,
    color: 0x5865f2,
    hoist: false,
    staff: false,
    automationOnly: true,
    permissions: [],
  },
  {
    key: 'guest',
    name: 'Guest',
    section: 'community',
    rank: 4,
    color: 0x7f8c8d,
    hoist: false,
    staff: false,
    automationOnly: true,
    permissions: [],
  },
  {
    key: 'event-team',
    name: 'Event Team',
    section: 'events',
    rank: 3,
    color: 0xeb459e,
    hoist: false,
    staff: false,
    permissions: ['ManageEvents'],
  },
  {
    key: 'event-notifications',
    name: 'Event Notifications',
    section: 'events',
    rank: 2,
    color: 0x9b59b6,
    hoist: false,
    staff: false,
    selfAssignable: true,
    permissions: [],
  },
  {
    key: 'update-notifications',
    name: 'Update Notifications',
    section: 'events',
    rank: 1,
    color: 0x5865f2,
    hoist: false,
    staff: false,
    selfAssignable: true,
    permissions: [],
  },
]);

/** Old names mapped onto the canonical tier they always meant. */
export const ROLE_ALIASES = Object.freeze({
  Founders: 'founder',
  Director: 'directors',
  Administrator: 'administrators',
  Moderators: 'moderator',
  Support: 'support-team',
  Member: 'loftlife-member',
  Events: 'event-notifications',
  'Game Nights': 'event-notifications',
  'Development Updates': 'update-notifications',
});

/**
 * Obsolete roles that no longer belong on the ladder. Members are migrated to
 * `into` (a tier key, or null for a role that is only removed when empty)
 * before the role is deleted.
 */
export const OBSOLETE_ROLES = Object.freeze({
  'Head Administrator': { into: 'administrators', reason: 'Administrators now covers this tier' },
  'Head Admin': { into: 'administrators', reason: 'Administrators now covers this tier' },
  'LoftLife Administration': {
    into: 'administrators',
    reason: 'Folded into the Administrators leadership tier',
  },
  'Creator Community': {
    into: null,
    reason: 'Replaced by City Creator, which the LoftLife backend authorizes',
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
  ROLE_TIERS.filter((tier) => tier.selfAssignable).map((tier) => ({
    key: tier.key,
    name: tier.name,
    color: tier.color,
    description:
      tier.key === 'event-notifications'
        ? 'Opt in to upcoming LoftLife community events'
        : 'Opt in to LoftLife development and release updates',
  }))
);

export const NOTIFICATION_ROLE_NAMES = Object.freeze(
  SELF_ASSIGNABLE_ROLES.map((role) => role.name)
);

/** Community/status roles that are granted by automation, never by a command. */
export const AUTOMATION_ROLE_NAMES = Object.freeze(
  ROLE_TIERS.filter((tier) => tier.automationOnly).map((tier) => tier.name)
);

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

export const STAFF_ROLE_NAMES = Object.freeze(
  ROLE_TIERS.filter((tier) => tier.staff).map((tier) => tier.name)
);

/** Old exports kept so existing imports keep working. */
export const SUPPLEMENTAL_ROLES = Object.freeze(
  ROLE_TIERS.filter((tier) => !tier.staff && !tier.manualOnly).map((tier) => ({
    key: tier.key,
    name: tier.name,
    color: tier.color,
    description: tier.name,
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

export function permissionsForTier(tierOrKey) {
  const tier =
    typeof tierOrKey === 'string'
      ? TIER_BY_KEY[tierOrKey] ?? tierForRoleName(tierOrKey)
      : tierOrKey;
  return tier?.permissions ?? [];
}

export function isMachineOnlyRoleName(name) {
  const tier = tierForRoleName(name);
  return Boolean(tier?.automationOnly);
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

  // 2. Everything left over that resolves onto the ladder is either a
  //    duplicate alias or an explicitly obsolete role. Members move to the
  //    replacement tier, then the role is deleted (never while integration
  //    managed, and never for a role we could not resolve a replacement for
  //    while it still has members).
  const consumed = new Set(canonical.map((entry) => entry.role?.id).filter(Boolean));
  const obsolete = [];
  for (const role of list) {
    if (!role?.id || consumed.has(role.id) || role.name === '@everyone') continue;
    const tier = tierForRoleName(role.name);
    const explicit = OBSOLETE_ROLES[role.name] ?? null;
    if (!tier && !explicit) continue;

    const into = tier?.key ?? explicit?.into ?? null;
    obsolete.push({
      roleId: role.id,
      from: role.name,
      into,
      managed: Boolean(role.managed),
      reason:
        explicit?.reason ??
        (into
          ? `Duplicate of the ${TIER_BY_KEY[into]?.name ?? into} role`
          : 'Obsolete role'),
      deleteAfterMigration: !role.managed,
    });
  }

  const orderedCount = ROLE_TIERS.length;
  const lowestPosition = botHighestPosition - 1 - orderedCount + 1;
  const blockers = [];
  if (botHighestPosition <= 1) {
    blockers.push('The bot role is below every other role; move it above Founder.');
  }
  if (lowestPosition < 1) {
    blockers.push(
      'The bot role is too low to place the full LoftLife hierarchy above the remaining server roles.'
    );
  }

  return {
    canonical,
    renames,
    creates,
    obsolete,
    // Kept for older callers/tests: obsolete entries are the old "leftovers".
    leftovers: obsolete,
    supplemental: [],
    orderedCount,
    highestAssignablePosition: botHighestPosition - 1,
    blockers,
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
 * - Community/status roles are granted by automation, never by hand.
 * - A staff tier may only manage strictly lower tiers (no peer or self edits).
 * - Discord's own position rule applies too: the actor's highest role and the
 *   bot's role must both sit above the target.
 */
export function canManageRole(
  { actorTiers, actorIsOwner, actorHighestPosition },
  { targetTier, targetPosition, botHighestPosition }
) {
  if (actorIsOwner) return { allowed: true };
  if (!targetTier) return { allowed: false, reason: 'That role is outside the LoftLife hierarchy.' };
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
  const best = actorTiers;
  if (!best || !isStaffTier(best)) {
    return { allowed: false, reason: 'Your role is not a LoftLife staff tier.' };
  }
  if (best.rank <= targetTier.rank) {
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
  if (!isStaffTier(actorTiers)) return false;
  if (!targetTiers) return true;
  if (targetTiers.key === 'founder') return false;
  return actorTiers.rank > targetTiers.rank;
}

/** Human-readable hierarchy used by /update, /help and setup embeds. */
export function describeHierarchy() {
  return ROLE_TIERS.map((tier, index) => `${index + 1}. ${tier.name}`).join('\n');
}

/** Hierarchy grouped by section, for embeds that need readable headings. */
export function describeHierarchyBySection() {
  return ROLE_SECTIONS.map((section) => {
    const lines = ROLE_TIERS.filter((tier) => tier.section === section.key).map(
      (tier) => `• **${tier.name}**`
    );
    return `**${section.label}**\n${lines.join('\n')}`;
  }).join('\n\n');
}
