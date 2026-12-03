/**
 * Idempotent server layout provisioning.
 *
 * `/setup` reuses matching categories and channels, enforces the permission
 * overwrites that make staff channels private, orders the managed categories
 * and channels, posts/updates branded embeds, and reports duplicates. It never
 * deletes a channel that has ever held a message.
 */
import { ChannelType, PermissionsBitField } from 'discord.js';
import {
  CATEGORY_ORDER,
  CHANNEL_SPECS,
  channelOverwrites,
  categoryOverwrites,
  findDuplicateChannels,
} from './layout.mjs';
import { EMBED_MARKER, markerFor, setupEmbeds } from './embeds.mjs';
import { SELF_ASSIGNABLE_ROLES as ROLE_SPECS } from './roles.mjs';
import { ensureRole } from './role-sync.mjs';

const FLAGS = PermissionsBitField.Flags;

function typeFor(spec) {
  return spec.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText;
}

function roleNameMap(guild, extraNames = []) {
  const map = {};
  for (const role of guild.roles.cache.values()) map[role.name] = role.id;
  for (const name of extraNames) {
    if (!map[name]) map[name] = null;
  }
  return map;
}

async function ensureCategory(guild, name, roleIds) {
  let category = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === name
  );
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

async function ensureChannel(guild, category, spec, roleIds, { config }) {
  const name = spec.name === 'create-lobby' ? config.names.createChannel : spec.name;
  const type = typeFor(spec);
  const matches = guild.channels.cache.filter(
    (channel) => channel.parentId === category.id && channel.name === name && channel.type === type
  );
  let channel = matches.sort((a, b) => (a.id < b.id ? -1 : 1)).first() ?? null;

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
  } else {
    if (type === ChannelType.GuildText && channel.topic !== spec.topic) {
      await channel.setTopic(spec.topic, 'LoftLife server layout');
    }
    if (spec.slowmode !== undefined && channel.rateLimitPerUser !== spec.slowmode) {
      await channel.setRateLimitPerUser(spec.slowmode, 'LoftLife support channel pacing');
    }
    const overwrites = channelOverwrites(spec, roleIds, FLAGS, guild.roles.everyone.id);
    if (overwrites.length > 0) {
      await channel.permissionOverwrites.set(overwrites, 'LoftLife channel permissions');
    }
  }
  return { channel, duplicates: matches.size > 1 ? [...matches.values()].filter((item) => item.id !== channel.id) : [] };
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

/**
 * Run the full setup.
 * @returns {Promise<object>} summary used by the `/setup` reply
 */
export async function setupCommunityServer(guild, { config, state, logger }) {
  const roleIds = roleNameMap(guild, [
    'Founder',
    'Director',
    'Management',
    'Administrator',
    'Moderator',
    'Support',
    'Member',
    'Verified Member',
  ]);

  const summary = {
    categories: [],
    created: [],
    updated: [],
    privacyChecked: 0,
    duplicatesRemoved: [],
    duplicatesSkipped: [],
    embeds: { posted: 0, updated: 0 },
    lobby: null,
  };

  // Baseline roles so onboarding works even before /update runs.
  if (!roleIds['Member']) {
    const role = await ensureRole(guild, config.names.memberRole || 'Member', { color: 0x95a5a6 });
    roleIds['Member'] = role.id;
    summary.created.push(`role ${role.name}`);
  }
  if (!roleIds['Verified Member']) {
    const role = await ensureRole(guild, 'Verified Member', { color: 0x2ecc71 });
    roleIds['Verified Member'] = role.id;
    summary.created.push(`role ${role.name}`);
  }
  for (const spec of ROLE_SPECS) {
    if (!roleIds[spec.name]) {
      const role = await ensureRole(guild, spec.name, { color: spec.color });
      roleIds[spec.name] = role.id;
      summary.created.push(`role ${role.name}`);
    }
  }
  await guild.roles.fetch().catch(() => null);

  // Categories, in order.
  const categories = {};
  for (const name of CATEGORY_ORDER) {
    const category = await ensureCategory(guild, name, roleIds);
    categories[name] = category;
    summary.categories.push(name);
  }

  // Channels.
  const channelByName = {};
  for (const spec of CHANNEL_SPECS) {
    const category = categories[spec.category];
    if (!category) continue;
    const { channel, duplicates } = await ensureChannel(guild, category, spec, roleIds, { config });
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
  state.logChannelId = channelByName['integration-logs']?.id ?? null;
  state.modLogChannelId = channelByName['mod-log']?.id ?? null;

  // Order managed categories at the top without touching city categories.
  try {
    const orderedCategories = CATEGORY_ORDER.map((name, index) => ({
      id: categories[name].id,
      position: index,
    }));
    await guild.channels.setPositions(orderedCategories, 'LoftLife category order');
  } catch (error) {
    logger?.warn('Could not reorder categories', { error: error.message });
  }

  // Order channels inside each managed category.
  for (const name of CATEGORY_ORDER) {
    const category = categories[name];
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

  // Confirm staff surfaces are actually private.
  for (const [name, channel] of Object.entries(channelByName)) {
    const spec = CHANNEL_SPECS.find((item) => item.name === name);
    if (!spec?.staff && spec?.name !== 'support' && !spec?.readOnly) continue;
    const everyone = channel.permissionOverwrites?.cache?.get(guild.roles.everyone.id);
    const hidden = Boolean(everyone?.deny?.has?.(PermissionsBitField.Flags.ViewChannel));
    if (spec.staff && !hidden) {
      logger?.warn('Staff channel is not private after setup', { channel: channel.id, name });
    }
    summary.privacyChecked += 1;
  }

  // Embeds and components.
  const roleMenu = {
    type: 1,
    components: [
      {
        type: 3,
        custom_id: 'loftlife:self-roles',
        placeholder: 'Choose your community roles',
        min_values: 0,
        max_values: ROLE_SPECS.length,
        options: ROLE_SPECS.map((role) => ({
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

  // Report any duplicates this bot did not create.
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
  });

  return summary;
}

export { EMBED_MARKER };
