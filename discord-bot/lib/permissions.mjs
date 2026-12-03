/**
 * Server-side authorization for commands and moderation.
 *
 * Discord's `defaultMemberPermissions` hides commands but does not enforce
 * them, and the guild owner can edit it. Every check here therefore re-reads
 * the acting member's real roles and the target's position before acting.
 */
import {
  ROLE_TIERS,
  TIER_BY_KEY,
  canManageRole,
  canModerateMember,
  highestTierForRoleNames,
  isStaffTier,
  tierForRoleName,
} from './roles.mjs';

/** @returns {object|null} highest canonical tier the member holds */
export function memberTier(member) {
  if (!member) return null;
  const names = member.roles?.cache
    ? member.roles.cache.map((role) => role.name)
    : (member.roleNames ?? []);
  return highestTierForRoleNames(names);
}

/** Founder-level: the guild owner, an actual Founder, or a Discord Administrator. */
export function isPlatformAdmin(member, guild) {
  if (!member) return false;
  if (guild?.ownerId && member.id === guild.ownerId) return true;
  const tier = memberTier(member);
  if (tier?.key === 'founder') return true;
  return Boolean(member.permissions?.has?.('Administrator'));
}

/**
 * Check that the actor may run a command requiring `minTier`.
 * Members without any LoftLife staff role can still run member commands.
 */
export function authorize({ member, guild, minTier }) {
  const tier = memberTier(member);
  const required = TIER_BY_KEY[minTier];
  if (!required) return { allowed: false, tier, reason: 'Unknown permission level.' };
  if (required.key === 'member') return { allowed: true, tier };
  if (isPlatformAdmin(member, guild)) return { allowed: true, tier };
  if (!isStaffTier(tier)) {
    return {
      allowed: false,
      tier,
      reason: `This command requires ${required.name} or higher.`,
    };
  }
  if (tier.rank < required.rank) {
    return {
      allowed: false,
      tier,
      reason: `This command requires ${required.name} or higher (you are ${tier.name}).`,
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
    return 'Founder accounts are protected and can only be actioned by the server owner.';
  }

  if (target.bot && action !== 'warn') {
    return 'Bots can only be warned, not moderated.';
  }

  if (actor.id !== guild.ownerId) {
    if (!isStaffTier(actorTier)) return 'You do not have a LoftLife staff role.';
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

/** Role-assignment check that also verifies the bot can act on the role. */
export function checkRoleAssignment({ actor, targetRole, guild, botMember }) {
  return canManageRole(
    {
      actorTiers: memberTier(actor),
      actorIsOwner: actor?.id === guild.ownerId,
      actorHighestPosition: highestPosition(actor),
    },
    {
      targetTier: tierForRoleName(targetRole?.name),
      targetPosition: targetRole?.position ?? 0,
      botHighestPosition: highestPosition(botMember),
    }
  );
}

/** Whether an actor may see another member's linked account details. */
export function canViewLinkDetails(actor) {
  return isStaffTier(memberTier(actor));
}

export function tierName(tier) {
  return tier?.name ?? 'No LoftLife tier';
}

export { ROLE_TIERS };
