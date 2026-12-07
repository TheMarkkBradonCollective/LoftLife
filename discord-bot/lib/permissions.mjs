/**
 * Server-side authorization for commands, moderation and role assignment.
 *
 * Discord's `defaultMemberPermissions` hides commands but does not enforce
 * them, and a server admin can edit it. Every check here therefore re-reads the
 * acting member's real roles and the target's position before acting.
 *
 * Least privilege: the guild owner and a holder of `LoftLife | Founder` are the
 * only platform administrators. A raw Discord `Administrator` bit on any other
 * role is not authority — commands check the LoftLife tier as well.
 */
import {
  TIER_BY_KEY,
  assignableTargetKeys,
  canManageRole,
  canModerateAsTier,
  canModerateMember,
  highestTierForRoleNames,
  isStaffTier,
  permissionsForTier,
  tierForRoleName,
} from './roles.mjs';

/** @returns {object|null} highest canonical tier the member holds */
export function memberTier(member) {
  if (!member) return null;
  const names = member.roles?.cache
    ? member.roles.cache.map((role) => role.name)
    : member.roleNames ?? [];
  return highestTierForRoleNames(names);
}

/** Founder-level: the guild owner or a holder of the Founder role. */
export function isPlatformAdmin(member, guild) {
  if (!member) return false;
  if (guild?.ownerId && member.id === guild.ownerId) return true;
  return memberTier(member)?.key === 'founder';
}

/** Whether the member holds a tier at least as senior as `minTier`. */
export function hasTierAtLeast(member, minTier) {
  const required = TIER_BY_KEY[typeof minTier === 'string' ? minTier : minTier?.key];
  if (!required) return false;
  const tier = memberTier(member);
  return Boolean(tier && tier.rank >= required.rank);
}

/**
 * Check that the actor may run a command requiring `minTier`.
 *
 * A requirement on a community tier (Member, City Creator) is open to
 * everyone: those tiers are not staff gates.
 */
export function authorize({ member, guild, minTier, capability }) {
  const tier = memberTier(member);
  const required = TIER_BY_KEY[minTier];
  if (!required) return { allowed: false, tier, reason: 'Unknown permission level.' };
  if (!isStaffTier(required)) return { allowed: true, tier };
  if (isPlatformAdmin(member, guild)) return { allowed: true, tier };
  if (!isStaffTier(tier)) {
    return {
      allowed: false,
      tier,
      reason: `This command requires ${required.name} or higher.`,
    };
  }
  // Rank is not authority: support outranks nobody in moderation and must never
  // inherit moderation powers from being staff.
  if (required.moderates && !canModerateAsTier(tier)) {
    return {
      allowed: false,
      tier,
      reason: `Your role does not include moderation powers (${required.name} or higher is required).`,
    };
  }
  if (tier.rank < required.rank) {
    return {
      allowed: false,
      tier,
      reason: `This command requires ${required.name} or higher (you are ${tier.name}).`,
    };
  }
  // A senior tier still needs the capability the command actually uses: a
  // Moderator can time members out but cannot ban.
  if (capability && !permissionsForTier(tier).includes(capability)) {
    return {
      allowed: false,
      tier,
      reason: `${tier.name} does not include the ${capability} permission.`,
    };
  }
  return { allowed: true, tier };
}

/** Highest role position for a member. */
function highestPosition(member) {
  return member?.roles?.highest?.position ?? 0;
}

/**
 * Validate a moderation target. Returns a reason string when the action is
 * refused, so callers can reply with a precise message.
 */
export function checkModerationTarget({ actor, target, guild, botMember, action }) {
  if (!target) return 'That member is not in this server.';
  if (target.id === actor.id) return 'You cannot target yourself.';
  if (target.id === guild.ownerId) return 'The server owner cannot be moderated.';
  if (target.id === botMember?.id) return 'I cannot moderate myself.';

  const actorTier = memberTier(actor);
  const targetTier = memberTier(target);

  // Founder protection: only the guild owner may act on a Founder.
  if (targetTier?.key === 'founder' && actor.id !== guild.ownerId) {
    return 'LoftLife | Founder accounts are protected and can only be actioned by the server owner.';
  }

  if (target.bot && action !== 'warn') {
    return 'Bots can only be warned, not moderated.';
  }

  if (actor.id !== guild.ownerId) {
    if (!isStaffTier(actorTier)) return 'You do not have a LoftLife staff role.';
    if (!canModerateAsTier(actorTier)) return 'Your role does not include moderation powers.';
    if (!canModerateMember(actorTier, targetTier)) {
      return `You cannot ${action} someone at or above your own tier.`;
    }
    if (highestPosition(actor) <= highestPosition(target)) {
      return 'Your Discord role sits below theirs, so Discord would reject this action.';
    }
  }

  if (botMember && highestPosition(botMember) <= highestPosition(target)) {
    return 'My role is below theirs; move the LoftLife bot role higher in Server Settings → Roles.';
  }
  return null;
}

/**
 * Role-assignment check that also verifies the bot can act on the role and
 * that the target tier is not automation-only.
 */
export function checkRoleAssignment({ actor, targetRole, guild, botMember }) {
  return canManageRole(
    {
      actorTiers: memberTier(actor),
      actorIsOwner: actor?.id === guild.ownerId,
      actorHighestPosition: highestPosition(actor),
    },
    {
      targetTier: tierForRoleName(targetRole?.name),
      targetName: targetRole?.name,
      targetPosition: targetRole?.position ?? 0,
      botHighestPosition: highestPosition(botMember),
    }
  );
}

/** Staff may look up another member's link; everyone may view their own. */
export function canViewLinkDetails(member) {
  return isStaffTier(memberTier(member));
}

/** May this member appoint at least one tier? Used to show staff panels. */
export function canAssignAnyRole(member) {
  const tier = memberTier(member);
  return Boolean(tier && assignableTargetKeys(tier).length > 0);
}

/** Self-assignment is no longer part of the hierarchy. */
export function checkSelfAssignment() {
  return { allowed: false, reason: 'LoftLife roles are never self-assigned.' };
}
