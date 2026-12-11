/**
 * Join-to-Create temporary rooms.
 *
 * The gateway keeps an in-memory index, but Discord itself is the durable
 * record: the owner is the member permission overwrite that grants
 * Manage Channel, and the paired text chat carries a topic marker with the
 * voice channel and owner IDs. A restart therefore rebuilds the index by
 * scanning the category instead of losing track of live rooms.
 */

// Kept as the LoftLife marker until the live guild is renamed: existing temp
// rooms carry this topic and the bot finds them by it.
export const ROOM_TOPIC_PREFIX = 'LoftLife Temp Room';
export const ROOM_PANEL_ID = 'loftlife:room';
const MAX_NAME = 90;

export const ROOM_ACTION_IDS = Object.freeze({
  rename: `${ROOM_PANEL_ID}:rename`,
  lock: `${ROOM_PANEL_ID}:lock`,
  unlock: `${ROOM_PANEL_ID}:unlock`,
  delete: `${ROOM_PANEL_ID}:delete`,
  panel: ROOM_PANEL_ID,
});

export const ROOM_RENAME_MODAL_ID = 'loftlife:room-rename-modal';

/** Turn a display name into a channel-safe base name. */
export function roomBaseName(displayName) {
  const base = String(displayName ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'room';
}

/** Sanitize an owner-supplied rename. Returns null when nothing usable is left. */
export function sanitizeRoomRename(value) {
  const name = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  if (name.length < 2) return null;
  return name;
}

export function roomName(base) {
  return `${String(base).slice(0, MAX_NAME - 5)}-room`.slice(0, MAX_NAME);
}

export function chatName(base) {
  return `${String(base).slice(0, MAX_NAME - 5)}-chat`.slice(0, MAX_NAME);
}

export function roomChatTopic({ voiceId, ownerId }) {
  return `${ROOM_TOPIC_PREFIX} | owner:${ownerId} | voice:${voiceId}`;
}

export function parseRoomChatTopic(topic) {
  const text = String(topic ?? '');
  if (!text.startsWith(ROOM_TOPIC_PREFIX)) return null;
  const owner = text.match(/owner:(\d{1,25})/);
  const voice = text.match(/voice:(\d{1,25})/);
  if (!owner || !voice) return null;
  return { ownerId: owner[1], voiceId: voice[1] };
}

/**
 * Normalize a discord.js permission overwrite into the fields this module
 * needs. Accepts a BitField (has()), a numeric allow bitset, or a Set.
 */
export function overwriteAllowsManage(overwrite) {
  const allow = overwrite?.allow;
  if (!allow) return false;
  if (typeof allow.has === 'function') {
    // discord.js BitField: 268435456n is ManageChannels, 4n ManageRoles.
    return allow.has(16n) || allow.has(268435456n);
  }
  if (typeof allow === 'bigint' || typeof allow === 'number') {
    const bits = BigInt(allow);
    return (bits & 268435456n) === 268435456n;
  }
  if (allow instanceof Set) return allow.has('ManageChannels');
  return false;
}

/** The member a temp room belongs to, inferred from its overwrites. */
export function ownerIdFromChannel(channel) {
  const overwrites = channel?.permissionOverwrites?.cache;
  if (!overwrites) return null;
  const list = typeof overwrites.values === 'function' ? [...overwrites.values()] : [...overwrites];
  for (const overwrite of list) {
    const isMember = overwrite?.type === 1 || overwrite?.type === 'member';
    if (isMember && overwriteAllowsManage(overwrite)) return overwrite.id;
  }
  return null;
}

/** Channel metadata in a shape the recovery planner can use without discord.js. */
export function describeChannel(channel) {
  return {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    parentId: channel.parentId ?? null,
    memberCount: channel.members?.size ?? channel.members?.cache?.size ?? 0,
    topic: channel.topic ?? null,
    ownerId: ownerIdFromChannel(channel),
  };
}

/**
 * Plan restart recovery for the temporary-room category.
 *
 * @param {Array<object>} channels described channels (`describeChannel`)
 * @param {{lobbyId: string|null, categoryId: string|null}} options
 */
export function planRoomRecovery(channels, { lobbyId = null, categoryId = null } = {}) {
  const all = Array.isArray(channels) ? channels : [];
  const inCategory = all.filter((channel) => !categoryId || channel.parentId === categoryId);
  const voices = inCategory.filter(
    (channel) => isVoiceType(channel.type) && channel.id !== lobbyId
  );
  const texts = inCategory.filter((channel) => !isVoiceType(channel.type));

  const voiceIds = new Set(voices.map((channel) => channel.id));
  const chatsByVoice = new Map();
  const orphanChats = [];
  for (const chat of texts) {
    const parsed = parseRoomChatTopic(chat.topic);
    if (!parsed) continue;
    if (!voiceIds.has(parsed.voiceId)) orphanChats.push(chat.id);
    else chatsByVoice.set(parsed.voiceId, chat.id);
  }

  const rooms = [];
  const deleteVoices = [];
  const deleteChats = [...orphanChats];
  const needsAttention = [];

  for (const voice of voices) {
    const chatId = chatsByVoice.get(voice.id) ?? null;
    if (!voice.ownerId) {
      // A channel with no owner overwrite and no paired chat was not created
      // by Join-to-Create. Leave it alone even when it is empty.
      if (!chatId) continue;
      if (voice.memberCount === 0) {
        deleteVoices.push(voice.id);
        deleteChats.push(chatId);
      } else {
        needsAttention.push({ voiceId: voice.id, reason: 'no owner overwrite' });
      }
      continue;
    }
    if (voice.memberCount === 0) {
      deleteVoices.push(voice.id);
      if (chatId) deleteChats.push(chatId);
      continue;
    }
    rooms.push({ voiceId: voice.id, ownerId: voice.ownerId, chatId });
  }

  return {
    rooms,
    deleteVoices: [...new Set(deleteVoices)],
    deleteChats: [...new Set(deleteChats)],
    needsAttention,
  };
}

function isVoiceType(type) {
  return type === 2 || type === 'GuildVoice' || type === 'voice';
}

/** In-memory index of live temporary rooms. */
export class RoomRegistry {
  constructor(entries = []) {
    this.rooms = new Map();
    for (const entry of entries) this.register(entry);
  }

  register({ voiceId, ownerId, chatId = null }) {
    if (!voiceId || !ownerId) return;
    this.rooms.set(voiceId, { voiceId, ownerId, chatId, registeredAt: Date.now() });
  }

  get(voiceId) {
    return this.rooms.get(voiceId) ?? null;
  }

  byOwner(ownerId) {
    for (const room of this.rooms.values()) {
      if (room.ownerId === ownerId) return room;
    }
    return null;
  }

  setChat(voiceId, chatId) {
    const room = this.rooms.get(voiceId);
    if (room) room.chatId = chatId;
  }

  remove(voiceId) {
    const room = this.rooms.get(voiceId) ?? null;
    this.rooms.delete(voiceId);
    return room;
  }

  entries() {
    return [...this.rooms.values()];
  }

  get size() {
    return this.rooms.size;
  }
}

/** Owner, or any staff tier, may control a temporary room. */
export function canControlRoom({ room, userId, tier }) {
  if (!room) return { allowed: false, reason: 'This is not a temporary FRIENDR room.' };
  if (room.ownerId === String(userId)) return { allowed: true };
  if (tier && tier.staff) return { allowed: true };
  return { allowed: false, reason: 'Only the room owner or FRIENDR staff can manage this room.' };
}

/** Buttons shown in the paired room chat. */
export function roomPanelComponents() {
  return [
    {
      type: 1,
      components: [
        { type: 2, style: 1, label: 'Rename', custom_id: ROOM_ACTION_IDS.rename },
        { type: 2, style: 2, label: 'Lock', custom_id: ROOM_ACTION_IDS.lock },
        { type: 2, style: 2, label: 'Unlock', custom_id: ROOM_ACTION_IDS.unlock },
        { type: 2, style: 4, label: 'Delete room', custom_id: ROOM_ACTION_IDS.delete },
      ],
    },
  ];
}

export function parseRoomAction(customId) {
  if (!String(customId ?? '').startsWith(`${ROOM_PANEL_ID}:`)) return null;
  return customId.slice(ROOM_PANEL_ID.length + 1);
}
