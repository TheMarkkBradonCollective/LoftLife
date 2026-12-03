/**
 * LoftLife platform role hierarchy.
 *
 * The canonical ladder is exactly seven tiers, highest first:
 *
 *   1. Founder
 *   2. Director
 *   3. Management
 *   4. Administrator
 *   5. Moderator
 *   6. Support
 *   7. Member
 *
 * Older servers carry plural/short aliases (`Directors`, `Administrators`,
 * `Moderators`, `Support Team`, `LoftLife Member`, `Founders`) and redundant
 * senior duplicates (`Head Administrator`, `Head Moderator`). Reconciliation
 * renames the aliases in place so role IDs, members and permissions survive,
 * folds the redundant duplicates into their canonical tier, and parks any
 * leftover community roles below `Member` so they cannot split the ladder.
 *
 * Nothing in this module talks to the Discord API; the gateway passes in role
 * objects. That keeps the ordering rules unit-testable.
 */

export const ROLE_TIERS = Object.freeze([
  { key: 'founder', name: 'Founder', rank: 7, color: 0xf1c40f, hoist: true, staff: true },
  { key: 'director', name: 'Director', rank: 6, color: 0xe67e22, hoist: true, staff: true },
  { key: 'management', name: 'Management', rank: 5, color: 0xe74c3c, hoist: true, staff: true },
  { key: 'administrator', name: 'Administrator', rank: 4, color: 0xc0392b, hoist: true, staff: true },
  { key: 'moderator', name: 'Moderator', rank: 3, color: 0x5865f2, hoist: true, staff: true },
  { key: 'support', name: 'Support', rank: 2, color: 0x3498db, hoist: false, staff: true },
  { key: 'member', name: 'Member', rank: 1, color: 0x95a5a6, hoist: false, staff: false },
]);

/** Community/status roles that sit below the ladder and are never reordered above it. */
export const SUPPLEMENTAL_ROLES = Object.freeze([
  { key: 'verified', name: 'Verified Member', color: 0x2ecc71, description: 'Linked LoftLife account' },
  { key: 'events', name: 'Event Team', color: 0x1abc9c, description: 'Runs community events' },
  { key: 'guest', name: 'Guest', color: 0x7f8c8d, description: 'No LoftLife account linked' },
]);

/** Old names mapped onto the canonical tier they always meant. */
export const ROLE_ALIASES = Object.freeze({
  Founders: 'founder',
  Directors: 'director',
  Administrators: 'administrator',
  Moderators: 'moderator',
  'Support Team': 'support',
  'LoftLife Member': 'member',
});

/**
 * Redundant senior duplicates. They are migrated (members move to the
 * canonical role) and then parked below the ladder instead of being deleted,
 * so a manual audit can still see what happened.
 */
export const REDUNDANT_ROLES = Object.freeze({
  'Head Administrator': 'administrator',
  'Head Moderator': 'moderator',
});

/** Self-assignable notification roles shown in `#choose-your-roles`. */
export const SELF_ASSIGNABLE_ROLES = Object.freeze([
  { name: 'Events', description: 'Event announcements and activities', color: 0x1abc9c },
  { name: 'Game Nights', description: 'Community game nights', color: 0x3498db },
  { name: 'Development Updates', description: 'LoftLife development news', color: 0x9b59b6 },
  { name: 'Creator Community', description: 'Creator showcases and community projects', color: 0xe67e22 },
]);

export const TIER_BY_KEY = Object.freeze(
  Object.fromEntries(ROLE_TIERS.map((tier) => [tier.key, tier]))
);

export const TIER_BY_NAME = Object.freeze(
  Object.fromEntries(ROLE_TIERS.map((tier) => [tier.name, tier]))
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

/**
 * Discord permissions granted to a tier.
 * Platform tiers are intentionally permission-less; authority is expressed
 * through channel overwrites, not by handing out Administrator.
 */
export function permissionsForTier() {
  return [];
}

/**
 * Build the reconciliation plan for a guild's current roles.
 *
 * @param {Array<{id:string,name:string,position:number,managed?:boolean,permissions?:bigint|number}>} roles
 * @param {number} botHighestPosition
 * @param {string} [memberRoleName] override for the baseline member role
 */
export function planRoleReconciliation(roles, botHighestPosition, memberRoleName = 'Member') {
  const list = Array.isArray(roles) ? roles : [];
  const byName = new Map();
  for (const role of list) {
    if (!role?.name) continue;
    if (!byName.has(role.name)) byName.set(role.name, role);
  }

  const renames = [];
  const creates = [];
  const canonical = [];

  // 1. Resolve each canonical tier to an existing role, preferring the exact
  //    canonical name, then a legacy alias, then the configured member name.
  for (const tier of ROLE_TIERS) {
    let existing = byName.get(tier.name) ?? null;
    if (!existing) {
      const aliasName = Object.keys(ROLE_ALIASES).find(
        (alias) => ROLE_ALIASES[alias] === tier.key
      );
      if (aliasName) existing = byName.get(aliasName) ?? null;
    }
    if (!existing && tier.key === 'member' && memberRoleName !== 'Member') {
      existing = byName.get(memberRoleName) ?? null;
    }
    if (existing) {
      const resolved = byName.get(tier.name) ?? null;
      // Only rename when the canonical name is free; otherwise the alias is
      // a duplicate that gets parked below the ladder instead of clobbering.
      if (existing.name !== tier.name && !resolved) {
        renames.push({ roleId: existing.id, from: existing.name, to: tier.name, tier: tier.key });
        existing = { ...existing, name: tier.name };
      }
      canonical.push({ tier, role: existing, created: false });
    } else {
      creates.push(tier);
      canonical.push({ tier, role: null, created: true });
    }
  }

  // 2. Redundant duplicates: migrate members into the canonical tier, then
  //    park the role. Roles with permissions are left untouched and reported.
  const fold = [];
  for (const [legacyName, tierKey] of Object.entries(REDUNDANT_ROLES)) {
    const role = byName.get(legacyName);
    if (!role) continue;
    const hasPermissions = Number(role.permissions ?? 0) !== 0;
    fold.push({
      roleId: role.id,
      from: legacyName,
      into: tierKey,
      skip: hasPermissions,
      reason: hasPermissions ? 'role still has Discord permissions; migrate manually' : null,
    });
  }

  // 3. Supplemental roles stay, created when missing (except optional ones).
  const supplemental = SUPPLEMENTAL_ROLES.map((spec) => {
    const existing = byName.get(spec.name) ?? null;
    return { spec, role: existing, created: !existing };
  });

  // 4. Any other role that resolves to a canonical tier but was not consumed
  //    is a duplicate alias (for example both `Moderator` and `Moderators`).
  const consumed = new Set(canonical.map((entry) => entry.role?.id).filter(Boolean));
  const leftovers = [];
  for (const role of list) {
    if (consumed.has(role.id)) continue;
    if (SUPPLEMENTAL_ROLES.some((spec) => spec.name === role.name)) continue;
    if (Object.prototype.hasOwnProperty.call(REDUNDANT_ROLES, role.name)) continue;
    const tier = tierForRoleName(role.name);
    if (tier) leftovers.push({ role, tier });
  }

  const orderedCount = ROLE_TIERS.length + supplemental.length + fold.length + leftovers.length;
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
    fold,
    supplemental,
    leftovers,
    orderedCount,
    highestAssignablePosition: botHighestPosition - 1,
    blockers,
  };
}

/**
 * Positions for the canonical ladder, then supplemental roles, then parked
 * duplicates, all descending from just below the bot's highest role.
 */
export function orderedRoleIds(plan, { resolvedRoles = {} } = {}) {
  const ids = [];
  for (const entry of plan.canonical) {
    const id = entry.role?.id ?? resolvedRoles[entry.tier.key];
    if (id) ids.push(id);
  }
  for (const entry of plan.supplemental) {
    const id = entry.role?.id ?? resolvedRoles[entry.spec.key];
    if (id) ids.push(id);
  }
  for (const entry of plan.fold) {
    if (!entry.skip) ids.push(entry.roleId);
  }
  for (const entry of plan.leftovers) ids.push(entry.role.id);
  return [...new Set(ids)];
}

/** Build setPositions payload from an ordered id list. */
export function positionPayload(ids, highestAssignablePosition) {
  return ids.map((id, index) => ({ role: id, position: highestAssignablePosition - index }));
}

/**
 * Whether `actor` may manage `targetRole`.
 *
 * Rules:
 * - The guild owner may manage anything.
 * - Founder may only be managed by the guild owner or another Founder.
 * - A staff tier may only manage strictly lower tiers (no peer or self edits).
 * - Discord's own position rule is additional: the actor's highest role must
 *   sit above the target. The bot's role must also sit above the target.
 */
export function canManageRole({ actorTiers, actorIsOwner, actorHighestPosition }, { targetTier, targetPosition, botHighestPosition }) {
  if (actorIsOwner) return { allowed: true };
  if (!targetTier) return { allowed: false, reason: 'That role is outside the LoftLife hierarchy.' };
  if (targetTier.key === 'founder') {
    return { allowed: false, reason: 'Founder can only be managed by the server owner or another Founder.' };
  }
  const best = actorTiers;
  if (!best || !isStaffTier(best)) {
    return { allowed: false, reason: 'Your role is not a LoftLife staff tier.' };
  }
  if (best.rank <= targetTier.rank) {
    return { allowed: false, reason: 'You can only manage roles below your own tier.' };
  }
  if (Number.isFinite(actorHighestPosition) && actorHighestPosition <= targetPosition) {
    return { allowed: false, reason: 'Your Discord role sits below that role; ask an administrator to move it.' };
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

/** Human-readable hierarchy, used by /update, /help and setup embeds. */
export function describeHierarchy() {
  return ROLE_TIERS.map((tier, index) => `${index + 1}. ${tier.name}`).join('\n');
}
