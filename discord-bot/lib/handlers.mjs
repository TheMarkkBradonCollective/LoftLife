/**
 * Gateway behaviour: commands, support tickets, reports, approved
 * announcements, onboarding, voice rooms and anti-spam.
 *
 * Every command re-checks authorization server-side; Discord's
 * `defaultMemberPermissions` is treated as cosmetic only. Account authority
 * always belongs to the LoftLife platform: a Discord role never grants an
 * in-game permission and a Discord moderation action never becomes an in-game
 * punishment by itself.
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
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
  TICKET_BUTTONS,
  actionEmbed,
  reportEmbed,
  roomPanel,
  ticketAssignedEmbed,
  ticketClosedEmbed,
  ticketEmbed,
  ticketReopenedEmbed,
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
  isPlatformAdmin,
  memberTier,
} from './permissions.mjs';
import { discordRoleForPlatformStaff } from './platform.mjs';
import {
  ROLE_GROUP,
  ROLE_TIERS,
  TIER_BY_KEY,
  describeHierarchy,
  tierForRoleName,
} from './roles.mjs';
import {
  ANNOUNCEMENT_KINDS,
  announcementChannelFor,
  announcementEmbed,
  announcementKey,
  selectAnnouncements,
} from './announcements.mjs';
import { CHANNEL_NAMES, LOG_CHANNEL_ALIASES, MOD_LOG_CHANNEL_ALIASES } from './layout.mjs';
import { reconcileRoles } from './role-sync.mjs';
import { setupCommunityServer } from './setup.mjs';
import {
  TICKET_CATEGORIES,
  applyStatus,
  categoryLabel,
  createNote,
  describeTicket,
  platformTicket,
  sanitizeTicketText,
  ticketId,
  ticketThreadName,
} from './support.mjs';

const P = PermissionsBitField.Flags;
const EPHEMERAL = MessageFlags.Ephemeral;
const DAY_MS = 24 * 60 * 60 * 1000;
const TICKET_NOTE_MODAL = 'loftlife:ticket:note';
const TICKET_MODAL_PREFIX = 'loftlife:ticket:note:';

function isStaff(member) {
  const tier = memberTier(member);
  return Boolean(tier && tier.staff);
}

function ephemeralPayload(content) {
  return typeof content === 'string' ? { content, flags: EPHEMERAL } : { ...content, flags: EPHEMERAL };
}

function memberHasAnyRole(member, roleNames) {
  return member.roles?.cache?.some((role) => roleNames.includes(role.name)) ?? false;
}

export function createGateway({ client, config, logger, state, platform }) {
  state.rooms ??= new RoomRegistry();
  state.tickets ??= new Map();
  const cooldowns = new Map();
  const spam = new Map();
  const postedAnnouncements = new Set();
  let announcementTimer = null;
  let lastAnnouncementRun = 0;

  /* ------------------------------ responses ------------------------------ */

  async function respond(interaction, content, { ephemeral = true } = {}) {
    const payload = ephemeral
      ? ephemeralPayload(content)
      : { ...(typeof content === 'string' ? { content } : content) };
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

  async function logChannel(kind = 'log') {
    const guild = state.guild;
    if (!guild) return null;
    const stored = kind === 'mod' ? state.modLogChannelId : state.logChannelId;
    const names = kind === 'mod' ? MOD_LOG_CHANNEL_ALIASES : LOG_CHANNEL_ALIASES;
    const byId = stored ? guild.channels.cache.get(stored) : null;
    if (byId?.isTextBased?.()) return byId;
    const byName = guild.channels.cache.find(
      (channel) => channel.isTextBased?.() && names.includes(channel.name)
    );
    if (byName) {
      if (kind === 'mod') state.modLogChannelId = byName.id;
      else state.logChannelId = byName.id;
    }
    return byName ?? null;
  }

  async function postLog({
    title,
    description,
    fields = [],
    color = BRAND.color,
    channel = 'log',
  }) {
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
      channel: 'mod',
      fields: [
        {
          name: 'Member',
          value: target ? `${target.user?.tag ?? target.tag ?? target.id} (${target.id})` : '—',
          inline: true,
        },
        { name: 'Reason', value: reason || 'No reason provided', inline: true },
        { name: 'In-game effect', value: 'None — validate in the LoftLife console first', inline: true },
        ...extra,
      ],
    });
  }

  /* --------------------------- role application -------------------------- */

  function roleByName(name) {
    return state.guild?.roles.cache.find((role) => role.name === name) ?? null;
  }

  function baselineRoleName() {
    return tierForRoleName(config.names.memberRole)?.name ?? TIER_BY_KEY.member.name;
  }

  /**
   * Every hierarchy role the integration may grant or revoke. Founder is
   * excluded: it is never auto-granted and never auto-removed.
   */
  const INTEGRATION_ROLES = Object.freeze(
    ROLE_TIERS.filter((tier) => tier.key !== 'founder').map((tier) => tier.name)
  );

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

  /** Desired hierarchy roles for a linked platform account. */
  function desiredRoleNames(info) {
    const desired = new Set([baselineRoleName()]);
    const notes = [];
    if (info?.cityCreator) desired.add(TIER_BY_KEY['city-creator'].name);
    if (config.roleSync.staff && info?.staffRole) {
      const name = discordRoleForPlatformStaff(info.staffRole);
      if (!name) notes.push('That platform staff role has no Discord equivalent.');
      else if (name === TIER_BY_KEY.founder.name && !config.roleSync.founder) {
        notes.push('Founder is never granted automatically; assign it manually after verification.');
      } else if (name !== TIER_BY_KEY.founder.name) {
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

    // Demotions and revoked authority: remove managed roles the platform no
    // longer authorizes. Founder is never in this list.
    for (const name of INTEGRATION_ROLES) {
      if (desired.has(name)) continue;
      if (await removeRoleIfPresent(member, name, 'LoftLife role synchronization')) removed.push(name);
    }

    if (granted.length + removed.length > 0) {
      await postLog({
        title: 'Member roles synchronized',
        description: `${member.user?.tag ?? member.id}: +${granted.join(', ') || 'none'} / -${removed.join(', ') || 'none'}`,
      });
      if (platform.enabled) {
        await platform
          .roleSync({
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
    for (const tier of ROLE_TIERS) {
      if (tier.key === 'founder' || tier.key === 'member') continue;
      if (await removeRoleIfPresent(member, tier.name, 'LoftLife account unlinked')) {
        removed.push(tier.name);
      }
    }
    // Keep the community role: unlinking removes game-derived roles, not
    // membership of the server.
    return { removed, granted: [] };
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
    const memberRole = roleByName(baselineRoleName());
    const voiceOverwrites = [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel, P.Connect] },
      {
        id: member.id,
        allow: [P.ViewChannel, P.ManageChannels, P.MoveMembers, P.Connect, P.Speak, P.ReadMessageHistory],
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
      if (room.chatId) {
        await state.guild.channels.delete(room.chatId, 'Room no longer exists').catch(() => {});
      }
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
    for (const id of plan.deleteChats) {
      await guild.channels.delete(id, 'LoftLife recovery: orphaned room chat').catch(() => {});
    }
    for (const id of plan.deleteVoices) {
      await guild.channels.delete(id, 'LoftLife recovery: empty temporary room').catch(() => {});
    }
    for (const room of plan.rooms) state.rooms.register(room);
    for (const item of plan.needsAttention) logger.warn('Temporary room needs attention', item);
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

  /* ------------------------------- tickets ------------------------------- */

  function channelForTicket(kind) {
    const name = kind === 'report' ? CHANNEL_NAMES.reports : CHANNEL_NAMES.supportTickets;
    const stored = kind === 'report' ? state.reportsChannelId : state.supportChannelId;
    const byId = stored ? state.guild.channels.cache.get(stored) : null;
    if (byId) return byId;
    return (
      state.guild.channels.cache.find(
        (channel) => channel.name === name && channel.isTextBased?.()
      ) ?? null
    );
  }

  function nextTicketSequence() {
    let sequence = state.tickets.size + 1;
    for (;;) {
      const candidate = ticketId(sequence);
      if (!state.tickets.has(candidate)) return candidate;
      sequence += 1;
    }
  }

  function ticketByThread(channelId) {
    for (const record of state.tickets.values()) {
      if (record.threadId === channelId) return record;
    }
    return null;
  }

  async function persistTicket(record) {
    if (!platform.enabled) return { persisted: false };
    try {
      await platform.upsertTicket({ ticket: platformTicket(record) });
      return { persisted: true };
    } catch (error) {
      logger.warn('Ticket persistence failed', { ticketId: record.id, error: error.message });
      return { persisted: false };
    }
  }

  async function addStaffToThread(thread, staffNames) {
    let added = 0;
    const members = await state.guild.members.fetch().catch(() => null);
    const list = members
      ? [...members.values()].filter(
          (member) => !member.user.bot && memberHasAnyRole(member, staffNames)
        )
      : [];
    for (const member of list.slice(0, config.tickets.staffMemberLimit)) {
      const ok = await thread.members.add(member.id).then(() => true).catch(() => false);
      if (ok) added += 1;
    }
    return added;
  }

  async function openTicket(interaction, member, { kind, category, subject, details }) {
    const parent = channelForTicket(kind);
    if (!parent) {
      return respond(
        interaction,
        `I could not find **#${kind === 'report' ? CHANNEL_NAMES.reports : CHANNEL_NAMES.supportTickets}**. Run /setup, then try again.`
      );
    }
    const open = [...state.tickets.values()].filter(
      (record) => record.discordUserId === member.id && record.status !== 'closed'
    );
    if (open.length >= config.tickets.maxOpenPerUser) {
      return respond(
        interaction,
        `You already have ${open.length} open ticket(s). Add to <#${open[0].threadId}> or wait for staff to close it.`
      );
    }
    await interaction.deferReply({ flags: EPHEMERAL });

    const id = nextTicketSequence();
    const cleanSubject = sanitizeTicketText(subject, 120);
    const cleanDetails = sanitizeTicketText(details, 1500);
    const thread = await parent.threads
      .create({
        name: ticketThreadName({ id, category, handle: member.user.username }),
        type: ChannelType.PrivateThread,
        invitable: false,
        autoArchiveDuration: 10080,
        reason: `LoftLife ${kind}: ${id}`,
      })
      .catch((error) => {
        logger.warn('Ticket thread creation failed', { error: error.message });
        return null;
      });
    if (!thread) {
      return interaction.editReply({
        content:
          'I could not open a private thread. Ask staff to check the bot’s **Create Private Threads** permission in the ticket channel.',
      });
    }

    const now = Date.now();
    const record = {
      id,
      kind,
      category,
      subject: cleanSubject,
      details: cleanDetails,
      discordUserId: member.id,
      status: 'open',
      assigneeId: null,
      threadId: thread.id,
      channelId: parent.id,
      openedAt: now,
      updatedAt: now,
      closedAt: null,
      transcript: '',
    };
    state.tickets.set(id, record);
    await persistTicket(record);

    await thread.members.add(member.id).catch(() => {});
    const staffNames = kind === 'report' ? ROLE_GROUP.moderation : ROLE_GROUP.staff;
    await addStaffToThread(thread, staffNames);

    const embed = kind === 'report' ? reportEmbed(record) : ticketEmbed(record);
    const components =
      kind === 'report'
        ? [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(TICKET_BUTTONS.reportClose)
                .setLabel('Close report')
                .setStyle(ButtonStyle.Secondary)
            ),
          ]
        : [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(TICKET_BUTTONS.assign)
                .setLabel('Assign to me')
                .setStyle(ButtonStyle.Secondary),
              new ButtonBuilder()
                .setCustomId(TICKET_BUTTONS.note)
                .setLabel('Staff note')
                .setStyle(ButtonStyle.Secondary),
              new ButtonBuilder()
                .setCustomId(TICKET_BUTTONS.close)
                .setLabel('Close')
                .setStyle(ButtonStyle.Danger)
            ),
          ];
    await thread
      .send({
        content: kind === 'report' ? `<@${member.id}>` : `<@${member.id}> · staff will reply here`,
        embeds: [embed],
        components,
      })
      .catch((error) => logger.warn('Ticket starter message failed', { error: error.message }));

    await interaction.editReply({
      content: `Your private ${kind === 'report' ? 'report' : 'ticket'} is open: <#${thread.id}>. Only you and authorized staff can see it.`,
    });
    await postLog({
      title: kind === 'report' ? 'Member report opened' : 'Support ticket opened',
      description: `${member.user.tag} opened ${id} (${categoryLabel(category)}) in <#${thread.id}>.`,
    });
    return null;
  }

  async function ticketContext(interaction) {
    const channelId = interaction.channel?.id;
    const record = channelId ? ticketByThread(channelId) : null;
    if (record) return record;
    if (platform.enabled) {
      // Recover a record after a restart or from another gateway instance.
      const list = await platform.listTickets({ limit: 100 }).catch(() => null);
      for (const item of list?.tickets ?? []) {
        if (item.threadId === channelId) {
          const rebuilt = {
            id: String(item.id),
            kind: String(item.category ?? '').startsWith('report') ? 'report' : 'support',
            category: String(item.category ?? 'other'),
            subject: String(item.subject ?? ''),
            details: '',
            discordUserId: String(item.discordUserId ?? ''),
            status: String(item.status ?? 'open'),
            assigneeId: item.assigneeDiscordId ?? null,
            threadId: String(item.threadId ?? ''),
            channelId: String(item.channelId ?? ''),
            openedAt: Number(item.openedAt ?? Date.now()),
            updatedAt: Number(item.updatedAt ?? Date.now()),
            closedAt: item.closedAt ? Number(item.closedAt) : null,
            transcript: String(item.transcript ?? ''),
          };
          state.tickets.set(rebuilt.id, rebuilt);
          return rebuilt;
        }
      }
    }
    return null;
  }

  async function updateTicket(interaction, record, status, { transcript = '' } = {}) {
    const result = applyStatus(record, status, {
      actorId: interaction.user.id,
      transcript,
    });
    if (result.error) {
      await respond(interaction, result.error);
      return null;
    }
    state.tickets.set(result.record.id, result.record);
    await persistTicket(result.record);
    return result.record;
  }

  async function transcriptFor(thread) {
    const messages = await thread.messages.fetch({ limit: 100 }).catch(() => null);
    if (!messages) return '';
    const lines = [...messages.values()]
      .sort((a, b) => a.createdTimestamp - b.createdTimestamp)
      .map((message) => `${message.author?.tag ?? message.author?.username ?? 'unknown'}: ${message.content ?? ''}`)
      .join('\n');
    return lines.slice(0, config.tickets.transcriptLimit);
  }

  async function closeTicket(interaction, record) {
    const thread = await state.guild.channels.fetch(record.threadId).catch(() => null);
    const transcript = thread ? await transcriptFor(thread) : record.transcript;
    const updated = await updateTicket(interaction, record, 'closed', { transcript });
    if (!updated) return null;
    if (platform.enabled) {
      await platform
        .closeTicket({
          ticketId: updated.id,
          closedByDiscordId: interaction.user.id,
          transcript,
        })
        .catch((error) => logger.warn('Ticket close persistence failed', { error: error.message }));
    }
    if (thread) {
      await thread
        .send({ embeds: [ticketClosedEmbed(updated, interaction.user.id)] })
        .catch(() => {});
      await thread.members.remove(updated.discordUserId).catch(() => {});
      await thread.setArchived(true, 'LoftLife ticket closed').catch(() => {});
      if (thread.setLocked) await thread.setLocked(true, 'LoftLife ticket closed').catch(() => {});
    }
    await postLog({
      title: 'Ticket closed',
      description: `${interaction.user.tag} closed ${updated.id}.`,
      fields: [{ name: 'Transcript', value: transcript ? 'Stored with the ticket record' : 'Empty' }],
    });
    return respond(interaction, `Closed **${updated.id}**.`);
  }

  async function reopenTicket(interaction, record) {
    const updated = await updateTicket(interaction, record, 'open');
    if (!updated) return null;
    if (platform.enabled) {
      await platform
        .reopenTicket({ ticketId: updated.id })
        .catch((error) => logger.warn('Ticket reopen persistence failed', { error: error.message }));
    }
    const thread = await state.guild.channels.fetch(record.threadId).catch(() => null);
    if (thread) {
      await thread.setArchived(false, 'LoftLife ticket reopened').catch(() => {});
      if (thread.setLocked) await thread.setLocked(false, 'LoftLife ticket reopened').catch(() => {});
      await thread.members.add(updated.discordUserId).catch(() => {});
      await thread
        .send({ embeds: [ticketReopenedEmbed(updated, interaction.user.id)] })
        .catch(() => {});
    }
    await postLog({ title: 'Ticket reopened', description: `${interaction.user.tag} reopened ${updated.id}.` });
    return respond(interaction, `Reopened **${updated.id}**.`);
  }

  async function assignTicket(interaction, record) {
    const result = applyStatus(record, 'assigned', { actorId: interaction.user.id });
    if (result.error) {
      await respond(interaction, result.error);
      return null;
    }
    const updated = { ...result.record, assigneeId: interaction.user.id };
    state.tickets.set(updated.id, updated);
    await persistTicket(updated);
    if (platform.enabled) {
      await platform
        .assignTicket({ ticketId: updated.id, assigneeDiscordId: interaction.user.id })
        .catch((error) => logger.warn('Ticket assign persistence failed', { error: error.message }));
    }
    const thread = await state.guild.channels.fetch(updated.threadId).catch(() => null);
    if (thread) {
      await thread
        .send({ embeds: [ticketAssignedEmbed(updated, interaction.user.id)] })
        .catch(() => {});
    }
    await postLog({
      title: 'Ticket assigned',
      description: `${interaction.user.tag} took ${updated.id}.`,
    });
    return respond(interaction, `You are handling **${updated.id}**.`);
  }

  async function noteTicket(interaction, record, body) {
    const { note, error } = createNote({
      ticketId: record.id,
      authorId: interaction.user.id,
      body,
    });
    if (error) return respond(interaction, error);
    if (platform.enabled) {
      await platform
        .addTicketNote({
          ticketId: record.id,
          authorDiscordId: interaction.user.id,
          body: note.body,
        })
        .catch((error) => logger.warn('Ticket note persistence failed', { error: error.message }));
    }
    // Staff notes never appear in the player-visible thread.
    await postLog({
      title: 'Staff note added',
      description: `${interaction.user.tag} on ${record.id}: ${note.body}`,
      fields: [{ name: 'Ticket', value: `${record.id} · ${categoryLabel(record.category)}` }],
    });
    return respond(interaction, 'Staff note saved to the ticket record and the audit log.');
  }

  /* ---------------------------- announcements ---------------------------- */

  async function publishApproved(interaction = null) {
    lastAnnouncementRun = Date.now();
    if (!config.announcements.enabled) {
      return { posted: 0, skipped: [], disabled: true };
    }
    if (!platform.enabled) {
      return { posted: 0, skipped: [], unavailable: true };
    }
    const claimed = await platform
      .claimAnnouncements({ limit: config.announcements.batchLimit })
      .catch((error) => {
        logger.warn('Announcement claim failed', { error: error.message });
        return null;
      });
    if (!claimed) return { posted: 0, skipped: [], failed: true };

    const { ready, skipped } = selectAnnouncements(claimed.items ?? [], postedAnnouncements);
    let posted = 0;
    for (const item of ready) {
      const channelName = announcementChannelFor(item.kind);
      const channel =
        state.guild?.channels.cache.find(
          (entry) => entry.name === channelName && entry.isTextBased?.()
        ) ?? null;
      if (!channel) {
        await platform
          .reportAnnouncement({ id: item.id, ok: false, error: `channel #${channelName} missing` })
          .catch(() => {});
        skipped.push({ id: item.id, reason: `channel #${channelName} missing` });
        continue;
      }
      const message = await channel
        .send({ embeds: [announcementEmbed(item)] })
        .catch((error) => {
          logger.warn('Announcement post failed', { id: item.id, error: error.message });
          return null;
        });
      if (!message) {
        await platform
          .reportAnnouncement({ id: item.id, ok: false, error: 'post failed' })
          .catch(() => {});
        skipped.push({ id: item.id, reason: 'post failed' });
        continue;
      }
      postedAnnouncements.add(announcementKey(item));
      posted += 1;
      await platform
        .reportAnnouncement({ id: item.id, ok: true, messageId: message.id })
        .catch((error) => logger.warn('Announcement result report failed', { error: error.message }));
      await postLog({
        title: 'Approved update announced',
        description: `${item.title} → <#${channel.id}> (${ANNOUNCEMENT_KINDS[item.kind]?.label ?? item.kind}).`,
      });
    }
    for (const entry of skipped) {
      logger.warn('Announcement skipped', entry);
      if (entry.reason && !entry.reason.includes('already posted')) {
        await platform
          .reportAnnouncement({ id: entry.id, ok: false, error: entry.reason })
          .catch(() => {});
      }
    }
    if (interaction) {
      await respond(
        interaction,
        `Published ${posted} approved update(s).${skipped.length ? ` Skipped ${skipped.length} (see the audit log).` : ''}`
      );
    }
    return { posted, skipped };
  }

  function startAnnouncements() {
    if (!config.announcements.enabled || announcementTimer) return;
    announcementTimer = setInterval(
      () => void publishApproved().catch((error) => logger.warn('Announcement poll failed', { error: error.message })),
      config.announcements.pollSeconds * 1000
    );
    announcementTimer.unref?.();
  }

  function stopAnnouncements() {
    if (announcementTimer) clearInterval(announcementTimer);
    announcementTimer = null;
  }

  /* ------------------------------- commands ------------------------------ */

  const commandHandlers = {
    async setup(interaction) {
      await interaction.deferReply({ flags: EPHEMERAL });
      const member = await state.guild.members.fetch(interaction.user.id).catch(() => null);
      if (!isPlatformAdmin(member, state.guild)) {
        return interaction.editReply({ content: 'Only the server owner or a Founder can run /setup.' });
      }
      try {
        const summary = await setupCommunityServer(state.guild, { config, state, logger });
        const lines = [
          '**LoftLife server layout is set up.**',
          `Categories: ${summary.categories.join(' · ')}`,
          `Official roles present: ${summary.rolesVerified}/${ROLE_TIERS.length}`,
          `Guides posted: ${summary.embeds.posted} · updated: ${summary.embeds.updated}`,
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
        return interaction.editReply({ content: 'Only the server owner or a Founder can run /update.' });
      }
      const botMember = state.guild.members.me ?? (await state.guild.members.fetchMe());
      if (!botMember.permissions.has(P.ManageRoles)) {
        return interaction.editReply({
          content:
            'I cannot update roles: give the LoftLife bot role **Manage Roles**, then run /update again. No changes were made.',
        });
      }
      try {
        const report = await reconcileRoles(state.guild, botMember, {
          memberRoleName: baselineRoleName(),
          logger,
        });
        const lines = [
          '**LoftLife role hierarchy updated.**',
          '',
          report.hierarchy.join('\n'),
          '',
          report.orderedCorrectly
            ? `Order verified in Discord: all ${report.hierarchy.length} roles are in hierarchy order.`
            : 'Discord did not report the expected order. Check that the bot role sits above the LoftLife roles.',
          report.created.length ? `Created: ${report.created.join(', ')}` : 'No new roles were needed.',
          report.renamed.length ? `Renamed in place: ${report.renamed.join(', ')}` : '',
          report.migrated.length ? `Migrated members: ${report.migrated.join(', ')}` : '',
          report.deleted.length ? `Retired obsolete roles: ${report.deleted.join(', ')}` : '',
          report.retained.length ? `Kept for manual review: ${report.retained.join(', ')}` : '',
          report.kept.length ? `Skipped: ${report.kept.join(', ')}` : '',
          report.permissionIssues.length
            ? `Permission mismatches: ${report.permissionIssues.join('; ')}`
            : 'Permissions verified for every role in Discord.',
          report.colorIssues.length
            ? `Colour mismatches: ${report.colorIssues.join('; ')}`
            : 'Role colours verified against the LoftLife palette.',
          report.warnings.length ? `Action needed: ${report.warnings.join(' ')}` : '',
          'Founder was not assigned automatically and can only be managed by the server owner.',
        ].filter(Boolean);
        await interaction.editReply({ content: lines.join('\n') });
        await postLog({
          title: 'Role hierarchy reconciled',
          description: `Run by ${interaction.user.tag}. Created: ${report.created.join(', ') || 'none'}.`,
        });
      } catch (error) {
        logger.exception('/update failed', error);
        await interaction.editReply({
          content: `Role update failed: ${error.message}\nMove the LoftLife bot role above the LoftLife roles (Server Settings → Roles), then retry.`,
        });
      }
    },

    async announce(interaction) {
      const channelOption = interaction.options.getChannel('channel');
      const target =
        channelOption?.isTextBased?.() && channelOption
          ? channelOption
          : state.guild.channels.cache.find(
              (channel) => channel.name === CHANNEL_NAMES.announcements && channel.isTextBased?.()
            );
      if (!target) return respond(interaction, 'I could not find #announcements. Run /setup first.');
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

    async 'publish-updates'(interaction) {
      await interaction.deferReply({ flags: EPHEMERAL });
      const result = await publishApproved();
      if (result.disabled) return interaction.editReply({ content: 'Automated announcements are disabled.' });
      if (result.unavailable) {
        return interaction.editReply({
          content: 'LoftLife announcements need the platform service secret configured.',
        });
      }
      if (result.failed) {
        return interaction.editReply({ content: 'Could not reach LoftLife to claim approved updates.' });
      }
      await interaction.editReply({
        content: `Published ${result.posted} approved update(s)${
          result.skipped.length ? `, skipped ${result.skipped.length}` : ''
        }.`,
      });
    },

    async warn(interaction, member) {
      const target = await state.guild.members
        .fetch(interaction.options.getUser('member', true).id)
        .catch(() => null);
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
      const target = await state.guild.members
        .fetch(interaction.options.getUser('member', true).id)
        .catch(() => null);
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
      await target.timeout(minutes * 60_000, reason);
      await modLog('Timeout', {
        actor: interaction.member,
        target,
        reason,
        extra: [{ name: 'Duration', value: `${minutes} minute(s)`, inline: true }],
      });
      return respond(interaction, `Timed out **${target.user.tag}** for ${minutes} minute(s).`);
    },

    async untimeout(interaction, member) {
      const target = await state.guild.members
        .fetch(interaction.options.getUser('member', true).id)
        .catch(() => null);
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
      const target = await state.guild.members
        .fetch(interaction.options.getUser('member', true).id)
        .catch(() => null);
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
      const target = await state.guild.members
        .fetch(interaction.options.getUser('member', true).id)
        .catch(() => null);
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
        channel: 'mod',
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
        (message) =>
          Date.now() - message.createdTimestamp < 14 * DAY_MS &&
          (!user || message.author.id === user.id)
      );
      const deleted = await channel.bulkDelete(fresh, true).catch(() => null);
      await postLog({
        title: 'Messages purged',
        description: `${interaction.user.tag} deleted ${deleted?.size ?? 0} message(s) in <#${channel.id}>.`,
        channel: 'mod',
      });
      return respond(interaction, `Deleted ${deleted?.size ?? 0} message(s).`);
    },

    async slowmode(interaction) {
      const seconds = interaction.options.getInteger('seconds', true);
      if (!interaction.channel?.isTextBased?.()) {
        return respond(interaction, 'Slowmode applies to text channels.');
      }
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
        channel: 'mod',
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
        channel: 'mod',
      });
      return respond(interaction, `Unlocked <#${channel.id}>.`);
    },

    async help(interaction, member) {
      const tier = memberTier(member);
      const groups = new Map();
      for (const command of COMMANDS) {
        const required = TIER_BY_KEY[command.tier];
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
        value: `\`/support\` opens a private ticket. Bugs go to **#${CHANNEL_NAMES.bugReports}**, general help to **#${CHANNEL_NAMES.questions}** and **#${CHANNEL_NAMES.playerHelp}**.`,
      });
      return embedReply(interaction, actionEmbed({ title: 'LoftLife commands', description: '', fields }));
    },

    async verify(interaction, member) {
      if (!platform.enabled) {
        return respond(
          interaction,
          'Account linking is not configured on this gateway. Staff have been notified — use the ticket system in the meantime.'
        );
      }
      await interaction.deferReply({ flags: EPHEMERAL });
      const info = await platform.lookup({ discordUserId: member.id }).catch(() => null);
      if (!info?.linked) {
        return interaction.editReply({
          content:
            'You are not linked yet.\n1. Sign in to LoftLife.\n2. Settings → Account → Discord → **Get link code**.\n3. Run `/link-account` with that code.',
        });
      }
      if (Number(info.suspendedUntil ?? 0) > Date.now()) {
        return interaction.editReply({
          content: 'Your LoftLife account is currently suspended, so roles cannot be synchronized. Open a ticket with `/support`.',
        });
      }
      const { granted, removed, notes } = await applyLinkedRoles(member, info);
      return interaction.editReply({
        content: [
          `Linked to **${info.handle ?? info.displayName ?? 'your LoftLife account'}**.`,
          granted.length ? `Roles added: ${granted.join(', ')}.` : 'Your roles were already up to date.',
          removed.length ? `Roles removed: ${removed.join(', ')}.` : '',
          ...notes,
        ]
          .filter(Boolean)
          .join('\n'),
      });
    },

    async 'link-account'(interaction, member) {
      if (!platform.enabled) {
        return respond(
          interaction,
          'Account linking is not configured on this gateway yet. Staff have been notified — open a ticket with `/support` in the meantime.'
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
              'That LoftLife account is suspended, so it cannot be linked right now. Open a ticket with `/support`.',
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
              ? 'That Discord or LoftLife account is already linked. Use `/unlink-account` first or open a ticket.'
              : error?.message || 'Linking failed. Try again shortly.';
        logger.warn('Link failed', { status: error?.status, code: error?.code });
        await interaction.editReply({ content: message });
      }
    },

    async 'unlink-account'(interaction, member) {
      if (!platform.enabled) {
        return respond(interaction, 'Account linking is not configured on this gateway.');
      }
      await interaction.deferReply({ flags: EPHEMERAL });
      try {
        const result = await platform.unlink({ discordUserId: member.id });
        if (!result?.unlinked) {
          return interaction.editReply({ content: 'This Discord account is not linked.' });
        }
        const { removed } = await removeLinkedRoles(member);
        await interaction.editReply({
          content: `Unlinked.${removed.length ? ` Removed: ${removed.join(', ')}.` : ''} You keep the ${baselineRoleName()} role and can reconnect later with a new code.`,
        });
        await postLog({ title: 'Account unlinked', description: `${member.user.tag} unlinked their account.` });
      } catch (error) {
        logger.warn('Unlink failed', { status: error?.status, code: error?.code });
        await interaction.editReply({ content: error?.message || 'Could not unlink right now.' });
      }
    },

    async support(interaction, member) {
      const category = interaction.options.getString('category', true);
      if (!config.tickets.enabled) {
        return respond(interaction, 'Tickets are disabled right now. Staff are aware.');
      }
      return openTicket(interaction, member, {
        kind: 'support',
        category,
        subject: interaction.options.getString('subject', true),
        details: interaction.options.getString('details', true),
      });
    },

    async report(interaction, member) {
      const category = interaction.options.getString('category', true);
      const target = interaction.options.getUser('member');
      const details = interaction.options.getString('details', true);
      const subject = target ? `Player report: ${target.tag} (${target.id})` : 'Player report';
      return openTicket(interaction, member, {
        kind: 'report',
        category,
        subject: sanitizeTicketText(`${subject} · ${category}`, 120),
        details,
      });
    },

    async 'player-info'(interaction, member) {
      const user = interaction.options.getUser('member');
      const self = !user || user.id === member.id;
      if (!self && !canViewLinkDetails(member)) {
        return respond(interaction, 'Only staff can look up another member.');
      }
      const target = await state.guild.members.fetch(user?.id ?? member.id).catch(() => null);
      if (!target) return respond(interaction, 'That member is not in this server.');
      const tier = memberTier(target);
      const fields = [
        { name: 'Member', value: `${target.user.tag}\n\`${target.id}\``, inline: true },
        { name: 'Community role', value: tier?.name ?? 'None', inline: true },
        { name: 'Joined', value: `<t:${Math.floor(target.joinedTimestamp / 1000)}:R>`, inline: true },
      ];
      if (platform.enabled && (self || isStaff(member))) {
        const info = await platform.lookup({ discordUserId: target.id }).catch(() => null);
        fields.push({
          name: 'LoftLife account',
          value: info?.linked
            ? `Linked to **${info.handle ?? info.displayName ?? 'account'}**${
                info.linkedAt ? ` · <t:${Math.floor(Number(info.linkedAt) / 1000)}:R>` : ''
              }`
            : 'Not linked',
        });
        if (info?.linked && isStaff(member)) {
          fields.push({
            name: 'Platform staff role',
            value: info.staffRole || 'None',
            inline: true,
          });
        }
      } else {
        fields.push({
          name: 'LoftLife account',
          value: 'Private — only visible to you and staff.',
        });
      }
      return embedReply(interaction, actionEmbed({ title: 'Player information', description: '', fields }));
    },

    async 'game-status'(interaction) {
      const started = Date.now();
      const ready = Boolean(client.isReady());
      const fields = [
        { name: 'Gateway', value: ready ? 'Connected' : 'Starting', inline: true },
        { name: 'Discord latency', value: `${client.ws.ping}ms`, inline: true },
        { name: 'LoftLife platform', value: platform.enabled ? 'Linked' : 'Not configured', inline: true },
        { name: 'Temporary voice rooms', value: String(state.rooms.size), inline: true },
        { name: 'Open tickets', value: String([...state.tickets.values()].filter((r) => r.status !== 'closed').length), inline: true },
        {
          name: 'Approved announcements',
          value: lastAnnouncementRun
            ? `<t:${Math.floor(lastAnnouncementRun / 1000)}:R>`
            : 'Waiting for the first poll',
          inline: true,
        },
      ];
      return embedReply(
        interaction,
        actionEmbed({
          title: `${state.guild?.name ?? 'LoftLife'} · status`,
          description: `Checked in ${Date.now() - started}ms. No credentials or account data are shown here.`,
          color: BRAND.info,
          fields,
        })
      );
    },

    async updates(interaction) {
      if (!platform.enabled) {
        return respond(interaction, 'Release updates need the LoftLife platform connection.');
      }
      await interaction.deferReply({ flags: EPHEMERAL });
      const result = await platform
        .listAnnouncements({ status: 'published', limit: 5 })
        .catch(() => null);
      const items = result?.items ?? result?.announcements ?? [];
      if (!items.length) {
        return interaction.editReply({
          content: `No approved releases have been published yet. Watch <#${state.channelIds?.updates ?? CHANNEL_NAMES.updates}> and **#${CHANNEL_NAMES.releaseNotes}**.`,
        });
      }
      const fields = items.slice(0, 5).map((item) => ({
        name: `${item.title}${item.version ? ` · ${item.version}` : ''}`.slice(0, 256),
        value: String(item.body ?? '').slice(0, 400) || '—',
      }));
      return interaction.editReply({
        embeds: [
          actionEmbed({
            title: 'Recent approved updates',
            description: 'Only work that is completed, verified and approved appears here.',
            color: BRAND.accent,
            fields,
          }),
        ],
      });
    },

    async ticket(interaction, member) {
      const sub = interaction.options.getSubcommand(true);
      const record = await ticketContext(interaction);
      if (!record) {
        return respond(interaction, 'Use this inside a support ticket thread.');
      }
      if (record.kind === 'report' && sub !== 'close' && !memberHasAnyRole(member, ROLE_GROUP.moderation)) {
        return respond(interaction, 'Only the moderation team can manage reports.');
      }
      if (sub === 'assign') return assignTicket(interaction, record);
      if (sub === 'note') return noteTicket(interaction, record, interaction.options.getString('body', true));
      if (sub === 'close') return closeTicket(interaction, record);
      if (sub === 'reopen') return reopenTicket(interaction, record);
      if (sub === 'status') {
        return embedReply(
          interaction,
          actionEmbed({
            title: `Ticket ${record.id}`,
            description: describeTicket(record),
            color: BRAND.info,
            fields: [
              { name: 'Category', value: categoryLabel(record.category), inline: true },
              { name: 'Opened by', value: record.discordUserId ? `<@${record.discordUserId}>` : 'Unknown', inline: true },
              { name: 'Notes', value: 'Staff notes are stored with the record and mirrored to the audit log.' },
            ],
          })
        );
      }
      return respond(interaction, 'Unknown ticket action.');
    },

    async sync(interaction) {
      if (!platform.enabled) return respond(interaction, 'Account linking is not configured on this gateway.');
      const target = await state.guild.members
        .fetch(interaction.options.getUser('member', true).id)
        .catch(() => null);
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
        const target = await state.guild.members
          .fetch(interaction.options.getUser('member', true).id)
          .catch(() => null);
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
        const target = await state.guild.members
          .fetch(interaction.options.getUser('member', true).id)
          .catch(() => null);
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
    if (!definition) return respond(interaction, 'That command is not available.');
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
    return handler(interaction, member);
  }

  async function onTicketButton(interaction) {
    const action = interaction.customId;
    const member = await state.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
    const record = await ticketContext(interaction);
    if (!record) {
      return interaction.reply({ content: 'That ticket record no longer exists.', flags: EPHEMERAL }).catch(() => {});
    }
    const allowed =
      record.kind === 'report'
        ? memberHasAnyRole(member, ROLE_GROUP.moderation)
        : memberHasAnyRole(member, ROLE_GROUP.staff);
    if (!allowed) {
      return interaction
        .reply({ content: 'Only staff can use the ticket controls.', flags: EPHEMERAL })
        .catch(() => {});
    }

    if (action === TICKET_BUTTONS.note) {
      const modal = new ModalBuilder()
        .setCustomId(`${TICKET_MODAL_PREFIX}${record.id}`)
        .setTitle('Staff note')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('body')
              .setLabel('Note (staff only)')
              .setStyle(TextInputStyle.Paragraph)
              .setMinLength(2)
              .setMaxLength(900)
              .setRequired(true)
          )
        );
      return interaction.showModal(modal);
    }
    if (action === TICKET_BUTTONS.assign) return assignTicket(interaction, record);
    if (action === TICKET_BUTTONS.close || action === TICKET_BUTTONS.reportClose) {
      return closeTicket(interaction, record);
    }
    if (action === TICKET_BUTTONS.reopen) return reopenTicket(interaction, record);
    return null;
  }

  async function onTicketNoteModal(interaction) {
    const member = await state.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
    if (!memberHasAnyRole(member, ROLE_GROUP.staff)) {
      return interaction.reply({ content: 'Only staff can add ticket notes.', flags: EPHEMERAL }).catch(() => {});
    }
    const record = await ticketContext(interaction);
    if (!record) {
      return interaction.reply({ content: 'That ticket record no longer exists.', flags: EPHEMERAL }).catch(() => {});
    }
    await interaction.deferReply({ flags: EPHEMERAL });
    return noteTicket(interaction, record, interaction.fields.getTextInputValue('body'));
  }

  async function onInteraction(interaction) {
    try {
      if (interaction.isChatInputCommand()) return await onCommand(interaction);
      if (interaction.isButton() && interaction.customId.startsWith('loftlife:ticket:')) {
        return await onTicketButton(interaction);
      }
      if (interaction.isButton()) return await onRoomButton(interaction);
      if (interaction.isModalSubmit() && interaction.customId.startsWith(TICKET_MODAL_PREFIX)) {
        return await onTicketNoteModal(interaction);
      }
      if (interaction.isModalSubmit() && interaction.customId === ROOM_RENAME_MODAL_ID) {
        return await onRoomRenameModal(interaction);
      }
      return null;
    } catch (error) {
      logger.exception('Interaction failed', error, {
        command: interaction.commandName,
        customId: interaction.customId,
      });
      const content = 'Something went wrong on my side. Staff have the details — please try again.';
      if (interaction.deferred) await interaction.editReply({ content }).catch(() => {});
      else if (!interaction.replied) {
        await interaction.reply({ content, flags: EPHEMERAL }).catch(() => {});
      }
      return null;
    }
  }

  /* --------------------------- room interactions -------------------------- */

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
    return null;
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
    if (state.supportChannelId === channel.id) state.supportChannelId = null;
    if (state.reportsChannelId === channel.id) state.reportsChannelId = null;
  }

  async function onGuildMemberAdd(member) {
    if (member.guild.id !== config.guildId) return;
    try {
      // Everyone gets the baseline community role; game-derived roles arrive
      // through account linking, never from joining.
      const baseline = await addRoleIfMissing(
        member,
        baselineRoleName(),
        'LoftLife automatic member onboarding'
      );
      if (baseline.missing) logger.warn('Member role is missing; run /update', { member: member.id });
      if (platform.enabled) {
        const info = await platform.lookup({ discordUserId: member.id }).catch(() => null);
        if (info?.linked && !(Number(info.suspendedUntil ?? 0) > Date.now())) {
          await applyLinkedRoles(member, info);
        }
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

  /** Rebuild open ticket records after a restart (best effort). */
  async function recoverTickets() {
    if (!platform.enabled) return { recovered: 0 };
    const result = await platform.listTickets({ limit: 100 }).catch((error) => {
      logger.warn('Ticket recovery failed', { error: error.message });
      return null;
    });
    let recovered = 0;
    for (const item of result?.tickets ?? []) {
      if (!item?.id || state.tickets.has(String(item.id))) continue;
      if (String(item.status ?? '') === 'closed') continue;
      state.tickets.set(String(item.id), {
        id: String(item.id),
        kind: String(item.category ?? '').startsWith('report') ? 'report' : 'support',
        category: String(item.category ?? 'other'),
        subject: String(item.subject ?? ''),
        details: '',
        discordUserId: String(item.discordUserId ?? ''),
        status: String(item.status ?? 'open'),
        assigneeId: item.assigneeDiscordId ?? null,
        threadId: String(item.threadId ?? ''),
        channelId: String(item.channelId ?? ''),
        openedAt: Number(item.openedAt ?? Date.now()),
        updatedAt: Number(item.updatedAt ?? Date.now()),
        closedAt: item.closedAt ? Number(item.closedAt) : null,
        transcript: String(item.transcript ?? ''),
      });
      recovered += 1;
    }
    if (recovered) await postLog({ title: 'Tickets recovered', description: `${recovered} open ticket record(s) restored.` });
    return { recovered };
  }

  return {
    onInteraction,
    onVoiceState,
    onChannelDelete,
    onGuildMemberAdd,
    onMessage,
    sweepRooms,
    recoverRooms,
    recoverTickets,
    createRoom,
    deleteRoom,
    logChannel,
    postLog,
    publishApproved,
    startAnnouncements,
    stopAnnouncements,
    openTicket,
    ticketByThread,
  };
}
