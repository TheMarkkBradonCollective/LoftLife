/**
 * Idempotent server layout provisioning.
 *
 * `/setup` reuses matching categories and channels (including legacy names,
 * which are renamed in place so history survives), moves them into the new
 * categories, enforces every access rule, verifies the result against Discord,
 * posts/updates branded embeds and reports duplicates. It never deletes a text
 * channel that has ever held a message.
 */
import { ChannelType, PermissionsBitField } from 'discord.js';
import {
  CATEGORY_LEGACY_NAMES,
  CATEGORY_ORDER,
  CHANNEL_SPECS,
  LEGACY_CATEGORY_NAMES,
  categoryOverwrites,
  channelOverwrites,
  expectedAccess,
  findDuplicateChannels,
} from './layout.mjs';
import { markerFor, setupEmbeds } from './embeds.mjs';
import { ROLE_TIERS, SELF_ASSIGNABLE_ROLES, SUPPLEMENTAL_ROLE_SPECS } from './roles.mjs';
import { ensureRole } from './role-sync.mjs';

const FLAGS = PermissionsBitField.Flags;

const CATEGORY_LEGACY = CATEGORY_LEGACY_NAMES;

function typeFor(spec) {
  return spec.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText;
}

function roleNameMap(guild) {
  const map = {};
  for (const role of guild.roles.cache.values()) map[role.name] = role.id;
  return map;
}

async function ensureRoleForTier(guild, tier, roleIds, summary) {
  if (roleIds[tier.name]) return;
  const role = await ensureRole(guild, tier.name, {
    color: tier.color,
    permissions: tier.permissions,
    hoist: tier.hoist,
  });
  roleIds[tier.name] = role.id;
  summary.created.push(`role ${role.name}`);
}

/** Supplemental roles keep the notification picker and city access working. */
async function ensureSupplementalRoles(guild, roleIds, summary) {
  for (const spec of SUPPLEMENTAL_ROLE_SPECS) {
    if (roleIds[spec.name]) continue;
    const role = await ensureRole(guild, spec.name, {
      color: spec.color,
      permissions: spec.permissions,
    });
    roleIds[spec.name] = role.id;
    summary.created.push(`role ${role.name}`);
  }
}

async function ensureCategory(guild, name, roleIds, summary) {
  const candidates = [name, ...(CATEGORY_LEGACY[name] ?? [])];
  let category =
    guild.channels.cache.find(
      (channel) => channel.type === ChannelType.GuildCategory && channel.name === name
    ) ?? null;
  if (!category) {
    const legacy = guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildCategory && candidates.includes(channel.name)
    );
    if (legacy) {
      const previous = legacy.name;
      category = await legacy.setName(name, 'LoftLife server layout: canonical category name');
      summary.renamed.push(`category ${previous} → ${name}`);
    }
  }
  const overwrites = categoryOverwrites(name, roleIds, FLAGS, guild.roles.everyone.id);
  if (!category) {
    category = await guild.channels.create({
      name,
      type: ChannelType.GuildCategory,
      permissionOverwrites: overwrites,
      reason: 'LoftLife server layout',
    });
  } else if (overwrites.length > 0) {
    // Re-assert privacy every run: a drifted overwrite is the one thing that
    // can expose a staff channel.
    await category.permissionOverwrites.set(overwrites, 'LoftLife staff category privacy');
  }
  return category;
}

function candidateChannels(guild, spec, config) {
  const type = typeFor(spec);
  const names = [spec.name, ...(spec.legacy ?? [])];
  // The Join-to-Create lobby is created under a configurable display name, so
  // look for that name too — otherwise every run would create another lobby.
  if (spec.name === 'create-lobby' && config?.names?.createChannel) {
    names.push(config.names.createChannel);
  }
  const lowered = names.map((name) => String(name).toLowerCase());
  return guild.channels.cache.filter(
    (channel) => channel.type === type && lowered.includes(String(channel.name).toLowerCase())
  );
}

async function ensureChannel(guild, category, spec, roleIds, { config, summary }) {
  const name = spec.name === 'create-lobby' ? config.names.createChannel : spec.name;
  const type = typeFor(spec);
  const matches = candidateChannels(guild, spec, config);
  const inCategory = matches.filter((channel) => channel.parentId === category.id);
  let channel =
    inCategory.find((item) => item.name === name) ??
    inCategory.first() ??
    matches.find((item) => item.name === name) ??
    matches.first() ??
    null;

  if (!channel) {
    channel = await guild.channels.create({
      name,
      type,
      parent: category.id,
      topic: type === ChannelType.GuildText ? spec.topic : undefined,
      userLimit: type === ChannelType.GuildVoice ? 0 : undefined,
      permissionOverwrites: channelOverwrites(spec, roleIds, FLAGS, guild.roles.everyone.id),
      reason: 'LoftLife server layout',
    });
    summary.created.push(`#${name}`);
  } else {
    if (channel.parentId !== category.id) {
      await channel.setParent(category.id, {
        lockPermissions: false,
        reason: 'LoftLife server layout',
      });
      summary.moved.push(`#${channel.name}`);
    }
    if (channel.name !== name) {
      const taken = guild.channels.cache.some(
        (item) => item.parentId === category.id && item.type === type && item.name === name
      );
      if (!taken) {
        await channel.setName(name, 'LoftLife server layout: canonical channel name');
        summary.renamed.push(`#${channel.name} → #${name}`);
        channel = guild.channels.cache.get(channel.id) ?? channel;
      }
    }
    if (type === ChannelType.GuildText && channel.topic !== spec.topic) {
      await channel.setTopic(spec.topic, 'LoftLife server layout');
      summary.updated.push(`#${channel.name} topic`);
    }
    if (spec.slowmode !== undefined && channel.rateLimitPerUser !== spec.slowmode) {
      await channel.setRateLimitPerUser(spec.slowmode, 'LoftLife channel pacing');
      summary.updated.push(`#${channel.name} slowmode`);
    }
    await channel.permissionOverwrites.set(
      channelOverwrites(spec, roleIds, FLAGS, guild.roles.everyone.id),
      'LoftLife channel permissions'
    );
  }

  const duplicates = matches.filter((item) => item.id !== channel.id);
  return { channel, duplicates: [...duplicates.values()] };
}

async function postEmbed(channel, entry) {
  const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  const marker = markerFor(channel.name, entry.key);
  const existing = recent?.find(
    (message) =>
      message.author?.id === channel.client.user.id &&
      message.embeds.some((embed) => embed.footer?.text === marker)
  );
  const embed = {
    ...entry.embed,
    footer: { text: marker },
    timestamp: new Date().toISOString(),
  };
  const payload = { embeds: [embed] };
  if (entry.components) payload.components = entry.components;
  if (existing) {
    await existing.edit(payload);
    return 'updated';
  }
  await channel.send(payload);
  return 'posted';
}

/** Read back a channel's overwrites and report anything that is not private. */
export function verifyChannelAccess(channel, spec, roleIds, guildEveryoneId, flags = FLAGS) {
  const issues = [];
  const cache = channel?.permissionOverwrites?.cache;
  if (!cache) return issues;
  for (const row of expectedAccess(spec, roleIds, guildEveryoneId)) {
    const overwrite = cache.get(row.id);
    const label = row.id === guildEveryoneId ? '@everyone' : Object.keys(roleIds).find((name) => roleIds[name] === row.id) ?? row.id;
    if (!overwrite) {
      issues.push(`${label}: missing overwrite`);
      continue;
    }
    const canView = Boolean(overwrite.allow?.has?.(flags.ViewChannel)) && !overwrite.deny?.has?.(flags.ViewChannel);
    if (row.view && !canView) issues.push(`${label}: cannot view`);
    if (!row.view && canView) issues.push(`${label}: can still view`);
    if (spec.type !== 'voice') {
      const canSend = Boolean(overwrite.allow?.has?.(flags.SendMessages)) && !overwrite.deny?.has?.(flags.SendMessages);
      if (row.send && !canSend) issues.push(`${label}: cannot send`);
      if (!row.send && canSend) issues.push(`${label}: can still send`);
    }
  }
  return issues;
}

/**
 * Run the full setup.
 * @returns {Promise<object>} summary used by the `/setup` reply
 */
export async function setupCommunityServer(guild, { config, state, logger }) {
  const roleIds = roleNameMap(guild);

  const summary = {
    categories: [],
    created: [],
    updated: [],
    moved: [],
    renamed: [],
    removed: [],
    privacyChecked: 0,
    privacyIssues: [],
    duplicatesRemoved: [],
    duplicatesSkipped: [],
    embeds: { posted: 0, updated: 0 },
    lobby: null,
  };

  // Every canonical role exists before channels reference it, so onboarding
  // and the access rules work even before /update has run.
  for (const tier of ROLE_TIERS) {
    await ensureRoleForTier(guild, tier, roleIds, summary);
  }
  await ensureSupplementalRoles(guild, roleIds, summary);
  await guild.roles.fetch().catch(() => null);
  Object.assign(roleIds, roleNameMap(guild));

  // Categories, in order.
  const categories = {};
  for (const name of CATEGORY_ORDER) {
    const category = await ensureCategory(guild, name, roleIds, summary);
    categories[name] = category;
    summary.categories.push(name);
  }

  // Channels.
  const channelByName = {};
  for (const spec of CHANNEL_SPECS) {
    const category = categories[spec.category];
    if (!category) continue;
    const { channel, duplicates } = await ensureChannel(guild, category, spec, roleIds, {
      config,
      summary,
    });
    channelByName[spec.name] = channel;
    if (spec.name === 'create-lobby') {
      summary.lobby = { id: channel.id, name: channel.name };
      state.lobbyId = channel.id;
    }
    for (const duplicate of duplicates) {
      // Only remove a duplicate that has never held a message; anything else
      // is reported so a human decides.
      if (!duplicate.lastMessageId && duplicate.type !== ChannelType.GuildCategory) {
        await duplicate.delete('LoftLife setup: empty duplicate channel').catch(() => {});
        summary.duplicatesRemoved.push(duplicate.name);
      } else {
        summary.duplicatesSkipped.push(duplicate.name);
      }
    }
  }

  state.categoryId = categories['VOICE LOUNGES']?.id ?? null;
  state.logChannelId = channelByName['administrative-logs']?.id ?? null;
  state.modLogChannelId = channelByName['moderation-logs']?.id ?? null;
  state.channelIds = Object.fromEntries(
    Object.entries(channelByName).map(([name, channel]) => [name, channel.id])
  );

  // Remove empty categories that only existed in the old layout.
  for (const name of LEGACY_CATEGORY_NAMES) {
    const legacy = guild.channels.cache.find(
      (channel) => channel.type === ChannelType.GuildCategory && channel.name === name
    );
    if (!legacy) continue;
    if (guild.channels.cache.some((channel) => channel.parentId === legacy.id)) {
      summary.duplicatesSkipped.push(`category ${name} still has channels`);
      continue;
    }
    await legacy.delete('LoftLife setup: empty legacy category').catch(() => {});
    summary.removed.push(`category ${name}`);
  }

  // Order managed categories at the top without touching city categories.
  try {
    await guild.channels.setPositions(
      CATEGORY_ORDER.map((name, index) => ({ id: categories[name].id, position: index })),
      'LoftLife category order'
    );
  } catch (error) {
    logger?.warn('Could not reorder categories', { error: error.message });
  }

  // Order channels inside each managed category.
  for (const name of CATEGORY_ORDER) {
    const specs = CHANNEL_SPECS.filter((spec) => spec.category === name);
    const payload = specs
      .map((spec, index) => ({ channel: channelByName[spec.name], position: index }))
      .filter((entry) => entry.channel)
      .map((entry) => ({ id: entry.channel.id, position: entry.position }));
    if (payload.length === 0) continue;
    try {
      await guild.channels.setPositions(payload, 'LoftLife channel order');
    } catch (error) {
      logger?.warn('Could not reorder channels', { category: name, error: error.message });
    }
  }

  // Confirm every access rule against what Discord actually reports back.
  if (guild.channels.fetch) await guild.channels.fetch().catch(() => null);
  for (const spec of CHANNEL_SPECS) {
    const channel = guild.channels.cache.get(channelByName[spec.name]?.id) ?? channelByName[spec.name];
    if (!channel) continue;
    summary.privacyChecked += 1;
    const issues = verifyChannelAccess(channel, spec, roleIds, guild.roles.everyone.id);
    for (const issue of issues) {
      summary.privacyIssues.push(`#${spec.name} ${issue}`);
      logger?.warn('Channel access does not match the LoftLife plan', { channel: spec.name, issue });
    }
  }

  // Embeds and the notification role picker.
  const roleMenu = {
    type: 1,
    components: [
      {
        type: 3,
        custom_id: 'loftlife:self-roles',
        placeholder: 'Choose your notification roles',
        min_values: 0,
        max_values: SELF_ASSIGNABLE_ROLES.length,
        options: SELF_ASSIGNABLE_ROLES.map((role) => ({
          label: role.name,
          value: role.name,
          description: role.description,
        })),
      },
    ],
  };

  for (const entry of setupEmbeds()) {
    const channel = channelByName[entry.channel];
    if (!channel) continue;
    const result = await postEmbed(channel, {
      ...entry,
      components: entry.channel === 'choose-your-roles' ? [roleMenu] : undefined,
    });
    if (result === 'posted') summary.embeds.posted += 1;
    else summary.embeds.updated += 1;
  }

  // Report any duplicate any managed channel still has.
  const managedIds = new Set(Object.values(channelByName).map((channel) => channel.id));
  const leftovers = findDuplicateChannels(
    guild.channels.cache.filter((channel) => managedIds.has(channel.id))
  );
  for (const group of leftovers) {
    for (const channel of group) {
      if (channel.id === group[0].id) continue;
      summary.duplicatesSkipped.push(channel.name);
    }
  }

  logger?.info('Server layout provisioned', {
    categories: summary.categories.length,
    embedsPosted: summary.embeds.posted,
    embedsUpdated: summary.embeds.updated,
    duplicatesRemoved: summary.duplicatesRemoved.length,
    privacyIssues: summary.privacyIssues.length,
  });

  return summary;
}
