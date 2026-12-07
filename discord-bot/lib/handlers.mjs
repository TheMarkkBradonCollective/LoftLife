/**
 * Gateway behaviour: commands, components, voice rooms, onboarding, anti-spam.
 *
 * Every command re-checks authorization on the server before acting; Discord's
 * `defaultMemberPermissions` is treated as cosmetic only.
 */
import {
  ActionRowBuilder,
  ChannelType,
  MessageFlags,
  ModalBuilder,
  PermissionsBitField,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { COMMANDS, COMMAND_BY_NAME } from './commands.mjs';
import {
  BRAND,
  actionEmbed,
  roomPanel,
  welcomeDirectMessage,
} from './embeds.mjs';
import {
  ROOM_ACTION_IDS,
  ROOM_RENAME_MODAL_ID,
  RoomRegistry,
  canControlRoom,
  chatName,
  describeChannel,
  parseRoomAction,
  parseRoomChatTopic,
  planRoomRecovery,
  roomBaseName,
  roomChatTopic,
  roomName,
  roomPanelComponents,
  sanitizeRoomRename,
} from './rooms.mjs';
import {
  authorize,
  canViewLinkDetails,
  checkModerationTarget,
  checkSelfAssignment,
  isPlatformAdmin,
  memberTier,
} from './permissions.mjs';
import { discordRoleForPlatformStaff } from './platform.mjs';
import { SELF_ASSIGNABLE_ROLES, ROLE_TIERS, describeHierarchy } from './roles.mjs';
import { CHANNEL_NAMES } from './layout.mjs';
import { reconcileRoles } from './role-sync.mjs';
import { setupCommunityServer } from './setup.mjs';

const P = PermissionsBitField.Flags;
const EPHEMERAL = MessageFlags.Ephemeral;
const DAY_MS = 24 * 60 * 60 * 1000;

function isStaff(member) {
  const tier = memberTier(member);
  return Boolean(tier && tier.staff);
}

function ephemeralPayload(content) {
  return typeof content === 'string' ? { content, flags: EPHEMERAL } : { ...content, flags: EPHEMERAL };
}

export function createGateway({ client, config, logger, state, platform }) {
  state.rooms ??= new RoomRegistry();
  const cooldowns = new Map();
  const spam = new Map();

  /* ------------------------------ responses ------------------------------ */

  async function respond(interaction, content, { ephemeral = true } = {}) {
    const payload = ephemeral ? ephemeralPayload(content) : { ...(typeof content === 'string' ? { content } : content) };
    if (interaction.deferred || interaction.replied) {
      const { flags, ...rest } = payload;
      return interaction.editReply(rest).catch((error) => {
        logger.warn('Could not edit reply', { error: error.message });
        return null;
      });
    }
    return interaction.reply(payload).catch((error) => {
      logger.warn('Could not reply', { error: error.message });
      return null;
    });
  }

  async function embedReply(interaction, embed, { ephemeral = true } = {}) {
    return respond(interaction, { embeds: [embed] }, { ephemeral });
  }

  function guildOf(interaction) {
    return state.guild ?? interaction.guild;
  }

  async function logChannel(name) {
    const guild = state.guild;
    if (!guild) return null;
    if (
      (name === 'administrative-logs' || name === 'internal-operations' || name === 'integration-logs') &&
      state.logChannelId
    ) {
      return guild.channels.cache.get(state.logChannelId) ?? null;
    }
    if ((name === 'moderation-logs' || name === 'mod-log') && state.modLogChannelId) {
      return guild.channels.cache.get(state.modLogChannelId) ?? null;
    }
    const alias = name === 'mod-log' ? CHANNEL_NAMES.moderationLogs : name;
    const resolved =
      name === 'integration-logs' || name === 'internal-operations' ? CHANNEL_NAMES.integrationLogs : alias;
    return guild.channels.cache.find((channel) => channel.name === resolved && channel.isTextBased()) ?? null;
  }

  async function postLog({ title, description, fields = [], color = BRAND.color, channel = 'integration-logs' }) {
    logger.info(title, { detail: description });
    const target = await logChannel(channel);
    if (!target) return;
    await target
      .send({ embeds: [actionEmbed({ title, description, color, fields })] })
      .catch((error) => logger.warn('Could not write log embed', { error: error.message }));
  }

  async function modLog(action, { actor, target, reason, extra = [] }) {
    await postLog({
      title: 'Moderation action',
      description: `${action} by ${actor?.user?.tag ?? actor?.tag ?? 'unknown'}`,
      color: BRAND.warning,
      channel: 'mod-log',
      fields: [
        { name: 'Member', value: target ? `${target.user?.tag ?? target.tag ?? target.id} (${target.id})` : '—', inline: true },
        { name: 'Reason', value: reason || 'No reason provided', inline: true },
        ...extra,
      ],
    });
  }

  /* --------------------------- role application -------------------------- */

  function roleByName(name) {
    return state.guild?.roles.cache.find((role) => role.name === name) ?? null;
  }

  /**
   * Roles the LoftLife integration owns. They are reconciled both ways:
   * missing roles are granted and roles the platform no longer authorizes are
   * removed, which is what makes promotions, demotions and revoked access
   * real. Founder is excluded — it is never auto-granted or auto-removed.
   */
  const INTEGRATION_ROLES = Object.freeze([
    'Guest',
    'Verified Member',
    'Player',
    'City Creator',
    'Head of Support',
    'Support Agent',
    'Moderator',
    'Senior Moderator',
    'Head Moderator',
    'Administrator',
    'Head Administrator',
    'Director',
    'Executive Director',
    'Co-Founder',
  ]);

  function baselineRoleName() {
    return config.names.memberRole || 'LoftLife Member';
  }

  async function addRoleIfMissing(member, name, reason) {
    const role = roleByName(name);
    if (!role) return { name, missing: true, granted: false };
    if (member.roles.cache.has(role.id)) return { name, granted: false };
    try {
      await member.roles.add(role, reason);
      return { name, granted: true };
    } catch (error) {
      logger.warn('Role grant failed', { role: name, error: error.message });
      return { name, granted: false, failed: true };
    }
  }

  async function removeRoleIfPresent(member, name, reason) {
    const role = roleByName(name);
    if (!role || !member.roles.cache.has(role.id)) return false;
    try {
      await member.roles.remove(role, reason);
      return true;
    } catch (error) {
      logger.warn('Role removal failed', { role: name, error: error.message });
      return false;
    }
  }

  /** Desired integration roles for a linked platform account. */
  function desiredRoleNames(info) {
    const desired = new Set([baselineRoleName(), 'Verified Member']);
    const notes = [];
    if (info?.player) desired.add('Player');
    if (info?.cityCreator) desired.add('City Creator');
    if (config.roleSync.staff && info?.staffRole) {
      const name = discordRoleForPlatformStaff(info.staffRole, {
        seniorModerator: info.seniorModerator,
      });
      if (!name) notes.push('Platform staff role is not mapped to Discord.');
      else if (name === 'Founder' && !config.roleSync.founder) {
        notes.push('Founder is never granted automatically; assign it manually after verification.');
      } else {
        desired.add(name);
      }
    }
    return { desired, notes };
  }

  async function applyLinkedRoles(member, info) {
    const { desired, notes } = desiredRoleNames(info);
    const granted = [];
    const removed = [];

    for (const name of desired) {
      const result = await addRoleIfMissing(member, name, 'LoftLife account verification');
      if (result.missing) notes.push(`The ${name} role is missing; run /update.`);
      else if (result.granted) granted.push(name);
    }

    // Demotions and revoked authority: remove owned roles the platform no
    // longer authorizes. Founder is never in this list.
    for (const name of INTEGRATION_ROLES) {
      if (name === 'Guest' || desired.has(name)) continue;
      if (await removeRoleIfPresent(member, name, 'LoftLife role synchronization')) removed.push(name);
    }
    if (await removeRoleIfPresent(member, 'Guest', 'LoftLife account verified')) removed.push('Guest');

    if (granted.length + removed.length > 0) {
      await postLog({
        title: 'Member roles synchronized',
        description: `${member.user?.tag ?? member.id}: +${granted.join(', ') || 'none'} / -${removed.join(', ') || 'none'}`,
      });
      // Audit trail: report what Discord actually changed, per linked user.
      if (platform.enabled) {
        await platform
          .recordAudit({
            discordUserId: member.id,
            events: [
              ...granted.map((name) => ({ action: 'role.granted', detail: name })),
              ...removed.map((name) => ({ action: 'role.revoked', detail: name })),
            ],
          })
          .catch((error) => logger.warn('Role audit report failed', { error: error.message }));
      }
    }
    return { granted, removed, notes };
  }

  async function removeLinkedRoles(member) {
    const removed = [];
    for (const name of ['Verified Member', 'Player', 'City Creator']) {
      if (await removeRoleIfPresent(member, name, 'LoftLife account unlinked')) removed.push(name);
    }
    const guest = await addRoleIfMissing(member, 'Guest', 'LoftLife account unlinked');
    return { removed, granted: guest.granted ? ['Guest'] : [] };
  }

  /* ------------------------------ room helpers --------------------------- */

  async function voiceCategoryId() {
    if (state.categoryId) return state.categoryId;
    const category = state.guild.channels.cache.find(
      (channel) =>
        channel.type === ChannelType.GuildCategory &&
        channel.name.toLowerCase() === config.rooms.categoryName.toLowerCase()
    );
    state.categoryId = category?.id ?? null;
    return state.categoryId;
  }

  async function uniqueRoomBase(member) {
    const guild = state.guild;
    const base = roomBaseName(member.displayName || member.user.username);
    let candidate = base;
    let index = 2;
    while (guild.channels.cache.some((channel) => channel.name === roomName(candidate))) {
      candidate = `${base}-${index}`.slice(0, 80);
      index += 1;
      if (index > 50) break;
    }
    return candidate;
  }

  async function createRoom(member) {
    const guild = state.guild;
    const categoryId = await voiceCategoryId();
    if (!categoryId) throw new Error('The VOICE LOUNGES category is missing. Run /setup.');

    const base = await uniqueRoomBase(member);
    const memberRole = roleByName(config.names.memberRole || 'LoftLife Member');
    const voiceOverwrites = [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel, P.Connect] },
      {
        id: member.id,
        allow: [
          P.ViewChannel,
          P.ManageChannels,
          P.MoveMembers,
          P.Connect,
          P.Speak,
          P.ReadMessageHistory,
        ],
      },
    ];
    if (memberRole) {
      voiceOverwrites.push({ id: memberRole.id, allow: [P.ViewChannel, P.Connect, P.Speak] });
    }

    const voice = await guild.channels.create({
      name: roomName(base),
      type: ChannelType.GuildVoice,
      parent: categoryId,
      userLimit: config.rooms.userLimit,
      permissionOverwrites: voiceOverwrites,
      reason: `LoftLife Join-to-Create for ${member.user.tag}`,
    });

    let chat = null;
    try {
      chat = await guild.channels.create({
        name: chatName(base),
        type: ChannelType.GuildText,
        parent: categoryId,
        topic: roomChatTopic({ voiceId: voice.id, ownerId: member.id }),
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
          {
            id: member.id,
            allow: [
              P.ViewChannel,
              P.ReadMessageHistory,
              P.SendMessages,
              P.ManageChannels,
              P.ManageMessages,
              P.AttachFiles,
              P.EmbedLinks,
            ],
          },
        ],
        reason: 'LoftLife Join-to-Create companion chat',
      });
      await chat.send({
        embeds: [roomPanel(voice.name, member.id)],
        components: roomPanelComponents(),
      });
    } catch (error) {
      logger.warn('Room chat creation failed', { error: error.message });
      if (chat) await chat.delete().catch(() => {});
    }

    state.rooms.register({ voiceId: voice.id, ownerId: member.id, chatId: chat?.id ?? null });
    await member.voice.setChannel(voice, 'LoftLife temporary room').catch((error) => {
      logger.warn('Could not move member into room', { error: error.message });
    });
    await postLog({
      title: 'Temporary room created',
      description: `${member.user.tag} opened ${voice.name}.`,
      fields: [{ name: 'Rooms open', value: String(state.rooms.size), inline: true }],
    });
    return { voice, chat };
  }

  async function deleteRoom(voiceId, reason) {
    const guild = state.guild;
    const room = state.rooms.remove(voiceId);
    const chatId = room?.chatId ?? null;
    if (chatId) await guild.channels.delete(chatId, reason).catch(() => {});
    const voice = await guild.channels.fetch(voiceId).catch(() => null);
    if (voice) await voice.delete(reason).catch(() => {});
    return Boolean(chatId || voice);
  }

  async function maybeCleanupEmpty(voiceId) {
    const room = state.rooms.get(voiceId);
    if (!room) return false;
    const channel = await state.guild.channels.fetch(voiceId).catch(() => null);
    if (!channel) {
      state.rooms.remove(voiceId);
      if (room.chatId) await state.guild.channels.delete(room.chatId, 'Room no longer exists').catch(() => {});
      return true;
    }
    if (channel.members.size > 0) return false;
    await deleteRoom(voiceId, 'LoftLife temporary room is empty');
    return true;
  }

  async function sweepRooms() {
    for (const room of state.rooms.entries()) {
      await maybeCleanupEmpty(room.voiceId).catch((error) =>
        logger.warn('Room sweep failed', { voiceId: room.voiceId, error: error.message })
      );
    }
  }

  async function recoverRooms() {
    const guild = state.guild;
    if (!guild) return { rooms: 0, deleted: 0 };
    state.categoryId = await voiceCategoryId();
    if (!state.categoryId) return { rooms: 0, deleted: 0 };
    const channels = guild.channels.cache
      .filter((channel) => channel.parentId === state.categoryId)
      .map((channel) => describeChannel(channel));
    const plan = planRoomRecovery(channels, { lobbyId: state.lobbyId, categoryId: state.categoryId });
    for (const id of plan.deleteChats) await guild.channels.delete(id, 'LoftLife recovery: orphaned room chat').catch(() => {});
    for (const id of plan.deleteVoices) await guild.channels.delete(id, 'LoftLife recovery: empty temporary room').catch(() => {});
    for (const room of plan.rooms) state.rooms.register(room);
    for (const item of plan.needsAttention) {
      logger.warn('Temporary room needs attention', item);
    }
    if (plan.rooms.length > 0 || plan.deleteVoices.length > 0) {
      await postLog({
        title: 'Temporary rooms recovered',
        description: `Adopted ${plan.rooms.length} live room(s) and removed ${plan.deleteVoices.length} empty one(s) after restart.`,
      });
    }
    return { rooms: plan.rooms.length, deleted: plan.deleteVoices.length };
  }

  async function resolveRoom(interaction) {
    const guild = state.guild;
    const member = interaction.member;
    let voiceId = null;
    let chatId = null;

    if (interaction.channel?.isTextBased?.()) {
      const parsed = parseRoomChatTopic(interaction.channel.topic);
      if (parsed) {
        voiceId = parsed.voiceId;
        chatId = interaction.channel.id;
      }
    }
    if (!voiceId && member?.voice?.channelId) voiceId = member.voice.channelId;
    if (!voiceId) {
      const owned = state.rooms.byOwner(member.id);
      if (owned) {
        voiceId = owned.voiceId;
        chatId = owned.chatId;
      }
    }
    if (!voiceId) return { room: null, voice: null, chat: null };

    let room = state.rooms.get(voiceId);
    const voice = await guild.channels.fetch(voiceId).catch(() => null);
    if (!voice) {
      state.rooms.remove(voiceId);
      return { room: null, voice: null, chat: null };
    }
    if (!room) {
      // Reconstruct ownership from the paired chat topic (post-restart safety).
      const chatChannel = chatId ? await guild.channels.fetch(chatId).catch(() => null) : null;
      const parsed = parseRoomChatTopic(chatChannel?.topic);
      if (parsed?.voiceId === voiceId) {
        state.rooms.register({ voiceId, ownerId: parsed.ownerId, chatId });
        room = state.rooms.get(voiceId);
      }
    }
    const resolvedChatId = chatId ?? room?.chatId;
    const chat = resolvedChatId ? await guild.channels.fetch(resolvedChatId).catch(() => null) : null;
    return { room, voice, chat };
  }

  async function roomContext(interaction) {
    const member = await state.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
    const context = await resolveRoom(interaction);
    if (!context.voice || !context.room) {
      await respond(
        interaction,
        'Join your temporary room (or open its text chat) and try again. Create one from **➕ Create a Room**.'
      );
      return null;
    }
    const check = canControlRoom({
      room: context.room,
      userId: member.id,
      tier: memberTier(member),
    });
    if (!check.allowed) {
      await respond(interaction, check.reason);
      return null;
    }
    return { ...context, member };
  }

  async function renameRoom(context, rawName, interaction) {
    const name = sanitizeRoomRename(rawName);
    if (!name) {
      await respond(interaction, 'Use 2–90 letters, numbers, spaces, `_` or `-`.');
      return false;
    }
    await context.voice.setName(name, `Room renamed by ${context.member.user.tag}`);
    if (context.chat) {
      const base = roomBaseName(name);
      await context.chat
        .setName(chatName(base), 'Room renamed by owner')
        .catch((error) => logger.warn('Could not rename room chat', { error: error.message }));
      await context.chat
        .setTopic(roomChatTopic({ voiceId: context.voice.id, ownerId: context.room.ownerId }), 'Room rename')
        .catch(() => {});
    }
    await postLog({
      title: 'Temporary room renamed',
      description: `${context.member.user.tag} renamed their room to ${name}.`,
    });
    return true;
  }

  async function setRoomAccess(context, { open }) {
    await context.voice.permissionOverwrites.edit(
      state.guild.roles.everyone,
      open ? { ViewChannel: true, Connect: true } : { ViewChannel: false, Connect: false },
      { reason: open ? 'Room unlocked by owner' : 'Room locked by owner' }
    );
  }

  /* ------------------------------- commands ------------------------------ */

  const commandHandlers = {
    async setup(interaction, member) {
      await interaction.deferReply({ flags: EPHEMERAL });
      if (!isPlatformAdmin(member, state.guild)) {
        return respond(interaction, 'Only the server owner or a Founder can run /setup.');
      }
      try {
        const summary = await setupCommunityServer(state.guild, { config, state, logger });
        const lines = [
          '**LoftLife server layout is set up.**',
          `Categories: ${summary.categories.join(', ')}`,
          `Embeds posted: ${summary.embeds.posted} · updated: ${summary.embeds.updated}`,
          `Channels access-checked: ${summary.privacyChecked}`,
          summary.privacyIssues.length
            ? `Access mismatches: ${summary.privacyIssues.join('; ')}`
            : 'Every channel matches its planned access rules.',
          summary.created.length ? `Created: ${summary.created.join(', ')}` : 'No new channels or roles were needed.',
          summary.renamed.length ? `Renamed in place: ${summary.renamed.join(', ')}` : '',
          summary.moved.length ? `Moved: ${summary.moved.join(', ')}` : '',
          summary.removed.length ? `Removed empty legacy: ${summary.removed.join(', ')}` : '',
          summary.duplicatesRemoved.length
            ? `Removed empty duplicates: ${summary.duplicatesRemoved.join(', ')}`
            : 'No empty duplicates found.',
          summary.duplicatesSkipped.length
            ? `Duplicates kept for review: ${summary.duplicatesSkipped.join(', ')}`
            : '',
          'Existing channels were reused; no channel with history was deleted.',
        ].filter(Boolean);
        await interaction.editReply({ content: lines.join('\n') });
        await postLog({
          title: 'Server setup completed',
          description: `Run by ${interaction.user.tag}. Access mismatches: ${summary.privacyIssues.length}.`,
        });
      } catch (error) {
        logger.exception('/setup failed', error);
        await interaction.editReply({ content: `Server setup failed: ${error.message}` });
      }
    },

    async update(interaction) {
      await interaction.deferReply({ flags: EPHEMERAL });
      const member = await state.guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isPlatformAdmin(member, state.guild)) {
        return respond(interaction, 'Only the server owner or a Founder can run /update.');
      }
      const botMember = state.guild.members.me ?? (await state.guild.members.fetchMe());
      if (!botMember.permissions.has(P.ManageRoles)) {
        return respond(
          interaction,
          'I cannot update roles: give the LoftLife bot role **Manage Roles**, then run /update again. No changes were made.'
        );
      }
      try {
        const report = await reconcileRoles(state.guild, botMember, {
          memberRoleName: config.names.memberRole || 'LoftLife Member',
          logger,
        });
        const lines = [
          '**LoftLife role hierarchy updated.**',
          '',
          report.hierarchy.join('\n'),
          '',
          report.orderedCorrectly
            ? `Order verified in Discord: all ${report.hierarchy.length} roles are in hierarchy order, Founder highest and Guest lowest.`
            : 'Discord did not report the expected order. Check that the bot role sits above the department roles and below Founder and Co-Founder.',
          report.created.length ? `Created: ${report.created.join(', ')}` : 'No new roles were needed.',
          report.renamed.length ? `Renamed in place: ${report.renamed.join(', ')}` : '',
          report.migrated.length ? `Migrated members: ${report.migrated.join(', ')}` : '',
          report.deleted.length ? `Retired obsolete roles: ${report.deleted.join(', ')}` : '',
          report.retained.length ? `Kept for manual review: ${report.retained.join(', ')}` : '',
          report.kept.length ? `Skipped: ${report.kept.join(', ')}` : '',
          report.permissionIssues.length
            ? `Permission mismatches: ${report.permissionIssues.join('; ')}`
            : 'Permissions verified for every tier in Discord.',
          report.warnings.length ? `Action needed: ${report.warnings.join(' ')}` : '',
          'Founder was not assigned automatically and cannot be managed by lower tiers.',
        ].filter(Boolean);
        await interaction.editReply({ content: lines.join('\n') });
        await postLog({
          title: 'Role hierarchy reconciled',
          description: `Run by ${interaction.user.tag}. Created: ${report.created.join(', ') || 'none'}.`,
        });
      } catch (error) {
        logger.exception('/update failed', error);
        await interaction.editReply({
          content: `Role update failed: ${error.message}\nMove the LoftLife bot role above the department roles and below Founder and Co-Founder (Server Settings → Roles), then retry.`,
        });
      }
    },

    async announce(interaction) {
      const channelOption = interaction.options.getChannel('channel');
      const target =
        channelOption?.isTextBased?.()
          ? channelOption
          : state.guild.channels.cache.find((channel) => channel.name === CHANNEL_NAMES.updates);
      if (!target) {
        return respond(interaction, 'I could not find a text channel to post in. Run /setup first.');
      }
      const title = interaction.options.getString('title') || 'LoftLife announcement';
      const message = interaction.options.getString('message', true);
      await target.send({
        embeds: [
          actionEmbed({
            title,
            description: message,
            color: BRAND.accent,
            footer: `LoftLife · posted by ${interaction.user.tag}`,
          }),
        ],
      });
      await postLog({ title: 'Announcement posted', description: `By ${interaction.user.tag} in #${target.name}.` });
      return respond(interaction, `Announcement posted in <#${target.id}>.`);
    },

    async warn(interaction, member) {
      const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
      const reason = interaction.options.getString('reason', true);
      const refusal = checkModerationTarget({
        actor: member,
        target,
        guild: state.guild,
        botMember: state.guild.members.me,
        action: 'warn',
      });
      if (refusal) return respond(interaction, refusal);

      await target
        .send({
          embeds: [
            actionEmbed({
              title: 'Warning',
              description: `You received a warning in **${state.guild.name}**.`,
              color: BRAND.warning,
              fields: [{ name: 'Reason', value: reason }],
            }),
          ],
        })
        .catch(() => {});
      await modLog('Warning', { actor: interaction.member, target, reason });
      return respond(interaction, `Warned **${target.user.tag}**.`);
    },

    async timeout(interaction, member) {
      const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
      const minutes = interaction.options.getInteger('minutes', true);
      const reason = interaction.options.getString('reason') || 'No reason provided';
      const refusal = checkModerationTarget({
        actor: member,
        target,
        guild: state.guild,
        botMember: state.guild.members.me,
        action: 'time out',
      });
      if (refusal) return respond(interaction, refusal);
      if (minutes > 40320) return respond(interaction, 'The maximum timeout is 28 days (40320 minutes).');
      await target.timeout(minutes * 60_000, reason).catch((error) => {
        throw new Error(error.message);
      });
      await modLog('Timeout', {
        actor: interaction.member,
        target,
        reason,
        extra: [{ name: 'Duration', value: `${minutes} minute(s)`, inline: true }],
      });
      return respond(interaction, `Timed out **${target.user.tag}** for ${minutes} minute(s).`);
    },

    async untimeout(interaction, member) {
      const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
      const refusal = checkModerationTarget({
        actor: member,
        target,
        guild: state.guild,
        botMember: state.guild.members.me,
        action: 'release',
      });
      if (refusal) return respond(interaction, refusal);
      if (!target.communicationDisabledUntilTimestamp) {
        return respond(interaction, `${target.user.tag} is not timed out.`);
      }
      await target.timeout(null, interaction.options.getString('reason') || 'Timeout lifted');
      await modLog('Timeout lifted', {
        actor: interaction.member,
        target,
        reason: interaction.options.getString('reason') || 'No reason provided',
      });
      return respond(interaction, `Released **${target.user.tag}**.`);
    },

    async kick(interaction, member) {
      const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
      const reason = interaction.options.getString('reason', true);
      const refusal = checkModerationTarget({
        actor: member,
        target,
        guild: state.guild,
        botMember: state.guild.members.me,
        action: 'kick',
      });
      if (refusal) return respond(interaction, refusal);
      await target.kick(reason);
      await modLog('Kick', { actor: interaction.member, target, reason });
      return respond(interaction, `Kicked **${target.user.tag}**.`);
    },

    async ban(interaction, member) {
      const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
      const reason = interaction.options.getString('reason', true);
      const days = interaction.options.getInteger('delete_days') ?? 0;
      const refusal = checkModerationTarget({
        actor: member,
        target,
        guild: state.guild,
        botMember: state.guild.members.me,
        action: 'ban',
      });
      if (refusal) return respond(interaction, refusal);
      await state.guild.bans.create(target.id, {
        reason,
        deleteMessageSeconds: Math.min(7, Math.max(0, days)) * 86400,
      });
      await modLog('Ban', {
        actor: interaction.member,
        target,
        reason,
        extra: [{ name: 'Message history', value: `${days} day(s)`, inline: true }],
      });
      return respond(interaction, `Banned **${target.user.tag}**.`);
    },

    async unban(interaction) {
      const userId = interaction.options.getString('user_id', true).trim();
      if (!/^\d{15,25}$/.test(userId)) return respond(interaction, 'Enter a numeric Discord user ID.');
      const reason = interaction.options.getString('reason') || 'No reason provided';
      await state.guild.bans.remove(userId, reason);
      await postLog({
        title: 'Ban lifted',
        description: `By ${interaction.user.tag}: ${userId}`,
        channel: 'mod-log',
        fields: [{ name: 'Reason', value: reason }],
      });
      return respond(interaction, `Unbanned ${userId}.`);
    },

    async purge(interaction) {
      const count = interaction.options.getInteger('count', true);
      const user = interaction.options.getUser('member');
      const channel = interaction.channel;
      if (!channel?.isTextBased?.()) return respond(interaction, 'This channel does not support purging.');
      await interaction.deferReply({ flags: EPHEMERAL });
      const fetched = await channel.messages.fetch({ limit: Math.min(100, count) });
      const fresh = fetched.filter(
        (message) => Date.now() - message.createdTimestamp < 14 * DAY_MS && (!user || message.author.id === user.id)
      );
      const deleted = await channel.bulkDelete(fresh, true).catch(() => null);
      await postLog({
        title: 'Messages purged',
        description: `${interaction.user.tag} deleted ${deleted?.size ?? 0} message(s) in <#${channel.id}>.`,
        channel: 'mod-log',
      });
      return respond(interaction, `Deleted ${deleted?.size ?? 0} message(s).`);
    },

    async slowmode(interaction) {
      const seconds = interaction.options.getInteger('seconds', true);
      if (!interaction.channel?.isTextBased?.()) return respond(interaction, 'Slowmode applies to text channels.');
      await interaction.channel.setRateLimitPerUser(seconds, `Set by ${interaction.user.tag}`);
      return respond(interaction, seconds === 0 ? 'Slowmode disabled.' : `Slowmode set to ${seconds}s.`);
    },

    async lock(interaction) {
      const channel = interaction.channel;
      if (!channel?.permissionOverwrites) return respond(interaction, 'This channel cannot be locked.');
      const reason = interaction.options.getString('reason') || 'Channel locked';
      const isVoice = channel.isVoiceBased?.();
      await channel.permissionOverwrites.edit(
        state.guild.roles.everyone,
        isVoice ? { Connect: false } : { SendMessages: false, AddReactions: false },
        { reason }
      );
      await postLog({
        title: 'Channel locked',
        description: `<#${channel.id}> locked by ${interaction.user.tag}: ${reason}`,
        channel: 'mod-log',
      });
      return respond(interaction, `Locked <#${channel.id}>.`);
    },

    async unlock(interaction) {
      const channel = interaction.channel;
      if (!channel?.permissionOverwrites) return respond(interaction, 'This channel cannot be unlocked.');
      const reason = interaction.options.getString('reason') || 'Channel unlocked';
      const isVoice = channel.isVoiceBased?.();
      await channel.permissionOverwrites.edit(
        state.guild.roles.everyone,
        isVoice ? { Connect: null } : { SendMessages: null, AddReactions: null },
        { reason }
      );
      await postLog({
        title: 'Channel unlocked',
        description: `<#${channel.id}> unlocked by ${interaction.user.tag}: ${reason}`,
        channel: 'mod-log',
      });
      return respond(interaction, `Unlocked <#${channel.id}>.`);
    },

    async userinfo(interaction, member) {
      const user = interaction.options.getUser('member');
      const target = await state.guild.members.fetch(user?.id ?? interaction.user.id).catch(() => null);
      if (!target) return respond(interaction, 'That member is not in this server.');
      if (target.id !== member.id && !isStaff(member)) {
        return respond(interaction, 'Only staff can inspect other members.');
      }
      const tier = memberTier(target);
      const roles = target.roles.cache
        .filter((role) => role.id !== state.guild.id)
        .sort((a, b) => b.position - a.position)
        .map((role) => role.name)
        .slice(0, 20);
      const fields = [
        { name: 'Account', value: `${target.user.tag}\n\`${target.id}\``, inline: true },
        { name: 'Joined', value: `<t:${Math.floor(target.joinedTimestamp / 1000)}:R>`, inline: true },
        { name: 'Created', value: `<t:${Math.floor(target.user.createdTimestamp / 1000)}:R>`, inline: true },
        { name: 'LoftLife tier', value: tier?.name ?? 'No staff tier', inline: true },
        { name: 'Roles', value: roles.join(', ') || 'None' },
      ];
      if (platform.enabled && (target.id === member.id || isStaff(member))) {
        const link = await platform.lookup({ discordUserId: target.id }).catch(() => null);
        fields.push({
          name: 'LoftLife account',
          value: link?.linked ? `Linked to **${link.handle ?? link.displayName ?? 'account'}**` : 'Not linked',
          inline: true,
        });
      }
      return embedReply(interaction, actionEmbed({ title: 'Member information', description: '', fields }));
    },

    async serverinfo(interaction, member) {
      const guild = state.guild;
      const fields = [
        { name: 'Members', value: String(guild.memberCount), inline: true },
        { name: 'Channels', value: String(guild.channels.cache.size), inline: true },
        { name: 'Roles', value: String(guild.roles.cache.size), inline: true },
        { name: 'Your tier', value: memberTier(member)?.name ?? 'No LoftLife tier', inline: true },
        { name: 'Hierarchy', value: describeHierarchy() },
        { name: 'Open temporary rooms', value: String(state.rooms.size), inline: true },
      ];
      return embedReply(
        interaction,
        actionEmbed({
          title: guild.name,
          description: 'Official LoftLife community server.',
          fields,
        })
      );
    },

    async ping(interaction) {
      const started = Date.now();
      await respond(interaction, 'Pinging…');
      const content = [
        `Gateway latency: **${client.ws.ping}ms**`,
        `Round trip: **${Date.now() - started}ms**`,
        `Account linking: **${platform.enabled ? 'online' : 'not configured'}**`,
        `Temporary rooms: **${state.rooms.size}**`,
      ].join('\n');
      if (interaction.deferred || interaction.replied) return interaction.editReply({ content });
      return respond(interaction, content);
    },

    async help(interaction, member) {
      const tier = memberTier(member);
      const groups = new Map();
      for (const command of COMMANDS) {
        const required = ROLE_TIERS.find((entry) => entry.key === command.tier);
        const staffOnly = Boolean(required?.staff);
        if (staffOnly && !isPlatformAdmin(member, state.guild)) {
          if (!tier || tier.rank < required.rank) continue;
        }
        const key = staffOnly ? `${required.name}+` : 'Everyone';
        const list = groups.get(key) ?? [];
        list.push(`\`/${command.name}\` — ${command.description}`);
        groups.set(key, list);
      }
      const fields = [...groups.entries()].map(([name, list]) => ({
        name,
        value: list.join('\n').slice(0, 1024),
      }));
      fields.push({
        name: 'Need help?',
        value:
          'Ask in **#member-questions**. Bugs go to **#bug-reports**, account and linking help to **#support-tickets** or **#account-linking**.',
      });
      return embedReply(interaction, actionEmbed({ title: 'LoftLife commands', description: '', fields }));
    },

    async link(interaction, member) {
      if (!platform.enabled) {
        return respond(
          interaction,
          'Account linking is not configured on this gateway yet. Staff have been notified — please use **#member-questions** in the meantime.'
        );
      }
      const now = Date.now();
      const last = cooldowns.get(member.id) ?? 0;
      if (now - last < 3000) return respond(interaction, 'Wait a moment before trying again.');
      cooldowns.set(member.id, now);

      const code = interaction.options.getString('code', true).trim().toUpperCase();
      await interaction.deferReply({ flags: EPHEMERAL });
      try {
        const info = await platform.verifyLink({
          code,
          discordUserId: member.id,
          discordUsername: member.user.tag,
        });
        if (info?.suspendedUntil && Number(info.suspendedUntil) > Date.now()) {
          return interaction.editReply({
            content:
              'That LoftLife account is suspended, so it cannot be linked right now. Contact **#member-questions**.',
          });
        }
        const { granted, notes } = await applyLinkedRoles(member, info);
        const lines = [
          `Linked to LoftLife account **${info.handle ?? info.displayName ?? 'account'}**.`,
          granted.length ? `Roles applied: ${granted.join(', ')}.` : 'Your roles were already up to date.',
          ...notes,
        ].filter(Boolean);
        await interaction.editReply({ content: lines.join('\n') });
        await postLog({
          title: 'Account linked',
          description: `${member.user.tag} (${member.id}) linked to ${info.handle ?? 'a LoftLife account'}.`,
        });
      } catch (error) {
        const message =
          error?.status === 404 || error?.status === 410
            ? 'That code is invalid or has expired. Generate a new one in LoftLife → Settings → Account → Discord.'
            : error?.status === 409
              ? 'That Discord account or LoftLife account is already linked. Use `/unlink` first or contact staff.'
              : error?.message || 'Linking failed. Try again shortly.';
        logger.warn('Link failed', { status: error?.status, code: error?.code });
        await interaction.editReply({ content: message });
      }
    },

    async unlink(interaction, member) {
      if (!platform.enabled) {
        return respond(interaction, 'Account linking is not configured on this gateway.');
      }
      await interaction.deferReply({ flags: EPHEMERAL });
      try {
        const result = await platform.unlink({ discordUserId: member.id });
        if (!result?.unlinked) {
          return interaction.editReply({ content: 'This Discord account is not linked.' });
        }
        const { removed, granted } = await removeLinkedRoles(member);
        await interaction.editReply({
          content: `Unlinked.${removed.length ? ` Removed: ${removed.join(', ')}.` : ''}${
            granted.length ? ` Added: ${granted.join(', ')}.` : ''
          }`,
        });
        await postLog({ title: 'Account unlinked', description: `${member.user.tag} unlinked their account.` });
      } catch (error) {
        logger.warn('Unlink failed', { status: error?.status, code: error?.code });
        await interaction.editReply({ content: error?.message || 'Could not unlink right now.' });
      }
    },

    async whois(interaction, member) {
      const user = interaction.options.getUser('member');
      if (user && user.id !== member.id && !canViewLinkDetails(member)) {
        return respond(interaction, 'Only staff can check other members.');
      }
      const target = user?.id ?? member.id;
      if (!platform.enabled) {
        return respond(interaction, 'Account linking is not configured on this gateway yet.');
      }
      await interaction.deferReply({ flags: EPHEMERAL });
      const info = await platform.lookup({ discordUserId: target }).catch(() => null);
      const fields = [];
      if (info?.linked) {
        fields.push(
          { name: 'LoftLife account', value: `**${info.handle ?? info.displayName ?? 'account'}**`, inline: true },
          { name: 'Linked', value: info.linkedAt ? `<t:${Math.floor(Number(info.linkedAt) / 1000)}:R>` : 'Yes', inline: true },
          { name: 'Platform staff', value: info.staffRole || 'None', inline: true }
        );
      } else {
        fields.push({ name: 'Status', value: 'Not linked. Use the code flow in **#account-linking**.' });
      }
      return embedReply(interaction, actionEmbed({ title: 'LoftLife link', description: '', fields }));
    },

    async sync(interaction, member) {
      if (!platform.enabled) return respond(interaction, 'Account linking is not configured on this gateway.');
      const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
      if (!target) return respond(interaction, 'That member is not in this server.');
      await interaction.deferReply({ flags: EPHEMERAL });
      const info = await platform.lookup({ discordUserId: target.id }).catch((error) => {
        logger.warn('Sync lookup failed', { error: error.message });
        return null;
      });
      if (!info?.linked) {
        return interaction.editReply({ content: `${target.user.tag} has no linked LoftLife account.` });
      }
      const { granted, removed, notes } = await applyLinkedRoles(target, info);
      await interaction.editReply({
        content: `Synced **${info.handle ?? target.user.tag}**. Granted: ${granted.join(', ') || 'nothing new'}. Removed: ${removed.join(', ') || 'nothing'}.${
          notes.length ? `\n${notes.join('\n')}` : ''
        }`,
      });
      await postLog({
        title: 'Member roles synchronized',
        description: `${interaction.user.tag} synced ${target.user.tag}.`,
      });
      return null;
    },

    async room(interaction) {
      const sub = interaction.options.getSubcommand(true);
      const context = await roomContext(interaction);
      if (!context) return;

      if (sub === 'rename') {
        const ok = await renameRoom(context, interaction.options.getString('name', true), interaction);
        if (ok) return respond(interaction, `Renamed to **${context.voice.name}**.`);
        return;
      }
      if (sub === 'limit') {
        const number = interaction.options.getInteger('number', true);
        await context.voice.setUserLimit(number, `Limit set by ${context.member.user.tag}`);
        return respond(interaction, number === 0 ? 'Room limit removed.' : `Room limited to ${number}.`);
      }
      if (sub === 'lock' || sub === 'unlock') {
        await setRoomAccess(context, { open: sub === 'unlock' });
        return respond(interaction, sub === 'lock' ? 'Room locked.' : 'Room unlocked.');
      }
      if (sub === 'invite') {
        const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
        if (!target) return respond(interaction, 'That member is not in this server.');
        await context.voice.permissionOverwrites.edit(
          target,
          { ViewChannel: true, Connect: true, Speak: true },
          { reason: 'Room invite' }
        );
        if (context.chat) {
          await context.chat.permissionOverwrites.edit(
            target,
            { ViewChannel: true, ReadMessageHistory: true, SendMessages: true },
            { reason: 'Room invite' }
          );
        }
        return respond(interaction, `Allowed **${target.user.tag}** into the room.`);
      }
      if (sub === 'kick') {
        const target = await state.guild.members.fetch(interaction.options.getUser('member', true).id).catch(() => null);
        if (!target) return respond(interaction, 'That member is not in this server.');
        if (target.id === context.room.ownerId) {
          return respond(interaction, 'The room owner cannot be removed. Delete the room instead.');
        }
        if (target.voice?.channelId === context.voice.id) {
          await target.voice.disconnect('Removed from temporary room by owner').catch(() => {});
        }
        await context.voice.permissionOverwrites.delete(target, 'Room access removed').catch(() => {});
        if (context.chat) {
          await context.chat.permissionOverwrites.delete(target, 'Room access removed').catch(() => {});
        }
        return respond(interaction, `Removed **${target.user.tag}** from the room.`);
      }
      if (sub === 'delete') {
        await deleteRoom(context.voice.id, `Room deleted by ${context.member.user.tag}`);
        return respond(interaction, 'Room deleted.');
      }
      return respond(interaction, 'Unknown room action.');
    },
  };

  /* ------------------------------ dispatch ------------------------------- */

  async function onCommand(interaction) {
    const definition = COMMAND_BY_NAME[interaction.commandName];
    if (!definition) {
      return respond(interaction, 'That command is not available.');
    }
    if (!interaction.inGuild() || interaction.guildId !== config.guildId) {
      return respond(interaction, 'LoftLife commands only work in the official LoftLife server.');
    }
    const guild = state.guild ?? interaction.guild;
    const member = await guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member) return respond(interaction, 'I could not load your membership. Try again.');

    const auth = authorize({
      member,
      guild,
      minTier: definition.tier,
      capability: definition.capability,
    });
    if (!auth.allowed) {
      return respond(interaction, auth.reason ?? 'You do not have permission to use this command.');
    }

    const handler = commandHandlers[definition.name];
    if (!handler) return respond(interaction, 'That command is not implemented.');
    await handler(interaction, member);
  }

  async function onSelfRoles(interaction) {
    if (!interaction.inGuild()) return interaction.reply({ content: 'Use this in the server.', flags: EPHEMERAL });
    const member = await interaction.guild.members.fetch(interaction.user.id);
    const selected = new Set(interaction.values);
    const added = [];
    const removed = [];
    const missing = [];
    for (const spec of SELF_ASSIGNABLE_ROLES) {
      const role = interaction.guild.roles.cache.find((item) => item.name === spec.name);
      if (!role) {
        missing.push(spec.name);
        continue;
      }
      // Only notification roles are self-assignable; anything else is refused
      // even if a crafted interaction asks for it.
      const check = checkSelfAssignment({ member, role, guild: interaction.guild });
      if (!check.allowed) {
        missing.push(`${spec.name} (${check.reason})`);
        continue;
      }
      if (selected.has(spec.name)) {
        if (!member.roles.cache.has(role.id)) {
          await member.roles.add(role, 'Self-assigned notification role').catch(() => {});
          added.push(spec.name);
        }
      } else if (member.roles.cache.has(role.id)) {
        await member.roles.remove(role, 'Self-assigned notification role removed').catch(() => {});
        removed.push(spec.name);
      }
    }
    const lines = ['Your community roles are updated.'];
    if (added.length) lines.push(`Added: ${added.join(', ')}`);
    if (removed.length) lines.push(`Removed: ${removed.join(', ')}`);
    if (missing.length) lines.push(`Missing roles (ask staff): ${missing.join(', ')}`);
    return interaction.reply({ content: lines.join('\n'), flags: EPHEMERAL }).catch(() => {});
  }

  async function onRoomButton(interaction) {
    const action = parseRoomAction(interaction.customId);
    if (!action) return;
    const member = await state.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
    const context = await resolveRoom(interaction);
    if (!context.room || !context.voice) {
      return interaction.reply({ content: 'This room no longer exists.', flags: EPHEMERAL }).catch(() => {});
    }
    const check = canControlRoom({ room: context.room, userId: member.id, tier: memberTier(member) });
    if (!check.allowed) {
      return interaction.reply({ content: check.reason, flags: EPHEMERAL }).catch(() => {});
    }

    if (action === 'rename') {
      const modal = new ModalBuilder()
        .setCustomId(ROOM_RENAME_MODAL_ID)
        .setTitle('Rename your room')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('name')
              .setLabel('Room name')
              .setStyle(TextInputStyle.Short)
              .setMinLength(2)
              .setMaxLength(90)
              .setRequired(true)
              .setValue(context.voice.name.slice(0, 90))
          )
        );
      return interaction.showModal(modal);
    }
    if (action === 'lock' || action === 'unlock') {
      await setRoomAccess(context, { open: action === 'unlock' });
      return interaction
        .reply({ content: action === 'lock' ? 'Room locked.' : 'Room unlocked.', flags: EPHEMERAL })
        .catch(() => {});
    }
    if (action === 'delete') {
      await deleteRoom(context.voice.id, `Room deleted by ${member.user.tag}`);
      return interaction.reply({ content: 'Room deleted.', flags: EPHEMERAL }).catch(() => {});
    }
  }

  async function onRoomRenameModal(interaction) {
    const member = await state.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
    const context = await resolveRoom(interaction);
    if (!context.room || !context.voice) {
      return interaction.reply({ content: 'This room no longer exists.', flags: EPHEMERAL }).catch(() => {});
    }
    const check = canControlRoom({ room: context.room, userId: member.id, tier: memberTier(member) });
    if (!check.allowed) {
      return interaction.reply({ content: check.reason, flags: EPHEMERAL }).catch(() => {});
    }
    const name = interaction.fields.getTextInputValue('name');
    await interaction.deferReply({ flags: EPHEMERAL });
    const ok = await renameRoom({ ...context, member }, name, interaction);
    if (ok) return interaction.editReply({ content: `Renamed to **${context.voice.name}**.` });
    return null;
  }

  async function onInteraction(interaction) {
    try {
      if (interaction.isChatInputCommand()) return await onCommand(interaction);
      if (interaction.isStringSelectMenu() && interaction.customId === 'loftlife:self-roles') {
        return await onSelfRoles(interaction);
      }
      if (interaction.isButton()) return await onRoomButton(interaction);
      if (interaction.isModalSubmit() && interaction.customId === ROOM_RENAME_MODAL_ID) {
        return await onRoomRenameModal(interaction);
      }
    } catch (error) {
      logger.exception('Interaction failed', error, { command: interaction.commandName, customId: interaction.customId });
      const content = 'Something went wrong on my side. Staff have the details — please try again.';
      if (interaction.deferred) await interaction.editReply({ content }).catch(() => {});
      else if (!interaction.replied) {
        await interaction.reply({ content, flags: EPHEMERAL }).catch(() => {});
      }
    }
  }

  /* -------------------------------- events ------------------------------- */

  async function onVoiceState(before, after) {
    if (after.guild?.id !== config.guildId) return;
    const member = after.member;
    if (!member || member.user.bot) return;

    const lobbyId = state.lobbyId;
    const joinedLobby = Boolean(
      after.channel &&
        (lobbyId ? after.channelId === lobbyId : after.channel.name === config.names.createChannel) &&
        before.channelId !== after.channelId
    );

    if (joinedLobby) {
      try {
        const existing = state.rooms.byOwner(member.id);
        if (existing) {
          const current = await state.guild.channels.fetch(existing.voiceId).catch(() => null);
          if (current) {
            await member.voice.setChannel(current, 'Returning to your temporary room');
            await member
              .send({
                embeds: [
                  actionEmbed({
                    title: 'You already have a room',
                    description: `Moved you back to **${current.name}**. Delete it with \`/room delete\` to open a new one.`,
                  }),
                ],
              })
              .catch(() => {});
            return;
          }
          state.rooms.remove(existing.voiceId);
        }
        await createRoom(member);
      } catch (error) {
        logger.exception('Join-to-Create failed', error, { member: member.id });
        await postLog({
          title: 'Join-to-Create failed',
          description: error.message,
          color: BRAND.danger,
        });
      }
    }

    if (before.channelId && before.channelId !== after.channelId) {
      await maybeCleanupEmpty(before.channelId).catch((error) =>
        logger.warn('Room cleanup failed', { error: error.message })
      );
    }
  }

  async function onChannelDelete(channel) {
    const room = state.rooms.get(channel.id);
    if (room) {
      state.rooms.remove(channel.id);
      if (room.chatId) {
        await state.guild.channels.delete(room.chatId, 'Temporary room was deleted').catch(() => {});
      }
      return;
    }
    const parsed = parseRoomChatTopic(channel.topic);
    if (parsed) {
      const live = state.rooms.get(parsed.voiceId);
      if (live) {
        live.chatId = null;
        logger.warn('Room chat deleted; voice room kept', { voiceId: parsed.voiceId });
      }
      return;
    }
    if (state.lobbyId === channel.id) {
      state.lobbyId = null;
      await postLog({
        title: 'Join-to-Create lobby removed',
        description: 'Run /setup to recreate the lobby channel.',
        color: BRAND.warning,
      });
    }
    if (state.categoryId === channel.id) state.categoryId = null;
    if (state.logChannelId === channel.id) state.logChannelId = null;
    if (state.modLogChannelId === channel.id) state.modLogChannelId = null;
  }

  async function onGuildMemberAdd(member) {
    if (member.guild.id !== config.guildId) return;
    try {
      // Every new member starts as a Guest with onboarding access; the
      // verified/member/player roles arrive through account linking.
      const guest = await addRoleIfMissing(member, 'Guest', 'LoftLife automatic guest onboarding');
      if (guest.missing) {
        logger.warn('Guest role is missing; run /update', { member: member.id });
      }
      if (platform.enabled) {
        const info = await platform.lookup({ discordUserId: member.id }).catch(() => null);
        if (info?.linked && !info.suspendedUntil) await applyLinkedRoles(member, info);
      }
      await member.send({ embeds: [welcomeDirectMessage(member.guild.name)] }).catch(() => {});
      await postLog({
        title: 'Member joined',
        description: `${member.user.tag} (${member.id}) joined.`,
      });
    } catch (error) {
      logger.warn('Member onboarding failed', { member: member.id, error: error.message });
    }
  }

  async function onMessage(message) {
    if (message.guildId !== config.guildId || message.author.bot || !message.member) return;
    if (isStaff(message.member)) return;
    const now = Date.now();
    const recent = (spam.get(message.author.id) ?? []).filter((at) => now - at < 6000);
    recent.push(now);
    spam.set(message.author.id, recent);
    if (recent.length >= 7) {
      spam.delete(message.author.id);
      await message.delete().catch(() => {});
      await message.member.timeout(60_000, 'LoftLife anti-spam: message rate limit').catch(() => {});
      await modLog('AutoMod timeout', {
        actor: { user: { tag: 'LoftLife AutoMod' } },
        target: message.member,
        reason: '7 messages in 6 seconds',
      });
    }
  }

  return {
    onInteraction,
    onVoiceState,
    onChannelDelete,
    onGuildMemberAdd,
    onMessage,
    sweepRooms,
    recoverRooms,
    createRoom,
    deleteRoom,
    logChannel,
    postLog,
  };
}
