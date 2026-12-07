/**
 * Server layout: categories, channels and the access rules that keep private
 * areas private.
 *
 * Access is declarative. Every managed channel states what `@everyone` gets
 * (`none`, `read`, `write`) and, for private areas or restricted channels, an
 * explicit role → level map. `channelOverwrites` turns that into Discord
 * overwrites every run, so a drifted or manually widened overwrite is corrected
 * rather than trusted. `verifyChannelAccess` reads Discord back and reports any
 * mismatch.
 *
 * Pure data + helpers: `/setup` performs the Discord calls, so the layout and
 * access rules are verified without a live guild.
 */

export const CATEGORY_ORDER = Object.freeze([
  'START HERE',
  'COMMUNITY',
  'EVENTS',
  'VOICE LOUNGES',
  'SUPPORT',
  'MODERATION',
  'ADMINISTRATION',
  'LEADERSHIP',
]);

/** Private categories deny @everyone at category and channel level. */
export const PRIVATE_CATEGORY_NAMES = Object.freeze([
  'MODERATION',
  'ADMINISTRATION',
  'LEADERSHIP',
]);

/** Categories that only existed in the old layout; deleted once empty. */
export const LEGACY_CATEGORY_NAMES = Object.freeze(['LOFTLIFE STAFF', 'HELP & SUPPORT']);

export const ROLE_GROUP = Object.freeze({
  founder: ['Founder'],
  leadership: ['Founder', 'Directors', 'Management'],
  administration: ['Founder', 'Directors', 'Management', 'Administrators'],
  moderation: ['Founder', 'Directors', 'Management', 'Administrators', 'Head Moderator', 'Moderator'],
  staff: ['Founder', 'Directors', 'Management', 'Administrators', 'Head Moderator', 'Moderator', 'Support Team'],
  events: ['Event Team'],
});

/**
 * Channels `/setup` owns.
 *
 * - `type`      text (default) or voice
 * - `legacy`    earlier channel names that are reused and renamed in place
 * - `access`    { everyone, roles } where level is none|read|write|manage
 * - `readOnly`  shorthand for `everyone: 'read'`
 */
export const CHANNEL_SPECS = Object.freeze([
  // START HERE -----------------------------------------------------------------
  {
    category: 'START HERE',
    name: 'rules',
    topic: 'LoftLife community rules',
    access: { everyone: 'read', roles: { ...group('staff', 'manage') } },
  },
  {
    category: 'START HERE',
    name: 'choose-your-roles',
    topic: 'Optional notification roles — opt in and out any time',
    access: { everyone: 'read', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'START HERE',
    name: 'account-linking',
    topic: 'How to link your LoftLife account',
    access: { everyone: 'read', roles: { ...group('staff', 'manage') } },
  },

  // COMMUNITY ------------------------------------------------------------------
  {
    category: 'COMMUNITY',
    name: 'welcome',
    topic: 'Welcome to LoftLife — start here',
    access: { everyone: 'read', roles: { ...group('staff', 'manage') } },
  },
  {
    category: 'COMMUNITY',
    name: 'introductions',
    topic: 'Introduce yourself',
    access: { everyone: 'write', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'COMMUNITY',
    name: 'general-chat',
    topic: 'Community conversation',
    access: { everyone: 'write', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'COMMUNITY',
    name: 'loftlife-updates',
    legacy: ['announcements'],
    topic: 'Official LoftLife development updates and releases',
    access: { everyone: 'read', roles: { ...group('leadership', 'manage') } },
  },
  {
    category: 'COMMUNITY',
    name: 'game-discussion',
    topic: 'Gameplay discussion, tips and player resources',
    access: { everyone: 'write', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'COMMUNITY',
    name: 'city-creators',
    topic: 'City creation resources — City Creator role only',
    access: {
      everyone: 'none',
      roles: { 'City Creator': 'write', ...group('administration', 'manage') },
    },
  },
  {
    category: 'COMMUNITY',
    name: 'community-events',
    legacy: ['events'],
    topic: 'Community events and activities',
    access: {
      everyone: 'read',
      roles: { 'Event Team': 'write', ...group('moderation', 'manage') },
    },
  },

  // EVENTS ---------------------------------------------------------------------
  {
    category: 'EVENTS',
    name: 'event-announcements',
    topic: 'Scheduled LoftLife events',
    access: {
      everyone: 'read',
      roles: { 'Event Team': 'write', ...group('leadership', 'manage') },
    },
  },
  {
    category: 'EVENTS',
    name: 'event-planning',
    topic: 'Event planning — Event Team and leadership',
    access: {
      everyone: 'none',
      roles: { 'Event Team': 'write', ...group('leadership', 'manage') },
    },
  },
  {
    category: 'EVENTS',
    name: 'event-coordination',
    topic: 'Event coordination on the day',
    access: {
      everyone: 'none',
      roles: { 'Event Team': 'write', ...group('administration', 'manage') },
    },
  },

  // VOICE LOUNGES --------------------------------------------------------------
  {
    category: 'VOICE LOUNGES',
    name: 'voice-rooms',
    topic: 'How temporary voice rooms work',
    access: { everyone: 'read', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'VOICE LOUNGES',
    name: 'create-lobby',
    type: 'voice',
    topic: 'Join to create a private temporary room',
  },

  // SUPPORT --------------------------------------------------------------------
  {
    category: 'SUPPORT',
    name: 'member-support',
    legacy: ['support'],
    topic: 'Ask for help; the Support Team will respond',
    slowmode: 15,
    access: {
      everyone: 'write',
      roles: { 'Support Team': 'manage', ...group('moderation', 'manage') },
    },
  },
  {
    category: 'SUPPORT',
    name: 'technical-support',
    topic: 'Game bugs, crashes and technical problems',
    slowmode: 30,
    access: {
      everyone: 'write',
      roles: { 'Support Team': 'manage', ...group('administration', 'manage') },
    },
  },
  {
    category: 'SUPPORT',
    name: 'account-assistance',
    topic: 'Account, login and linking help — never post your password',
    slowmode: 30,
    access: {
      everyone: 'write',
      roles: { 'Support Team': 'manage', ...group('administration', 'manage') },
    },
  },
  {
    category: 'SUPPORT',
    name: 'support-headquarters',
    topic: 'Support Team coordination',
    access: {
      everyone: 'none',
      roles: { 'Support Team': 'write', ...group('administration', 'manage') },
    },
  },

  // MODERATION -----------------------------------------------------------------
  {
    category: 'MODERATION',
    name: 'moderator-headquarters',
    topic: 'Moderator coordination',
    access: {
      everyone: 'none',
      roles: { Moderator: 'write', ...group('administration', 'manage') },
    },
  },
  {
    category: 'MODERATION',
    name: 'member-reports',
    topic: 'Member report intake and escalation',
    access: {
      everyone: 'none',
      roles: {
        Moderator: 'read',
        'Head Moderator': 'write',
        ...group('administration', 'manage'),
      },
    },
  },
  {
    category: 'MODERATION',
    name: 'moderation-logs',
    legacy: ['mod-log'],
    topic: 'Moderation action log',
    access: {
      everyone: 'none',
      roles: {
        Moderator: 'read',
        'Head Moderator': 'write',
        ...group('administration', 'manage'),
      },
    },
  },

  // ADMINISTRATION -------------------------------------------------------------
  {
    category: 'ADMINISTRATION',
    name: 'administrator-headquarters',
    topic: 'Administrator coordination',
    access: {
      everyone: 'none',
      roles: { Administrators: 'write', ...group('leadership', 'manage') },
    },
  },
  {
    category: 'ADMINISTRATION',
    name: 'staff-announcements',
    legacy: ['staff-chat'],
    topic: 'Internal staff announcements',
    access: {
      everyone: 'none',
      roles: { ...group('staff', 'read'), ...group('leadership', 'write') },
    },
  },
  {
    category: 'ADMINISTRATION',
    name: 'internal-operations',
    legacy: ['integration-logs'],
    topic: 'Bot and platform integration events and audits',
    access: {
      everyone: 'none',
      roles: { Administrators: 'write', ...group('leadership', 'manage') },
    },
  },

  // LEADERSHIP -----------------------------------------------------------------
  {
    category: 'LEADERSHIP',
    name: 'founder-headquarters',
    topic: 'Founder headquarters',
    access: { everyone: 'none', roles: { Founder: 'manage' } },
  },
  {
    category: 'LEADERSHIP',
    name: 'directors-room',
    topic: 'Directors room',
    access: { everyone: 'none', roles: { Directors: 'manage', Founder: 'manage' } },
  },
  {
    category: 'LEADERSHIP',
    name: 'management-office',
    topic: 'Management office',
    access: {
      everyone: 'none',
      roles: { Management: 'manage', Directors: 'read', Founder: 'manage' },
    },
  },
]);

function group(name, level) {
  return Object.fromEntries(ROLE_GROUP[name].map((role) => [role, level]));
}

/** Channel names the gateway looks up by role (logs, announcements). */
export const CHANNEL_NAMES = Object.freeze({
  updates: 'loftlife-updates',
  support: 'member-support',
  technicalSupport: 'technical-support',
  accountAssistance: 'account-assistance',
  moderationLogs: 'moderation-logs',
  integrationLogs: 'internal-operations',
  staffAnnouncements: 'staff-announcements',
  chooseYourRoles: 'choose-your-roles',
  welcome: 'welcome',
  rules: 'rules',
  voiceRooms: 'voice-rooms',
  createLobby: 'create-lobby',
  communityEvents: 'community-events',
  eventAnnouncements: 'event-announcements',
  cityCreators: 'city-creators',
  gameDiscussion: 'game-discussion',
  introductions: 'introductions',
  generalChat: 'general-chat',
});

export function isPrivateCategory(categoryName) {
  return PRIVATE_CATEGORY_NAMES.includes(categoryName);
}

export function specByName(name) {
  return CHANNEL_SPECS.find((spec) => spec.name === name) ?? null;
}

export function isPrivateChannel(spec) {
  if (!spec) return false;
  return isPrivateCategory(spec.category) || spec.access?.everyone === 'none';
}

/**
 * Explicit permission flags (names, resolved by the caller as bigints).
 * @param {Record<string, bigint|number>} flags PermissionFlagsBits
 */
export function overwritePlan(flags) {
  const bits = (...names) => names.reduce((acc, name) => acc | BigInt(flags[name] ?? 0n), 0n);
  const view = bits('ViewChannel', 'ReadMessageHistory');
  const speakWrite = bits('SendMessages', 'AttachFiles', 'EmbedLinks', 'AddReactions');
  return {
    none: { allow: 0n, deny: view },
    read: {
      allow: view,
      deny: bits('SendMessages', 'CreatePublicThreads', 'CreatePrivateThreads', 'AddReactions', 'AttachFiles'),
    },
    write: { allow: view | speakWrite, deny: 0n },
    manage: {
      allow: view | speakWrite | bits('ManageMessages', 'ManageThreads'),
      deny: 0n,
    },
    voice: {
      allow: bits('ViewChannel', 'Connect', 'Speak'),
      deny: bits('SendMessages', 'MentionEveryone'),
    },
    mentionBlock: bits('MentionEveryone'),
  };
}

/**
 * Discord overwrites for one channel.
 * @param {object} spec
 * @param {Record<string, string>} roleIds role name -> role id
 * @param {Record<string, bigint|number>} flags PermissionFlagsBits
 * @param {string} guildEveryoneId
 */
export function channelOverwrites(spec, roleIds, flags, guildEveryoneId) {
  const plan = overwritePlan(flags);
  const rows = [];

  if (spec.type === 'voice') {
    rows.push({ id: guildEveryoneId, type: 0, allow: plan.voice.allow, deny: plan.voice.deny });
    return rows;
  }

  const everyoneLevel = spec.access?.everyone ?? (isPrivateCategory(spec.category) ? 'none' : 'write');
  const everyone = plan[everyoneLevel] ?? plan.write;
  rows.push({
    id: guildEveryoneId,
    type: 0,
    allow: everyone.allow,
    deny: everyone.deny | plan.mentionBlock,
  });

  const roles = { ...(spec.access?.roles ?? {}) };
  // Founder can read every private staff surface, whatever else is configured.
  if (isPrivateChannel(spec) && !roles.Founder) roles.Founder = 'manage';

  for (const [roleName, level] of Object.entries(roles)) {
    const id = roleIds[roleName];
    if (!id) continue;
    const access = plan[level] ?? plan.read;
    rows.push({ id, type: 0, allow: access.allow, deny: access.deny });
  }
  return rows;
}

/** Category overwrites: private categories are invisible to @everyone. */
export function categoryOverwrites(categoryName, _roleIds, flags, guildEveryoneId) {
  if (!isPrivateCategory(categoryName)) return [];
  const plan = overwritePlan(flags);
  return [
    {
      id: guildEveryoneId,
      type: 0,
      allow: 0n,
      deny: plan.none.deny,
    },
  ];
}

/**
 * What Discord should report back after the overwrites were applied.
 * @returns {Array<{id:string, view:boolean, send:boolean}>}
 */
export function expectedAccess(spec, roleIds, guildEveryoneId) {
  const expected = [];
  const remember = (id, level) => {
    const existing = expected.find((row) => row.id === id);
    const view = level !== 'none';
    const send = level === 'write' || level === 'manage';
    if (existing) {
      existing.view ||= view;
      existing.send ||= send;
    } else {
      expected.push({ id, view, send });
    }
  };

  if (spec.type === 'voice') {
    expected.push({ id: guildEveryoneId, view: true, send: false });
    return expected;
  }

  remember(guildEveryoneId, spec.access?.everyone ?? (isPrivateCategory(spec.category) ? 'none' : 'write'));
  const roles = { ...(spec.access?.roles ?? {}) };
  if (isPrivateChannel(spec) && !roles.Founder) roles.Founder = 'manage';
  for (const [roleName, level] of Object.entries(roles)) {
    const id = roleIds[roleName];
    if (id) remember(id, level);
  }
  return expected;
}

/** Duplicate detection used by `/setup` (same name + type + parent). */
export function findDuplicateChannels(channels) {
  const groups = new Map();
  for (const channel of channels ?? []) {
    if (!channel?.name || !channel.parentId) continue;
    const key = `${channel.parentId}:${channel.type}:${channel.name.toLowerCase()}`;
    const group = groups.get(key) ?? [];
    group.push(channel);
    groups.set(key, group);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

/** Channel names that should be private; used by the security audit. */
export function privateChannelNames() {
  return CHANNEL_SPECS.filter((spec) => isPrivateChannel(spec)).map((spec) => spec.name);
}
