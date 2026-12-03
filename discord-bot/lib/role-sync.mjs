/**
 * Apply the role hierarchy plan from `roles.mjs` to a live guild.
 *
 * Safety rules:
 * - Founder is never created, renamed, archived or assigned automatically.
 * - Aliases are renamed in place so role IDs and members survive.
 * - Redundant senior roles are folded into their canonical tier; a role that
 *   still carries Discord permissions is left alone and reported instead.
 * - Nothing is deleted.
 */
import {
  ROLE_TIERS,
  SUPPLEMENTAL_ROLES,
  orderedRoleIds,
  planRoleReconciliation,
  positionPayload,
} from './roles.mjs';

function roleSnapshot(guild) {
  return [...guild.roles.cache.values()].map((role) => ({
    id: role.id,
    name: role.name,
    position: role.position,
    permissions: role.permissions?.bitfield ?? 0n,
  }));
}

export async function reconcileRoles(guild, botMember, { memberRoleName = 'Member', logger } = {}) {
  const botHighest = botMember?.roles?.highest?.position ?? 0;
  const plan = planRoleReconciliation(roleSnapshot(guild), botHighest, memberRoleName);
  if (plan.blockers.length > 0) {
    throw new Error(plan.blockers[0]);
  }

  const report = {
    created: [],
    renamed: [],
    migrated: [],
    parked: [],
    kept: [],
    hierarchy: [],
  };

  // 1. Rename aliases in place before creating anything, so a fresh run never
  //    produces both `Moderators` and `Moderator`.
  for (const rename of plan.renames) {
    const role = guild.roles.cache.get(rename.roleId);
    if (!role) continue;
    await role.setName(rename.to, 'LoftLife role hierarchy: canonical name');
    report.renamed.push(`${rename.from} → ${rename.to}`);
  }

  // 2. Create missing canonical tiers and normalize appearance. The plan
  //    carries plain snapshots, so always resolve the live role by id.
  const resolved = {};
  for (const entry of plan.canonical) {
    const { tier } = entry;
    const existing = entry.role ? guild.roles.cache.get(entry.role.id) : null;
    if (existing) {
      await existing.edit({
        color: tier.color,
        hoist: tier.hoist,
        mentionable: false,
        reason: 'Normalize LoftLife role appearance',
      });
      resolved[tier.key] = existing.id;
      continue;
    }
    const created = await guild.roles.create({
      name: tier.name,
      color: tier.color,
      hoist: tier.hoist,
      mentionable: false,
      permissions: [],
      reason: 'LoftLife official role hierarchy',
    });
    resolved[tier.key] = created.id;
    report.created.push(tier.name);
  }

  // 3. Supplemental roles (linked badge, event team, guest).
  for (const entry of plan.supplemental) {
    const existing = entry.role ? guild.roles.cache.get(entry.role.id) : null;
    if (existing) {
      resolved[entry.spec.key] = existing.id;
      continue;
    }
    const created = await guild.roles.create({
      name: entry.spec.name,
      color: entry.spec.color,
      hoist: false,
      mentionable: false,
      permissions: [],
      reason: 'LoftLife community role',
    });
    resolved[entry.spec.key] = created.id;
    report.created.push(entry.spec.name);
  }

  // 4. Fold redundant duplicates. Fetch members first so role.members is not
  //    partial when the gateway has not cached everyone.
  const foldable = plan.fold.filter((item) => !item.skip);
  if (foldable.length > 0) {
    await guild.members.fetch().catch(() => null);
    for (const item of foldable) {
      const legacy = guild.roles.cache.get(item.roleId);
      if (!legacy) continue;
      const targetName = ROLE_TIERS.find((tier) => tier.key === item.into)?.name;
      const target = targetName ? guild.roles.cache.find((role) => role.name === targetName) : null;
      if (!target) continue;
      for (const member of legacy.members.values()) {
        if (member.id === guild.ownerId) continue;
        await member.roles.add(target, `LoftLife hierarchy: ${item.from} → ${targetName}`).catch(() => {});
        await member.roles.remove(legacy, `LoftLife hierarchy: folded into ${targetName}`).catch(() => {});
        report.migrated.push(`${member.user.tag}: ${item.from} → ${targetName}`);
      }
      await legacy.setName(`Legacy · ${item.from}`, 'LoftLife hierarchy: redundant role parked').catch(() => {});
      report.parked.push(item.from);
    }
  }
  for (const item of plan.fold.filter((entry) => entry.skip)) {
    report.kept.push(`${item.from} (${item.reason})`);
  }

  // 5. Position the ladder. Canonical tiers stay contiguous at the top.
  const ids = orderedRoleIds(plan, { resolvedRoles: resolved });
  await guild.roles.setPositions(
    positionPayload(ids, plan.highestAssignablePosition),
    'LoftLife official role hierarchy'
  );

  // Read back the real order so the reply reflects Discord, not intent.
  await guild.roles.fetch();
  const canonicalIds = new Set(ROLE_TIERS.map((tier) => resolved[tier.key]).filter(Boolean));
  report.hierarchy = [...guild.roles.cache.values()]
    .filter((role) => canonicalIds.has(role.id))
    .sort((a, b) => b.position - a.position)
    .map((role) => `${role.name} (${role.position})`);

  const expectedOrder = ROLE_TIERS.map((tier) => tier.name);
  const actualOrder = report.hierarchy.map((line) => line.replace(/\s*\(\d+\)$/, ''));
  report.orderedCorrectly = expectedOrder.every((name, index) => actualOrder[index] === name);

  logger?.info('Role hierarchy reconciled', {
    created: report.created.length,
    renamed: report.renamed.length,
    migrated: report.migrated.length,
    orderedCorrectly: report.orderedCorrectly,
  });

  return report;
}

/** Ensure a single role exists by name without touching permissions elsewhere. */
export async function ensureRole(guild, name, { color } = {}) {
  const existing = guild.roles.cache.find((role) => role.name === name);
  if (existing) return existing;
  const created = await guild.roles.create({
    name,
    color,
    hoist: false,
    mentionable: false,
    permissions: [],
    reason: 'LoftLife setup',
  });
  return created;
}

export { ROLE_TIERS, SUPPLEMENTAL_ROLES };
