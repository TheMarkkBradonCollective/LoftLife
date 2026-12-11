/**
 * Read-only audit and verification of a live FRIENDR guild.
 *
 * The gateway never assumes a server matches the plan. This module takes a
 * snapshot of what Discord actually reports (roles, colours, positions,
 * categories, channels and every permission overwrite) and:
 *
 * - builds a human-readable audit of the current state,
 * - proposes the role reconciliation and the channel work `/update` and
 *   `/setup` would perform,
 * - verifies the implemented model: eight roles, correct order and colours,
 *   only Founder with Administrator, staff channels hidden from @everyone and
 *   from the Member role, City Creator limited to creator channels, Support
 *   limited to support channels, and the bot holding the permissions it needs.
 *
 * Nothing here calls a write endpoint; `audit.mjs` uses it against the live
 * guild so an operator can record the "before" state and the permission tests
 * required before changing anything.
 */
import { CATEGORY_ORDER, CHANNEL_SPECS, isPrivateChannel } from './layout.mjs';
import {
  ROLE_COLORS,
  ROLE_PREFIX,
  ROLE_TIERS,
  TIER_BY_KEY,
  planRoleReconciliation,
  tierForRoleName,
} from './roles.mjs';

const CATEGORY_TYPE = 4;

const BOT_PERMISSIONS = Object.freeze([
  'ViewChannel',
  'SendMessages',
  'SendMessagesInThreads',
  'CreatePrivateThreads',
  'ReadMessageHistory',
  'ManageRoles',
  'ManageChannels',
  'ManageMessages',
  'ManageThreads',
  'ModerateMembers',
  'KickMembers',
  'BanMembers',
  'MoveMembers',
  'Connect',
  'Speak',
]);

function permissionNames(permissions) {
  if (!permissions) return [];
  if (typeof permissions.toArray === 'function') return permissions.toArray();
  if (Array.isArray(permissions)) return permissions;
  return [];
}

function overwriteNames(overwrite, guild) {
  const role = guild.roles?.cache?.get?.(overwrite.id);
  const member = guild.members?.cache?.get?.(overwrite.id);
  const name =
    overwrite.id === guild.roles?.everyone?.id
      ? '@everyone'
      : role?.name ?? member?.user?.username ?? overwrite.id;
  return {
    id: overwrite.id,
    type: Number(overwrite.type ?? 0),
    name,
    allow: permissionNames(overwrite.allow),
    deny: permissionNames(overwrite.deny),
  };
}

/** Turn a live guild into a plain snapshot the pure checks can use. */
export function snapshotGuild(guild, botMember) {
  const channels = [...guild.channels.cache.values()];
  const categories = channels
    .filter((channel) => Number(channel.type) === CATEGORY_TYPE)
    .map((channel) => ({
      id: channel.id,
      name: channel.name,
      position: channel.rawPosition ?? channel.position ?? 0,
      overwrites: [...(channel.permissionOverwrites?.cache?.values?.() ?? [])].map((o) =>
        overwriteNames(o, guild)
      ),
    }));

  return {
    capturedAt: new Date().toISOString(),
    guild: {
      id: guild.id,
      name: guild.name,
      ownerId: guild.ownerId,
      memberCount: guild.memberCount,
    },
    roles: [...guild.roles.cache.values()].map((role) => ({
      id: role.id,
      name: role.name,
      color: Number(role.color ?? 0),
      position: role.position ?? 0,
      hoist: Boolean(role.hoist),
      managed: Boolean(role.managed),
      permissions: permissionNames(role.permissions),
      members: role.members?.size ?? null,
    })),
    categories,
    channels: channels
      .filter((channel) => Number(channel.type) !== CATEGORY_TYPE)
      .map((channel) => ({
        id: channel.id,
        name: channel.name,
        type: Number(channel.type),
        parentId: channel.parentId ?? null,
        parentName: channel.parent?.name ?? null,
        position: channel.rawPosition ?? channel.position ?? 0,
        overwrites: [...(channel.permissionOverwrites?.cache?.values?.() ?? [])].map((o) =>
          overwriteNames(o, guild)
        ),
      })),
    bot: botMember
      ? {
          id: botMember.id,
          position: botMember.roles?.highest?.position ?? 0,
          permissions: permissionNames(botMember.permissions),
        }
      : null,
  };
}

function roleByName(snapshot, name) {
  return snapshot.roles.find((role) => role.name === name) ?? null;
}

function channelByName(snapshot, name) {
  return snapshot.channels.find((channel) => channel.name === name) ?? null;
}

function categoryFor(snapshot, channel) {
  return snapshot.categories.find((category) => category.id === channel?.parentId) ?? null;
}

function viewForEveryone(snapshot, channel) {
  const category = categoryFor(snapshot, channel);
  const categoryOverwrite = category?.overwrites.find((o) => o.name === '@everyone');
  const channelOverwrite = channel?.overwrites.find((o) => o.name === '@everyone');
  if (channelOverwrite?.deny.includes('ViewChannel')) return false;
  if (channelOverwrite?.allow.includes('ViewChannel')) return true;
  return !categoryOverwrite?.deny.includes('ViewChannel');
}

function viewForRole(snapshot, channel, roleName) {
  const overwrite = channel?.overwrites.find((o) => o.name === roleName);
  if (overwrite?.deny.includes('ViewChannel')) return false;
  if (overwrite?.allow.includes('ViewChannel')) return true;
  return viewForEveryone(snapshot, channel);
}

function sendForRole(snapshot, channel, roleName) {
  const overwrite = channel?.overwrites.find((o) => o.name === roleName);
  if (overwrite?.deny.includes('SendMessages')) return false;
  if (overwrite?.allow.includes('SendMessages')) return true;
  const everyone = channel?.overwrites.find((o) => o.name === '@everyone');
  if (everyone?.deny.includes('SendMessages')) return false;
  if (everyone?.allow.includes('SendMessages')) return true;
  const category = categoryFor(snapshot, channel);
  return !category?.overwrites.find((o) => o.name === '@everyone')?.deny.includes('SendMessages');
}

/** What `/update` would do to this guild's roles, without doing it. */
export function plannedRoleChanges(snapshot) {
  const plan = planRoleReconciliation(snapshot.roles, snapshot.bot?.position ?? 0);
  return {
    created: plan.creates.map((tier) => tier.name),
    renamed: plan.renames.map((entry) => `${entry.from} → ${entry.to}`),
    retired: plan.obsolete.map((entry) => `${entry.from} → ${entry.to ?? 'removed'}`),
    retained: plan.obsolete.filter((entry) => entry.managed).map((entry) => entry.from),
    warnings: plan.warnings,
    blockers: plan.blockers,
    positioningBlocked: plan.positioningBlocked,
  };
}

/** What `/setup` would still need to create or rename. */
export function plannedChannelChanges(snapshot) {
  const provided = new Set(snapshot.channels.map((channel) => channel.name));
  // The Join-to-Create lobby is created under a configurable display name, so
  // any voice channel inside VOICE LOUNGES satisfies it.
  const lobbyPresent = snapshot.channels.some(
    (channel) => channel.parentName === 'VOICE LOUNGES' && channel.type === 2
  );
  const missing = CHANNEL_SPECS.filter((spec) => {
    if (spec.name === 'create-lobby') return !lobbyPresent;
    return !provided.has(spec.name) && !(spec.legacy ?? []).some((name) => provided.has(name));
  }).map((spec) => spec.category + '/' + spec.name);
  const duplicateNames = [];
  const seen = new Map();
  for (const channel of snapshot.channels) {
    if (!channel.parentId) continue;
    const key = `${channel.parentId}:${channel.name}`;
    if (seen.has(key)) duplicateNames.push(channel.name);
    seen.set(key, channel.id);
  }
  return { missing, duplicateNames };
}

function check(name, pass, detail = '') {
  return { name, pass: Boolean(pass), detail };
}

/** Verify the live guild against the implemented model. */
export function verifyGuild(snapshot) {
  const checks = [];
  const canonicalNames = ROLE_TIERS.map((tier) => tier.name);

  const present = canonicalNames.filter((name) => roleByName(snapshot, name));
  checks.push(
    check(
      'All eight official roles exist',
      present.length === canonicalNames.length,
      `${present.length}/${canonicalNames.length} present${present.length !== canonicalNames.length ? `; missing ${canonicalNames.filter((n) => !present.includes(n)).join(', ')}` : ''}`
    )
  );

  const ordered = snapshot.roles
    .filter((role) => canonicalNames.includes(role.name))
    .sort((a, b) => b.position - a.position)
    .map((role) => role.name);
  checks.push(
    check(
      'Role hierarchy order is correct',
      ordered.length === canonicalNames.length && ordered.every((name, index) => name === canonicalNames[index]),
      ordered.join(' > ') || 'no roles'
    )
  );

  const colourIssues = ROLE_TIERS.filter((tier) => {
    const role = roleByName(snapshot, tier.name);
    return role && role.color !== tier.color;
  }).map(
    (tier) =>
      `${tier.name} is #${roleByName(snapshot, tier.name).color.toString(16).padStart(6, '0')}, expected ${ROLE_COLORS[tier.key]}`
  );
  checks.push(check('Role colours match the FRIENDR palette', colourIssues.length === 0, colourIssues.join('; ')));

  // The role prefix is a contract with the live guild, so it is read from
  // ROLE_PREFIX instead of being spelled out here.
  const prefixPattern = new RegExp(`${ROLE_PREFIX.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'gi');
  const prefixed = snapshot.roles.filter((role) => (role.name.match(prefixPattern) ?? []).length > 1);
  checks.push(
    check(
      'No duplicated role prefix',
      prefixed.length === 0,
      prefixed.map((role) => role.name).join(', ')
    )
  );

  const duplicates = snapshot.roles.filter((role) => {
    if (canonicalNames.includes(role.name)) return false;
    const tier = tierForRoleName(role.name);
    return Boolean(tier) && !role.managed;
  });
  checks.push(
    check(
      'No obsolete roles conflict with the hierarchy',
      duplicates.length === 0,
      duplicates.map((role) => role.name).join(', ')
    )
  );

  const administratorRoles = snapshot.roles.filter((role) => role.permissions.includes('Administrator'));
  checks.push(
    check(
      'Only Founder holds Administrator',
      administratorRoles.length === 1 && administratorRoles[0].name === TIER_BY_KEY.founder.name,
      administratorRoles.map((role) => role.name).join(', ') || 'none'
    )
  );

  const memberName = TIER_BY_KEY.member.name;
  // Only channels that are private at channel level; the public intake inside
  // a private category (bug reports, release notes, testing) is intentional.
  const staffChannels = CHANNEL_SPECS.filter((spec) => isPrivateChannel(spec));
  const exposed = staffChannels.filter((spec) => {
    const channel = channelByName(snapshot, spec.name);
    if (!channel) return false;
    return viewForEveryone(snapshot, channel) || viewForRole(snapshot, channel, memberName);
  });
  checks.push(
    check(
      'Private categories are hidden from @everyone and from Member',
      exposed.length === 0,
      exposed.map((spec) => spec.name).join(', ')
    )
  );

  const cityChannels = CHANNEL_SPECS.filter((spec) => spec.category === 'CITY CREATORS');
  const cityIssues = cityChannels.filter((spec) => {
    const channel = channelByName(snapshot, spec.name);
    if (!channel) return true;
    return (
      viewForRole(snapshot, channel, memberName) ||
      !viewForRole(snapshot, channel, TIER_BY_KEY['city-creator'].name)
    );
  });
  checks.push(
    check(
      'City Creator reaches creator channels and Member does not',
      cityIssues.length === 0,
      cityIssues.map((spec) => spec.name).join(', ')
    )
  );

  const supportIssues = [];
  const tickets = channelByName(snapshot, 'support-tickets');
  if (!tickets) supportIssues.push('support-tickets missing');
  else {
    if (viewForRole(snapshot, tickets, memberName)) supportIssues.push('Member can view support-tickets');
    if (!viewForRole(snapshot, tickets, TIER_BY_KEY.support.name)) {
      supportIssues.push('Support cannot view support-tickets');
    }
    if (!sendForRole(snapshot, tickets, TIER_BY_KEY.support.name)) {
      supportIssues.push('Support cannot reply in support-tickets');
    }
  }
  checks.push(check('Support can work tickets and Member cannot see them', supportIssues.length === 0, supportIssues.join('; ')));

  const moderationIssues = [];
  for (const name of ['moderation', 'reports']) {
    const channel = channelByName(snapshot, name);
    if (!channel) moderationIssues.push(`${name} missing`);
    else if (!viewForRole(snapshot, channel, TIER_BY_KEY.moderator.name)) {
      moderationIssues.push(`Moderator cannot view ${name}`);
    }
  }
  checks.push(
    check('Moderators reach moderation channels', moderationIssues.length === 0, moderationIssues.join('; '))
  );

  const layout = plannedChannelChanges(snapshot);
  checks.push(
    check(
      'Every planned channel is present',
      layout.missing.length === 0,
      layout.missing.join(', ')
    )
  );
  checks.push(
    check('No duplicate channels in a category', layout.duplicateNames.length === 0, layout.duplicateNames.join(', '))
  );

  const categoryOrder = [...snapshot.categories]
    .sort((a, b) => b.position - a.position)
    .map((category) => category.name)
    .filter((name) => CATEGORY_ORDER.includes(name));
  checks.push(
    check(
      'Category order matches the plan',
      categoryOrder.join('|') === CATEGORY_ORDER.join('|'),
      categoryOrder.join(' > ')
    )
  );

  const missingBotPermissions = BOT_PERMISSIONS.filter(
    (permission) => !(snapshot.bot?.permissions ?? []).includes(permission)
  );
  checks.push(
    check(
      'Bot holds the permissions it needs and no Administrator requirement',
      missingBotPermissions.length === 0 && !(snapshot.bot?.permissions ?? []).includes('Administrator'),
      missingBotPermissions.length ? `missing ${missingBotPermissions.join(', ')}` : 'ok'
    )
  );

  // The bot only needs to outrank the roles it manages. The server owner may
  // deliberately keep Founder above the bot; that is a valid arrangement, not a
  // failure, because Founder is owner-only and never assigned by the bot.
  const botPosition = snapshot.bot?.position ?? 0;
  const founderName = TIER_BY_KEY.founder.name;
  const managedRoles = snapshot.roles.filter(
    (role) => canonicalNames.includes(role.name) && role.name !== founderName
  );
  const topManaged = Math.max(0, ...managedRoles.map((role) => role.position));
  const founder = roleByName(snapshot, founderName);
  checks.push(
    check(
      'Bot role sits above every role it manages',
      botPosition > topManaged,
      `bot ${botPosition}, highest managed role ${topManaged}${
        founder && founder.position > botPosition ? ', Founder above bot (expected)' : ''
      }`
    )
  );

  return {
    passed: checks.filter((entry) => entry.pass).length,
    failed: checks.filter((entry) => !entry.pass).length,
    checks,
  };
}

/** Markdown audit: current state, planned changes and verification results. */
export function auditMarkdown(snapshot) {
  const verification = verifyGuild(snapshot);
  const roles = plannedRoleChanges(snapshot);
  const channels = plannedChannelChanges(snapshot);
  const lines = [
    `# FRIENDR Discord audit — ${snapshot.guild.name}`,
    '',
    `Captured ${snapshot.capturedAt} · guild \`${snapshot.guild.id}\` · ${snapshot.guild.memberCount ?? '?'} members`,
    '',
    '## Roles as Discord reports them',
    '',
    '| # | Role | Position | Colour | Hoisted | Managed | Permissions |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...[...snapshot.roles]
      .sort((a, b) => b.position - a.position)
      .map(
        (role, index) =>
          `| ${index + 1} | ${role.name} | ${role.position} | #${role.color
            .toString(16)
            .padStart(6, '0')
            .toUpperCase()} | ${role.hoist ? 'yes' : '—'} | ${role.managed ? 'yes' : '—'} | ${
            role.permissions.join(', ') || 'none'
          } |`
      ),
    '',
    '## Categories and channels',
    '',
    ...snapshot.categories
      .sort((a, b) => b.position - a.position)
      .map((category) => {
        const owned = snapshot.channels
          .filter((channel) => channel.parentId === category.id)
          .sort((a, b) => a.position - b.position)
          .map((channel) => channel.name);
        return `- **${category.name}** — ${owned.join(', ') || 'empty'}`;
      }),
    '',
    '## Proposed role changes (`/update`)',
    '',
    roles.created.length ? `- Create: ${roles.created.join(', ')}` : '- Create: nothing',
    roles.renamed.length ? `- Rename in place: ${roles.renamed.join(', ')}` : '- Rename: nothing',
    roles.retired.length ? `- Retire after migration: ${roles.retired.join(', ')}` : '- Retire: nothing',
    roles.retained.length ? `- Keep (integration-managed): ${roles.retained.join(', ')}` : '',
    ...roles.warnings.map((warning) => `- Warning: ${warning}`),
    ...roles.blockers.map((blocker) => `- Blocker: ${blocker}`),
    '',
    '## Proposed channel changes (`/setup`)',
    '',
    channels.missing.length ? `- Create: ${channels.missing.join(', ')}` : '- Create: nothing',
    channels.duplicateNames.length ? `- Duplicates to review: ${channels.duplicateNames.join(', ')}` : '- Duplicates: none',
    '',
    '## Verification',
    '',
    `**${verification.passed} passed · ${verification.failed} failed**`,
    '',
    ...verification.checks.map(
      (entry) => `- ${entry.pass ? 'PASS' : 'FAIL'} — ${entry.name}${entry.detail ? ` (${entry.detail})` : ''}`
    ),
    '',
  ];
  return lines.filter((line) => line !== '').join('\n') + '\n';
}

export { BOT_PERMISSIONS, ROLE_PREFIX };
