/**
 * Apply the role hierarchy plan from `roles.mjs` to a live guild.
 *
 * Safety rules:
 * - Founder is created when missing but never assigned automatically.
 * - Aliases are renamed in place so role IDs, members and overwrites survive.
 * - Obsolete roles are migrated member-by-member, verified, and only then
 *   deleted. A role managed by an integration, or one whose members could not
 *   all be migrated, is retained and reported instead of removed.
 * - @everyone and roles outside the LoftLife hierarchy are never touched.
 */
import { PermissionFlagsBits } from 'discord.js';
import {
  ROLE_TIERS,
  SUPPLEMENTAL_ROLE_SPECS,
  orderedRoleIds,
  planRoleReconciliation,
  positionPayload,
} from './roles.mjs';

/** Resolve a list of permission names into Discord's bigint bitfield. */
export function permissionBits(names = [], flags = PermissionFlagsBits) {
  return names.reduce((acc, name) => {
    const bit = flags[name];
    if (bit === undefined) throw new Error(`Unknown Discord permission: ${name}`);
    return acc | BigInt(bit);
  }, 0n);
}

function roleSnapshot(guild) {
  return [...guild.roles.cache.values()].map((role) => ({
    id: role.id,
    name: role.name,
    position: role.position,
    managed: Boolean(role.managed),
    permissions: role.permissions?.bitfield ?? 0n,
  }));
}

function liveRole(guild, id) {
  return id ? guild.roles.cache.get(id) ?? null : null;
}

/**
 * Migrate every member of an obsolete role into its replacement tier.
 * Returns the number migrated and whether the role is now empty.
 */
async function migrateObsoleteRole({ guild, entry, targetRole, report }) {
  const legacy = liveRole(guild, entry.roleId);
  if (!legacy) return { migrated: 0, empty: true, failed: 0 };
  let migrated = 0;
  let failed = 0;
  for (const member of [...legacy.members.values()]) {
    if (member.id === guild.ownerId) continue;
    if (targetRole && member.roles?.cache?.has(targetRole.id)) {
      migrated += 1;
      continue;
    }
    try {
      if (targetRole) await member.roles.add(targetRole, `LoftLife hierarchy: ${entry.from} → ${targetRole.name}`);
      await member.roles.remove(legacy, `LoftLife hierarchy: retired ${entry.from}`);
      if (targetRole && member.roles?.cache && !member.roles.cache.has(targetRole.id)) {
        failed += 1;
        continue;
      }
      migrated += 1;
      report.migrated.push(
        `${member.user?.tag ?? member.id}: ${entry.from} → ${targetRole?.name ?? 'removed'}`
      );
    } catch (error) {
      failed += 1;
      report.kept.push(`${entry.from}: could not migrate ${member.user?.tag ?? member.id} (${error.message})`);
    }
  }
  const remaining = legacy.members?.size ?? 0;
  return { migrated, failed, empty: remaining === 0 };
}

export async function reconcileRoles(guild, botMember, { memberRoleName = 'LoftLife Member', logger } = {}) {
  const botHighest = botMember?.roles?.highest?.position ?? 0;
  const plan = planRoleReconciliation(roleSnapshot(guild), botHighest, { memberRoleName });
  if (plan.blockers.length > 0) {
    throw new Error(plan.blockers[0]);
  }

  const report = {
    created: [],
    renamed: [],
    migrated: [],
    deleted: [],
    retained: [],
    kept: [],
    permissionsApplied: [],
    permissionIssues: [],
    hierarchy: [],
    warnings: [...plan.warnings],
    orderedCorrectly: false,
    audit: [],
  };

  // 1. Rename aliases in place before creating anything, so a fresh run never
  //    produces both `Moderator` and `Moderators`.
  for (const rename of plan.renames) {
    const role = liveRole(guild, rename.roleId);
    if (!role) continue;
    await role.setName(rename.to, 'LoftLife role hierarchy: canonical name');
    report.renamed.push(`${rename.from} → ${rename.to}`);
    report.audit.push({ action: 'role.renamed', detail: `${rename.from} → ${rename.to}` });
  }

  // 2. Create missing canonical tiers and normalize name, colour, hoist and
  //    permissions on every tier.
  const resolved = {};
  const aboveBotIds = new Set((plan.aboveBot ?? []).map((entry) => entry.role?.id).filter(Boolean));
  for (const entry of plan.canonical) {
    const { tier } = entry;
    const desired = permissionBits(tier.permissions);
    const existing = liveRole(guild, entry.role?.id);
    if (existing) {
      if (aboveBotIds.has(existing.id)) {
        // Discord refuses edits on roles above the bot; the owner keeps these.
        resolved[tier.key] = existing.id;
        report.kept.push(`${tier.name}: above the bot role, left unchanged`);
        continue;
      }
      await existing.edit({
        color: tier.color,
        hoist: tier.hoist,
        mentionable: false,
        permissions: desired,
        reason: 'Normalize LoftLife role appearance and permissions',
      });
      resolved[tier.key] = existing.id;
      report.permissionsApplied.push(`${tier.name}: ${tier.permissions.join(', ') || 'none'}`);
      continue;
    }
    const created = await guild.roles.create({
      name: tier.name,
      color: tier.color,
      hoist: tier.hoist,
      mentionable: false,
      permissions: desired,
      reason: 'LoftLife official role hierarchy',
    });
    resolved[tier.key] = created.id;
    report.created.push(tier.name);
    report.permissionsApplied.push(`${tier.name}: ${tier.permissions.join(', ') || 'none'}`);
    report.audit.push({ action: 'role.created', detail: tier.name });
  }

  // 2b. Supplemental roles the platform or the member picker drives. They sit
  //     outside the 41-role ladder and grant no authority.
  for (const spec of SUPPLEMENTAL_ROLE_SPECS) {
    const existing = guild.roles.cache.find((role) => role.name === spec.name) ?? null;
    if (existing) {
      await existing.edit({
        color: spec.color,
        hoist: false,
        mentionable: false,
        permissions: permissionBits(spec.permissions),
        reason: 'Normalize LoftLife working role',
      });
      resolved[spec.key] = existing.id;
      continue;
    }
    const created = await guild.roles.create({
      name: spec.name,
      color: spec.color,
      hoist: false,
      mentionable: false,
      permissions: permissionBits(spec.permissions),
      reason: 'LoftLife working role',
    });
    resolved[spec.key] = created.id;
    report.created.push(spec.name);
    report.audit.push({ action: 'role.created', detail: spec.name });
  }

  // 3. Migrate obsolete/duplicate roles, verify, then delete them.
  if (plan.obsolete.length > 0) {
    await guild.members.fetch().catch(() => null);
  }
  for (const entry of plan.obsolete) {
    const legacy = liveRole(guild, entry.roleId);
    if (!legacy) continue;
    if (entry.managed) {
      report.retained.push(`${entry.from}: integration-managed role, left in place`);
      report.audit.push({ action: 'role.retained', detail: `${entry.from}: integration-managed` });
      continue;
    }
    // A role with no replacement is only removed when nobody holds it. Its
    // members are never silently stripped of their only role.
    if (!entry.into) {
      const holders = legacy.members?.size ?? 0;
      if (holders > 0) {
        report.retained.push(
          `${entry.from}: ${holders} member(s) hold a role with no replacement; migrate manually`
        );
        report.audit.push({ action: 'role.retained', detail: `${entry.from}: members remain` });
        continue;
      }
      try {
        await legacy.delete(`LoftLife hierarchy: retired empty ${entry.from}`);
        report.deleted.push(entry.from);
        report.audit.push({ action: 'role.deleted', detail: `${entry.from}: empty obsolete role` });
      } catch (error) {
        report.retained.push(`${entry.from}: delete failed (${error.message})`);
      }
      continue;
    }

    const targetRole = liveRole(guild, resolved[entry.into]);
    const result = await migrateObsoleteRole({ guild, entry, targetRole, report });

    if (!entry.deleteAfterMigration) {
      report.retained.push(`${entry.from}: deletion disabled`);
      continue;
    }
    if (!targetRole) {
      report.retained.push(`${entry.from}: replacement role is missing`);
      continue;
    }
    if (!result.empty || result.failed > 0) {
      report.retained.push(
        `${entry.from}: ${legacy.members?.size ?? 'some'} member(s) still hold it; migrate manually`
      );
      report.audit.push({ action: 'role.retained', detail: `${entry.from}: members remain` });
      continue;
    }
    try {
      await legacy.delete(`LoftLife hierarchy: retired ${entry.from}`);
      report.deleted.push(entry.from);
      report.audit.push({ action: 'role.deleted', detail: `${entry.from} → ${entry.into ?? 'removed'}` });
    } catch (error) {
      report.retained.push(`${entry.from}: delete failed (${error.message})`);
    }
  }

  // 4. Position the ladder. Canonical tiers stay contiguous at the top. When
  //    Discord has no room yet (the bot role is still low in a young server)
  //    the roles are already created and normalized; the order is applied on
  //    the next run once the bot role has been raised.
  await guild.roles.fetch();
  const ids = orderedRoleIds(plan, { resolvedRoles: resolved }).filter((id) => !aboveBotIds.has(id));
  if (plan.positioningBlocked) {
    report.kept.push(
      'Role order was not applied: Discord needs room below the bot role for every LoftLife role. ' +
        'Raise the bot role above the department roles (below Founder and Co-Founder), then run /update again.'
    );
  } else {
    await guild.roles.setPositions(
      positionPayload(ids, plan.highestAssignablePosition),
      'LoftLife official role hierarchy'
    );
  }

  // 5. Read back the real order and permissions so the reply reflects Discord,
  //    not intent.
  await guild.roles.fetch();
  const canonicalIds = new Set(ROLE_TIERS.map((tier) => resolved[tier.key]).filter(Boolean));
  report.hierarchy = [...guild.roles.cache.values()]
    .filter((role) => canonicalIds.has(role.id))
    .sort((a, b) => b.position - a.position)
    .map((role) => `${role.name} (${role.position})`);

  const aboveBotNames = new Set((plan.aboveBot ?? []).map((entry) => entry.tier.name));
  const expectedOrder = ROLE_TIERS.map((tier) => tier.name).filter((name) => !aboveBotNames.has(name));
  const actualOrder = report.hierarchy
    .map((line) => line.replace(/\s*\(\d+\)$/, ''))
    .filter((name) => !aboveBotNames.has(name));
  report.orderedCorrectly =
    !plan.positioningBlocked && expectedOrder.every((name, index) => actualOrder[index] === name);

  for (const tier of ROLE_TIERS) {
    const id = resolved[tier.key];
    const role = liveRole(guild, id);
    if (!role || aboveBotIds.has(id)) continue;
    const expected = permissionBits(tier.permissions);
    const actual = BigInt(role.permissions?.bitfield ?? 0n);
    if (actual !== expected) {
      report.permissionIssues.push(
        `${tier.name}: expected ${tier.permissions.join(', ') || 'none'}`
      );
    }
  }

  logger?.info('Role hierarchy reconciled', {
    created: report.created.length,
    renamed: report.renamed.length,
    migrated: report.migrated.length,
    deleted: report.deleted.length,
    retained: report.retained.length,
    orderedCorrectly: report.orderedCorrectly,
    permissionIssues: report.permissionIssues.length,
  });

  return report;
}

/** Ensure a single role exists by name without touching permissions elsewhere. */
export async function ensureRole(guild, name, { color, permissions = [], hoist = false } = {}) {
  const existing = guild.roles.cache.find((role) => role.name === name);
  if (existing) return existing;
  const created = await guild.roles.create({
    name,
    color,
    hoist,
    mentionable: false,
    permissions: permissionBits(permissions),
    reason: 'LoftLife setup',
  });
  return created;
}

export { ROLE_TIERS };
