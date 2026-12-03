/**
 * Server layout: categories, channels, and the permission overwrites that make
 * staff channels genuinely private.
 *
 * Pure data + helpers. `/setup` performs the Discord calls, so the layout and
 * overwrite rules can be verified without a live guild.
 */

export const CATEGORY_ORDER = Object.freeze([
  'START HERE',
  'COMMUNITY',
  'HELP & SUPPORT',
  'VOICE LOUNGES',
  'LOFTLIFE STAFF',
]);

export const CHANNEL_SPECS = Object.freeze([
  { category: 'START HERE', name: 'welcome', type: 'text', topic: 'Welcome to LoftLife — start here' },
  { category: 'START HERE', name: 'rules', type: 'text', topic: 'LoftLife community rules' },
  { category: 'START HERE', name: 'choose-your-roles', type: 'text', topic: 'Optional notification roles' },
  { category: 'START HERE', name: 'account-linking', type: 'text', topic: 'How to link your LoftLife account' },
  { category: 'COMMUNITY', name: 'announcements', type: 'text', topic: 'Official LoftLife announcements', readOnly: true },
  { category: 'COMMUNITY', name: 'general-chat', type: 'text', topic: 'Community conversation' },
  { category: 'COMMUNITY', name: 'introductions', type: 'text', topic: 'Introduce yourself' },
  { category: 'COMMUNITY', name: 'events', type: 'text', topic: 'Community events and game nights' },
  { category: 'HELP & SUPPORT', name: 'support', type: 'text', topic: 'Ask for help; staff will respond', slowmode: 15 },
  { category: 'VOICE LOUNGES', name: 'voice-rooms', type: 'text', topic: 'How temporary voice rooms work', readOnly: true },
  { category: 'VOICE LOUNGES', name: 'create-lobby', type: 'voice', topic: 'Join to create a private temporary room' },
  { category: 'LOFTLIFE STAFF', name: 'staff-chat', type: 'text', topic: 'Private platform staff chat', staff: 'read-write' },
  { category: 'LOFTLIFE STAFF', name: 'mod-log', type: 'text', topic: 'Moderation action log', staff: 'mod-log' },
  { category: 'LOFTLIFE STAFF', name: 'integration-logs', type: 'text', topic: 'Bot and platform integration events', staff: 'management' },
]);

/**
 * Explicit permission flags (bigint-free names) resolved by the caller.
 * @param {Record<string, bigint|number>} flags PermissionFlagsBits
 */
export function overwritePlan(flags) {
  const allow = (...names) => names.reduce((acc, name) => acc | BigInt(flags[name] ?? 0n), 0n);
  return {
    staffCategory: {
      deny: allow('ViewChannel'),
      allowStaff: allow('ViewChannel', 'ReadMessageHistory', 'SendMessages', 'Connect', 'Speak'),
    },
    staffChat: {
      deny: allow('ViewChannel'),
      allowStaff: allow('ViewChannel', 'ReadMessageHistory', 'SendMessages'),
    },
    modLog: {
      deny: allow('ViewChannel'),
      allowStaff: allow('ViewChannel', 'ReadMessageHistory'),
      allowManagers: allow('ViewChannel', 'ReadMessageHistory', 'SendMessages'),
    },
    integrationLogs: {
      deny: allow('ViewChannel'),
      allowManagers: allow('ViewChannel', 'ReadMessageHistory', 'SendMessages'),
    },
    readOnly: {
      deny: allow('SendMessages', 'CreatePublicThreads', 'CreatePrivateThreads'),
      allowStaff: allow('SendMessages', 'CreatePublicThreads', 'CreatePrivateThreads'),
    },
    support: {
      // Members must be able to ask for help here; only staff can pin, delete
      // and manage the thread, and @everyone mentions stay blocked.
      allowEveryone: allow('ViewChannel', 'ReadMessageHistory', 'SendMessages', 'AttachFiles'),
      denyEveryone: allow('MentionEveryone'),
      allowStaff: allow(
        'ViewChannel',
        'ReadMessageHistory',
        'SendMessages',
        'ManageMessages',
        'ManageThreads'
      ),
    },
    voiceLobby: {
      allowEveryone: allow('ViewChannel', 'Connect', 'Speak'),
    },
  };
}

/** Role names allowed into each staff surface, highest first. */
export const STAFF_ROLE_NAMES = Object.freeze([
  'Founder',
  'Director',
  'Management',
  'Administrator',
  'Moderator',
  'Support',
]);

export const MANAGEMENT_ROLE_NAMES = Object.freeze(['Founder', 'Director', 'Management']);

/** Build the overwrite array for a managed channel. */
export function channelOverwrites(spec, roleIds, flags, guildEveryoneId) {
  const plan = overwritePlan(flags);
  const everyone = { id: guildEveryoneId, type: 0 };
  const rows = [];
  const staffIds = STAFF_ROLE_NAMES.map((name) => roleIds[name]).filter(Boolean);
  const managerIds = MANAGEMENT_ROLE_NAMES.map((name) => roleIds[name]).filter(Boolean);

  if (spec.type === 'voice') {
    rows.push({ ...everyone, allow: plan.voiceLobby.allowEveryone, deny: 0n });
    return rows;
  }

  if (spec.staff === 'management') {
    rows.push({ ...everyone, deny: plan.integrationLogs.deny, allow: 0n });
    for (const id of managerIds) rows.push({ id, allow: plan.integrationLogs.allowManagers, deny: 0n });
    return rows;
  }

  if (spec.staff === 'mod-log') {
    rows.push({ ...everyone, deny: plan.modLog.deny, allow: 0n });
    for (const id of staffIds) {
      // One overwrite per role: managers get write access, other staff read.
      const allow = managerIds.includes(id) ? plan.modLog.allowManagers : plan.modLog.allowStaff;
      rows.push({ id, allow, deny: 0n });
    }
    return rows;
  }

  if (spec.staff === 'read-write') {
    rows.push({ ...everyone, deny: plan.staffChat.deny, allow: 0n });
    for (const id of staffIds) rows.push({ id, allow: plan.staffChat.allowStaff, deny: 0n });
    return rows;
  }

  if (spec.name === 'support') {
    rows.push({
      ...everyone,
      allow: plan.support.allowEveryone,
      deny: plan.support.denyEveryone,
    });
    for (const id of staffIds) rows.push({ id, allow: plan.support.allowStaff, deny: 0n });
    return rows;
  }

  if (spec.readOnly) {
    rows.push({ ...everyone, allow: 0n, deny: plan.readOnly.deny });
    for (const id of staffIds) rows.push({ id, allow: plan.readOnly.allowStaff, deny: 0n });
    return rows;
  }

  // Ordinary public channels: no overwrite needed beyond @everyone defaults.
  return [];
}

/** Category overwrites: staff category is invisible to everyone else. */
export function categoryOverwrites(categoryName, roleIds, flags, guildEveryoneId) {
  if (categoryName !== 'LOFTLIFE STAFF') return [];
  const plan = overwritePlan(flags);
  const rows = [{ id: guildEveryoneId, type: 0, deny: plan.staffCategory.deny, allow: 0n }];
  for (const name of STAFF_ROLE_NAMES) {
    const id = roleIds[name];
    if (id) rows.push({ id, allow: plan.staffCategory.allowStaff, deny: 0n });
  }
  return rows;
}

/** Duplicate detection used by `/setup` cleanup (same name + type + parent). */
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
