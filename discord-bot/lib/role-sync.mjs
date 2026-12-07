/**
 * Apply the role plan from `roles.mjs` to a live guild.
 *
 * Safety rules:
 * - Founder is created when missing but never assigned automatically.
 * - Aliases and every legacy ladder role are migrated member-by-member, then
 *   the old role is deleted. A duplicate with the canonical name is renamed in
 *   place so its ID, members and channel overwrites survive.
 * - A role managed by an integration, or one whose members could not all be
 *   migrated, is retained and reported instead of removed.
 * - @everyone and roles outside the LoftLife hierarchy are never touched.
 * - After writing, the gateway reads colours, permissions and order back from
 *   Discord and reports any mismatch rather than assuming success.
 */
import { PermissionFlagsBits } from 'discord.js';
import {
  ROLE_TIERS,
  SUPPLEMENTAL_ROLE_SPECS,
  TIER_BY_KEY,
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
 * Migrate every member of a legacy role into its replacement.
 * Returns whether the role is now empty and whether any member failed.
 */
async function migrateObsoleteRole({ guild, entry, targetRole, report }) {
  const legacy = liveRole(guild, entry.roleId);
  if (!legacy) return { migrated: 0, empty: true, failed: 0 };
  let migrated = 0;
  let failed = 0;
  for (const member of [...(legacy.members?.values?.() ?? [])]) {
    if (member.id === guild.ownerId) continue;
    try {
      // A member who already holds the replacement still has to lose the
      // legacy role, otherwise the old role can never be retired.
      if (!targetRole || !member.roles?.cache?.has(targetRole.id)) {
        if (targetRole) {
          await member.roles.add(targetRole, `LoftLife hierarchy: ${entry.from} → ${targetRole.name}`);
        }
      }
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
      report.kept.push(
        `${entry.from}: could not migrate ${member.user?.tag ?? member.id} (${error.message})`
      );
    }
  }
  const remaining = legacy.members?.size ?? 0;
  return { migrated, failed, empty: remaining === 0 };
}

export async function reconcileRoles(
  guild,
  botMember,
  { memberRoleName = TIER_BY_KEY.member.name, logger } = {}
) {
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
    colorIssues: [],
    hierarchy: [],
    warnings: [...plan.warnings],
    orderedCorrectly: false,
    audit: [],
  };

  // 1. Rename aliases in place before creating anything, so a fresh run never
  //    produces both `LoftLife | Moderator` and `Moderators`.
  for (const rename of plan.renames) {
    const role = liveRole(guild, rename.roleId);
    if (!role) continue;
    await role.setName(rename.to, 'LoftLife role hierarchy: canonical name');
    report.renamed.push(`${rename.from} → ${rename.to}`);
    report.audit.push({ action: 'role.renamed', detail: `${rename.from} → ${rename.to}` });
  }

  // 2. Create missing tiers and normalize name, colour, hoist and permissions.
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

  // 2b. Supplemental roles (none in the eight-role model) stay supported so an
  //     older deployment does not crash on the shared code path.
  for (const spec of SUPPLEMENTAL_ROLE_SPECS) {
    const existing = guild.roles.cache.find((role) => role.name === spec.name) ?? null;
    if (existing) {
      resolved[spec.key] = existing.id;
      continue;
    }
    const created = await guild.roles.create({
      name: spec.name,
      color: spec.color,
      hoist: false,
      mentionable: false,
      permissions: permissionBits(spec.permissions ?? []),
      reason: 'LoftLife working role',
    });
    resolved[spec.key] = created.id;
    report.created.push(spec.name);
    report.audit.push({ action: 'role.created', detail: spec.name });
  }

  // 3. Migrate legacy/duplicate roles, verify, then delete them.
  if (plan.obsolete.length > 0) {
    await guild.members.fetch().catch(() => null);
    await guild.roles.fetch().catch(() => null);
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
      report.audit.push({ action: 'role.deleted', detail: `${entry.from} → ${entry.into}` });
    } catch (error) {
      report.retained.push(`${entry.from}: delete failed (${error.message})`);
    }
  }

  // 4. Position the ladder. Canonical tiers stay contiguous at the top. When
  //    Discord has no room yet (the bot role is still low) the roles are
  //    created and normalized; the order is applied on the next run.
  await guild.roles.fetch();
  const ids = orderedRoleIds(plan, { resolvedRoles: resolved }).filter((id) => !aboveBotIds.has(id));
  if (plan.positioningBlocked) {
    report.kept.push(
      'Role order was not applied: Discord needs room below the bot role for every LoftLife role. ' +
        'Raise the bot role above the LoftLife roles, then run /update again.'
    );
  } else {
    await guild.roles.setPositions(
      positionPayload(ids, plan.highestAssignablePosition),
      'LoftLife official role hierarchy'
    );
  }

  // 5. Read back the real order, colours and permissions, so the reply reflects
  //    Discord rather than intent.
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
    const color = Number(role.color ?? 0);
    if (color !== tier.color) {
      report.colorIssues.push(
        `${tier.name}: expected #${tier.color.toString(16).padStart(6, '0').toUpperCase()}`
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
    colorIssues: report.colorIssues.length,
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
