/**
 * Server layout: the seven public/staff categories, their channels, and the
 * access rules that keep private areas private.
 *
 * Structure (top to bottom):
 *
 *   INFORMATION   welcome, announcements, rules, updates, game-information
 *   COMMUNITY     general, introductions, media, suggestions, questions
 *   LOFTLIFE GAME game-news, building-updates, character-updates, events, player-help
 *   CITY CREATORS creator-announcements, creator-discussion, asset-updates, creator-support
 *   SUPPORT       support-tickets, bug-reports, account-help, technical-support
 *   STAFF         staff-announcements, staff-chat, moderation, reports, staff-resources, audit-log
 *   DEVELOPMENT   development-updates, testing, release-notes, known-issues
 *   VOICE LOUNGES preserved Join-to-Create lobby and temporary rooms
 *
 * Access is declarative. Every channel states what `@everyone` gets (`none`,
 * `read`, `write`) and, where a role needs more or less, a role → level map.
 * `channelOverwrites` turns that into Discord overwrites on every run, so a
 * drifted or manually widened overwrite is corrected rather than trusted, and
 * `verifyChannelAccess` reads Discord back and reports a mismatch.
 *
 * Existing channels are reused through `legacy` names: `/setup` renames them in
 * place (or moves them between categories) so channel IDs, message history and
 * pinned content survive. Nothing with history is deleted.
 *
 * Pure data plus helpers: `/setup` performs the Discord calls, so the layout and
 * every access rule are verified without a live guild.
 */
import { ROLE_GROUP } from './roles.mjs';

export const CATEGORY_ORDER = Object.freeze([
  'INFORMATION',
  'COMMUNITY',
  'LOFTLIFE GAME',
  'CITY CREATORS',
  'SUPPORT',
  'STAFF',
  'DEVELOPMENT',
  'VOICE LOUNGES',
]);

/** Private categories deny @everyone at category and channel level. */
export const PRIVATE_CATEGORY_NAMES = Object.freeze([
  'CITY CREATORS',
  'SUPPORT',
  'STAFF',
  'DEVELOPMENT',
]);

/**
 * Earlier category names to reuse or retire. A managed category claims the
 * first match and renames it; channels then move out of the others, and the
 * empties are removed by `/setup`. A legacy category that still holds
 * unmanaged channels is kept and reported.
 */
export const CATEGORY_LEGACY_NAMES = Object.freeze({
  INFORMATION: ['START HERE', 'PUBLIC COMMUNITY', 'INFO'],
  COMMUNITY: ['COMMUNITY'],
  'LOFTLIFE GAME': ['LOFTLIFE', 'GAME'],
  'CITY CREATORS': ['COMMUNITY & OPERATIONS', 'CREATORS'],
  SUPPORT: ['HELP & SUPPORT'],
  STAFF: ['EXECUTIVE HEADQUARTERS', 'ADMINISTRATION', 'MODERATION', 'LOFTLIFE STAFF'],
  DEVELOPMENT: ['DEVELOPMENT HEADQUARTERS'],
  'VOICE LOUNGES': [],
});

/** Categories that only existed in old layouts; deleted once empty. */
export const LEGACY_CATEGORY_NAMES = Object.freeze([
  'START HERE',
  'PUBLIC COMMUNITY',
  'INFO',
  'LOFTLIFE',
  'GAME',
  'COMMUNITY & OPERATIONS',
  'CREATORS',
  'HELP & SUPPORT',
  'EXECUTIVE HEADQUARTERS',
  'ADMINISTRATION',
  'MODERATION',
  'LOFTLIFE STAFF',
  'DEVELOPMENT HEADQUARTERS',
]);

/** Build a role-group → level map for a channel's access rule. */
export function group(name, level) {
  return Object.fromEntries((ROLE_GROUP[name] ?? []).map((role) => [role, level]));
}

/**
 * Channels `/setup` owns.
 *
 * - `type`      text (default) or voice
 * - `legacy`    earlier channel names that are reused and renamed in place
 * - `access`    { everyone, roles } where level is none|read|write|manage
 * - `slowmode`  optional per-channel rate limit in seconds
 */
export const CHANNEL_SPECS = Object.freeze([
  /* ------------------------------- INFORMATION ------------------------------ */
  {
    category: 'INFORMATION',
    name: 'welcome',
    legacy: ['welcome'],
    topic: 'Welcome to LoftLife — start here',
    access: { everyone: 'read', roles: { ...group('leadership', 'write'), ...group('moderation', 'manage') } },
  },
  {
    category: 'INFORMATION',
    name: 'announcements',
    legacy: ['announcements'],
    topic: 'Official LoftLife announcements',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },
  {
    category: 'INFORMATION',
    name: 'rules',
    legacy: ['rules'],
    topic: 'LoftLife community rules',
    access: { everyone: 'read', roles: { ...group('leadership', 'write'), ...group('moderation', 'manage') } },
  },
  {
    category: 'INFORMATION',
    name: 'updates',
    legacy: ['updates', 'loftlife-updates'],
    topic: 'Approved LoftLife development updates',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },
  {
    category: 'INFORMATION',
    name: 'game-information',
    legacy: ['game-information', 'game-info', 'faq'],
    topic: 'How LoftLife works: accounts, cities, controls and support',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },

  /* -------------------------------- COMMUNITY ------------------------------- */
  {
    category: 'COMMUNITY',
    name: 'general',
    legacy: ['general', 'general-chat'],
    topic: 'General community chat',
    access: { everyone: 'write', roles: group('moderation', 'manage') },
  },
  {
    category: 'COMMUNITY',
    name: 'introductions',
    legacy: ['introductions'],
    topic: 'Introduce yourself to the community',
    access: { everyone: 'write', roles: group('moderation', 'manage') },
  },
  {
    category: 'COMMUNITY',
    name: 'media',
    legacy: ['media', 'media-share'],
    topic: 'Screenshots, clips and LoftLife creations',
    access: { everyone: 'write', roles: group('moderation', 'manage') },
    slowmode: 5,
  },
  {
    category: 'COMMUNITY',
    name: 'suggestions',
    legacy: ['suggestions', 'feature-requests'],
    topic: 'Community suggestions for LoftLife',
    access: { everyone: 'write', roles: { ...group('moderation', 'manage'), ...group('leadership', 'read') } },
  },
  {
    category: 'COMMUNITY',
    name: 'questions',
    legacy: ['questions', 'member-questions', 'game-discussion'],
    topic: 'Ask the community — private account help belongs in a support ticket',
    access: { everyone: 'write', roles: { ...group('support', 'manage'), ...group('moderation', 'manage') } },
  },

  /* ------------------------------ LOFTLIFE GAME ----------------------------- */
  {
    category: 'LOFTLIFE GAME',
    name: 'game-news',
    legacy: ['game-news'],
    topic: 'Completed and released game features',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },
  {
    category: 'LOFTLIFE GAME',
    name: 'building-updates',
    legacy: ['building-updates'],
    topic: 'Completed building and world areas',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },
  {
    category: 'LOFTLIFE GAME',
    name: 'character-updates',
    legacy: ['character-updates'],
    topic: 'Completed character, creator and HUD updates',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },
  {
    category: 'LOFTLIFE GAME',
    name: 'events',
    legacy: ['events', 'community-events'],
    topic: 'Official LoftLife events',
    access: {
      everyone: 'read',
      roles: { ...group('leadership', 'write'), ...group('moderation', 'manage') },
    },
  },
  {
    category: 'LOFTLIFE GAME',
    name: 'player-help',
    legacy: ['player-help', 'member-support'],
    topic: 'Player-to-player help with the game',
    access: { everyone: 'write', roles: { ...group('support', 'manage'), ...group('moderation', 'manage') } },
  },

  /* ------------------------------ CITY CREATORS ----------------------------- */
  {
    category: 'CITY CREATORS',
    name: 'creator-announcements',
    legacy: ['creator-announcements', 'city-creators'],
    topic: 'Programme news for approved city creators',
    access: { everyone: 'none', roles: { ...group('cityCreator', 'read'), ...group('leadership', 'write') } },
  },
  {
    category: 'CITY CREATORS',
    name: 'creator-discussion',
    legacy: ['creator-discussion'],
    topic: 'City creators talking shop',
    access: { everyone: 'none', roles: { ...group('cityCreator', 'write'), ...group('leadership', 'read') } },
  },
  {
    category: 'CITY CREATORS',
    name: 'asset-updates',
    legacy: ['asset-updates'],
    topic: 'New Creator Asset Library items and shelves',
    access: { everyone: 'none', roles: { ...group('cityCreator', 'read'), ...group('leadership', 'write') } },
  },
  {
    category: 'CITY CREATORS',
    name: 'creator-support',
    legacy: ['creator-support'],
    topic: 'Help with cities, building rights and creator tools',
    access: {
      everyone: 'none',
      roles: {
        ...group('cityCreator', 'write'),
        ...group('support', 'manage'),
        ...group('leadership', 'read'),
      },
    },
  },

  /* --------------------------------- SUPPORT -------------------------------- */
  {
    category: 'SUPPORT',
    name: 'support-tickets',
    legacy: ['support-tickets', 'support-chat', 'support-headquarters'],
    topic: 'Private support tickets — open one with /support',
    access: {
      everyone: 'none',
      roles: {
        ...group('support', 'write'),
        ...group('administration', 'read'),
        ...group('leadership', 'read'),
      },
    },
  },
  {
    category: 'SUPPORT',
    name: 'bug-reports',
    legacy: ['bug-reports', 'report-a-bug'],
    topic: 'Bug reports — what happened, what you expected, your device',
    access: {
      everyone: 'write',
      roles: { ...group('support', 'manage'), ...group('moderation', 'read') },
    },
  },
  {
    category: 'SUPPORT',
    name: 'account-help',
    legacy: ['account-help', 'account-linking'],
    topic: 'How to link, verify and recover your account',
    access: { everyone: 'read', roles: { ...group('support', 'manage'), ...group('leadership', 'read') } },
    slowmode: 10,
  },
  {
    category: 'SUPPORT',
    name: 'technical-support',
    legacy: ['technical-support'],
    topic: 'Installation, performance and connection help',
    access: { everyone: 'write', roles: { ...group('support', 'manage'), ...group('moderation', 'manage') } },
  },

  /* ---------------------------------- STAFF --------------------------------- */
  {
    category: 'STAFF',
    name: 'staff-announcements',
    legacy: ['staff-announcements', 'admin-announcements'],
    topic: 'Internal staff announcements',
    access: { everyone: 'none', roles: { ...group('staff', 'read'), ...group('leadership', 'write') } },
  },
  {
    category: 'STAFF',
    name: 'staff-chat',
    legacy: [
      'staff-chat',
      'admin-chat',
      'administrator-headquarters',
      'moderator-chat',
      'moderator-headquarters',
      'executive-chat',
      'founder-headquarters',
    ],
    topic: 'Day-to-day staff coordination',
    access: { everyone: 'none', roles: group('staff', 'write') },
  },
  {
    category: 'STAFF',
    name: 'moderation',
    legacy: ['moderation', 'mod-channel'],
    topic: 'Moderation discussion and casework',
    access: { everyone: 'none', roles: { ...group('moderation', 'write'), ...group('support', 'read') } },
  },
  {
    category: 'STAFF',
    name: 'reports',
    legacy: ['reports', 'moderation-reports', 'member-reports', 'admin-reports'],
    topic: 'Member reports and escalation — private to the reporter and staff',
    access: { everyone: 'none', roles: { ...group('moderation', 'write'), ...group('support', 'read') } },
  },
  {
    category: 'STAFF',
    name: 'staff-resources',
    legacy: ['staff-resources', 'leadership-meetings', 'management-office'],
    topic: 'Guides, templates and staff procedures',
    access: { everyone: 'none', roles: { ...group('staff', 'read'), ...group('leadership', 'write') } },
  },
  {
    category: 'STAFF',
    name: 'audit-log',
    legacy: [
      'audit-log',
      'administrative-logs',
      'internal-operations',
      'mod-log',
      'moderation-logs',
      'executive-logs',
      'support-logs',
    ],
    topic: 'Bot audit trail: moderation, role sync, tickets and announcements',
    access: {
      everyone: 'none',
      roles: { ...group('moderation', 'read'), ...group('administration', 'read') },
    },
  },

  /* -------------------------------- DEVELOPMENT ------------------------------ */
  {
    category: 'DEVELOPMENT',
    name: 'development-updates',
    legacy: ['development-updates', 'development-announcements'],
    topic: 'Approved development progress',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },
  {
    category: 'DEVELOPMENT',
    name: 'testing',
    legacy: ['testing', 'testing-and-qa'],
    topic: 'Public testing rounds, test builds and tester feedback',
    access: { everyone: 'write', roles: group('moderation', 'manage') },
  },
  {
    category: 'DEVELOPMENT',
    name: 'release-notes',
    legacy: ['release-notes', 'releases-and-deployments'],
    topic: 'Approved release notes for shipped builds',
    access: { everyone: 'read', roles: group('leadership', 'write') },
  },
  {
    category: 'DEVELOPMENT',
    name: 'known-issues',
    legacy: ['known-issues', 'bug-tracker'],
    topic: 'Verified known issues and their status',
    access: { everyone: 'read', roles: { ...group('support', 'write'), ...group('leadership', 'read') } },
  },

  /* -------------------------------- VOICE LOUNGES ---------------------------- */
  {
    category: 'VOICE LOUNGES',
    name: 'voice-rooms',
    legacy: ['voice-rooms', 'voice-lounges'],
    topic: 'Join ➕ Create a Room to open your own private voice room',
    access: { everyone: 'read', roles: group('moderation', 'manage') },
  },
  {
    category: 'VOICE LOUNGES',
    name: 'create-lobby',
    type: 'voice',
    topic: 'Join to create a private temporary room',
  },
]);

/** Every channel name this module claims, in one place for the gateway. */
export const CHANNEL_NAMES = Object.freeze({
  welcome: 'welcome',
  announcements: 'announcements',
  rules: 'rules',
  updates: 'updates',
  gameInformation: 'game-information',
  general: 'general',
  introductions: 'introductions',
  media: 'media',
  suggestions: 'suggestions',
  questions: 'questions',
  gameNews: 'game-news',
  buildingUpdates: 'building-updates',
  characterUpdates: 'character-updates',
  events: 'events',
  playerHelp: 'player-help',
  creatorAnnouncements: 'creator-announcements',
  creatorDiscussion: 'creator-discussion',
  assetUpdates: 'asset-updates',
  creatorSupport: 'creator-support',
  supportTickets: 'support-tickets',
  bugReports: 'bug-reports',
  accountHelp: 'account-help',
  technicalSupport: 'technical-support',
  staffAnnouncements: 'staff-announcements',
  staffChat: 'staff-chat',
  moderation: 'moderation',
  reports: 'reports',
  staffResources: 'staff-resources',
  auditLog: 'audit-log',
  developmentUpdates: 'development-updates',
  testing: 'testing',
  releaseNotes: 'release-notes',
  knownIssues: 'known-issues',
  voiceRooms: 'voice-rooms',
  createLobby: 'create-lobby',
});

/** Legacy aliases the gateway may still resolve while a rename is pending. */
export const LOG_CHANNEL_ALIASES = Object.freeze([
  'audit-log',
  'administrative-logs',
  'internal-operations',
  'integration-logs',
  'mod-log',
  'moderation-logs',
]);

export const MOD_LOG_CHANNEL_ALIASES = Object.freeze([
  'audit-log',
  'moderation',
  'moderation-logs',
  'mod-log',
]);

export function isPrivateCategory(categoryName) {
  return PRIVATE_CATEGORY_NAMES.includes(categoryName);
}

export function specByName(name) {
  return CHANNEL_SPECS.find((spec) => spec.name === name) ?? null;
}

/** A channel hidden from @everyone at channel level. */
export function isPrivateChannel(spec) {
  if (!spec) return false;
  return spec.access?.everyone === 'none';
}

/**
 * Explicit permission flags (names, resolved by the caller as bigints).
 * @param {Record<string, bigint|number>} flags PermissionFlagsBits
 */
export function overwritePlan(flags) {
  const bits = (...names) => names.reduce((acc, name) => acc | BigInt(flags[name] ?? 0n), 0n);
  const view = bits('ViewChannel', 'ReadMessageHistory');
  const speakWrite = bits(
    'SendMessages',
    'SendMessagesInThreads',
    'CreatePublicThreads',
    'AddReactions',
    'AttachFiles',
    'EmbedLinks',
    'UseApplicationCommands'
  );
  return {
    none: { allow: 0n, deny: view },
    read: {
      allow: view | bits('UseApplicationCommands'),
      deny: bits(
        'SendMessages',
        'SendMessagesInThreads',
        'CreatePublicThreads',
        'CreatePrivateThreads',
        'AddReactions',
        'AttachFiles'
      ),
    },
    write: { allow: view | speakWrite, deny: 0n },
    manage: {
      allow: view | speakWrite | bits('ManageMessages', 'ManageThreads', 'PinMessages', 'MentionEveryone'),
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

  const everyoneLevel = spec.access?.everyone ?? (isPrivateCategory(spec.category) ? 'none' : 'read');
  const everyone = plan[everyoneLevel] ?? plan.write;
  rows.push({
    id: guildEveryoneId,
    type: 0,
    allow: everyone.allow,
    deny: everyone.deny | plan.mentionBlock,
  });

  const roles = { ...(spec.access?.roles ?? {}) };
  // Founder can reach every private surface, whatever else is configured.
  const founderName = ROLE_GROUP.founder[0];
  if (isPrivateChannel(spec) && !roles[founderName]) roles[founderName] = 'manage';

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
  return [{ id: guildEveryoneId, type: 0, allow: 0n, deny: plan.none.deny }];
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

  remember(guildEveryoneId, spec.access?.everyone ?? (isPrivateCategory(spec.category) ? 'none' : 'read'));
  const roles = { ...(spec.access?.roles ?? {}) };
  const founderName = ROLE_GROUP.founder[0];
  if (isPrivateChannel(spec) && !roles[founderName]) roles[founderName] = 'manage';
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

/** Channel names that should be hidden from @everyone. */
export function privateChannelNames() {
  return CHANNEL_SPECS.filter((spec) => isPrivateChannel(spec)).map((spec) => spec.name);
}

/** Channels whose access rule mentions a given role, for the permission matrix. */
export function channelsForRole(roleName) {
  return CHANNEL_SPECS.filter((spec) => Boolean(spec.access?.roles?.[roleName])).map((spec) => spec.name);
}

/** Access level a role has on a channel, or `everyone` when not listed. */
export function accessLevelFor(spec, roleName) {
  return spec.access?.roles?.[roleName] ?? null;
}
