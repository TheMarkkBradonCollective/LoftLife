/**
 * Server layout: categories, channels and the access rules that keep private
 * areas private.
 *
 * Seven department categories mirror the role hierarchy, plus the public
 * community and the voice lounges. Access is declarative. Every managed channel
 * states what `@everyone` gets (`none`, `read`, `write`) and, for private
 * areas or restricted channels, an explicit role → level map.
 * `channelOverwrites` turns that into Discord overwrites every run, so a
 * drifted or manually widened overwrite is corrected rather than trusted.
 * `verifyChannelAccess` reads Discord back and reports any mismatch.
 *
 * Channels that existed under the old layout are reused through `legacy`
 * names: `/setup` renames them in place (or moves them between categories) so
 * channel IDs, message history and pinned content survive. Nothing with
 * history is deleted.
 *
 * Pure data + helpers: `/setup` performs the Discord calls, so the layout and
 * access rules are verified without a live guild.
 */

export const CATEGORY_ORDER = Object.freeze([
  'EXECUTIVE HEADQUARTERS',
  'DEVELOPMENT HEADQUARTERS',
  'ADMINISTRATION',
  'MODERATION',
  'SUPPORT',
  'COMMUNITY & OPERATIONS',
  'PUBLIC COMMUNITY',
  'VOICE LOUNGES',
]);

/** Private categories deny @everyone at category and channel level. */
export const PRIVATE_CATEGORY_NAMES = Object.freeze([
  'EXECUTIVE HEADQUARTERS',
  'DEVELOPMENT HEADQUARTERS',
  'ADMINISTRATION',
  'MODERATION',
  'SUPPORT',
  'COMMUNITY & OPERATIONS',
]);

/**
 * Earlier category names to reuse or retire. A managed category claims the
 * first match and renames it; channels then move out of the others, and the
 * empties are removed by `/setup`. A legacy category that still holds
 * unmanaged channels is kept and reported.
 */
export const CATEGORY_LEGACY_NAMES = Object.freeze({
  'EXECUTIVE HEADQUARTERS': ['LEADERSHIP'],
  'DEVELOPMENT HEADQUARTERS': [],
  ADMINISTRATION: [],
  MODERATION: [],
  SUPPORT: ['HELP & SUPPORT'],
  'COMMUNITY & OPERATIONS': ['EVENTS'],
  'PUBLIC COMMUNITY': ['START HERE', 'COMMUNITY'],
  'VOICE LOUNGES': [],
});

/** Categories that only existed in old layouts; deleted once empty. */
export const LEGACY_CATEGORY_NAMES = Object.freeze(['START HERE', 'COMMUNITY', 'EVENTS', 'LEADERSHIP', 'LOFTLIFE STAFF', 'HELP & SUPPORT']);

/** Role groups used by channel overwrites. Every member of the group matches. */
export const ROLE_GROUP = Object.freeze({
  founder: ['Founder'],
  executive: ['Founder', 'Co-Founder', 'Executive Director', 'Director', 'Assistant Director'],
  development: [
    'Head Developer',
    'Lead Developer',
    'Senior Developer',
    'Developer',
    'Junior Developer',
    'Frontend Developer',
    'Backend Developer',
    'Game Systems Developer',
    'UI/UX Designer',
    '3D Artist',
    'Technical Artist',
    'QA Lead',
    'QA Tester',
  ],
  administration: [
    'Head Administrator',
    'Assistant Head Administrator',
    'Senior Administrator',
    'Administrator',
    'Junior Administrator',
  ],
  moderation: ['Head Moderator', 'Senior Moderator', 'Moderator', 'Trial Moderator'],
  support: ['Head of Support', 'Assistant Head of Support', 'Senior Support', 'Support Agent', 'Trial Support'],
  communityOps: [
    'Community Manager',
    'Events Manager',
    'Event Team',
    'Content Creator',
    'Partnership Manager',
  ],
  community: ['Verified Member', 'LoftLife Member', 'Player', 'Guest'],
  cityCreator: ['City Creator'],
  // Every internal staff role across the five staff departments.
  staff: [
    'Founder',
    'Co-Founder',
    'Executive Director',
    'Director',
    'Assistant Director',
    'Head Developer',
    'Lead Developer',
    'Senior Developer',
    'Developer',
    'Junior Developer',
    'Frontend Developer',
    'Backend Developer',
    'Game Systems Developer',
    'UI/UX Designer',
    '3D Artist',
    'Technical Artist',
    'QA Lead',
    'QA Tester',
    'Head Administrator',
    'Assistant Head Administrator',
    'Senior Administrator',
    'Administrator',
    'Junior Administrator',
    'Head Moderator',
    'Senior Moderator',
    'Moderator',
    'Trial Moderator',
    'Head of Support',
    'Assistant Head of Support',
    'Senior Support',
    'Support Agent',
    'Trial Support',
  ],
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
  // EXECUTIVE HEADQUARTERS -----------------------------------------------------
  {
    category: 'EXECUTIVE HEADQUARTERS',
    name: 'executive-chat',
    legacy: ['founder-headquarters'],
    topic: 'Executive leadership discussion',
    access: { everyone: 'none', roles: { ...group('executive', 'write') } },
  },
  {
    category: 'EXECUTIVE HEADQUARTERS',
    name: 'executive-announcements',
    legacy: ['directors-room'],
    topic: 'Executive announcements to leadership',
    access: {
      everyone: 'none',
      roles: {
        ...group('executive', 'read'),
        Founder: 'manage',
        'Co-Founder': 'write',
        'Executive Director': 'write',
      },
    },
  },
  {
    category: 'EXECUTIVE HEADQUARTERS',
    name: 'leadership-meetings',
    legacy: ['management-office'],
    topic: 'Leadership meeting notes and agendas',
    access: { everyone: 'none', roles: { ...group('executive', 'write') } },
  },
  {
    category: 'EXECUTIVE HEADQUARTERS',
    name: 'executive-logs',
    topic: 'Executive actions, appointments and escalations',
    access: { everyone: 'none', roles: { ...group('executive', 'read'), Founder: 'manage' } },
  },

  // DEVELOPMENT HEADQUARTERS ---------------------------------------------------
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'developer-chat',
    topic: 'Development coordination and day-to-day engineering',
    access: {
      everyone: 'none',
      roles: { ...group('development', 'write'), ...group('executive', 'read') },
    },
  },
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'development-announcements',
    topic: 'Development announcements and technical decisions',
    access: {
      everyone: 'none',
      roles: {
        ...group('development', 'read'),
        'Head Developer': 'write',
        'Lead Developer': 'write',
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'development-roadmap',
    topic: 'Roadmap, milestones and technical planning',
    access: {
      everyone: 'none',
      roles: {
        ...group('development', 'read'),
        'Head Developer': 'write',
        'Lead Developer': 'write',
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'bug-reports',
    legacy: ['technical-support'],
    topic: 'Bug reports — include what you did, what happened and your device',
    access: {
      everyone: 'write',
      roles: { ...group('development', 'write'), ...group('moderation', 'read') },
    },
  },
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'feature-requests',
    topic: 'Feature requests and gameplay suggestions for the development team',
    access: {
      everyone: 'write',
      roles: { ...group('development', 'write'), ...group('moderation', 'read') },
    },
  },
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'code-reviews',
    topic: 'Code review queue and review notes',
    access: {
      everyone: 'none',
      roles: { ...group('development', 'write'), ...group('executive', 'read') },
    },
  },
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'testing-and-qa',
    topic: 'Testing coordination, QA reports and release sign-off',
    access: {
      everyone: 'none',
      roles: { ...group('development', 'write'), ...group('executive', 'read') },
    },
  },
  {
    category: 'DEVELOPMENT HEADQUARTERS',
    name: 'releases-and-deployments',
    topic: 'Release notes, deployment status and rollbacks',
    access: {
      everyone: 'none',
      roles: {
        ...group('development', 'read'),
        'Head Developer': 'write',
        'Lead Developer': 'write',
        ...group('executive', 'read'),
      },
    },
  },

  // ADMINISTRATION -------------------------------------------------------------
  {
    category: 'ADMINISTRATION',
    name: 'admin-chat',
    legacy: ['administrator-headquarters'],
    topic: 'Administrator coordination',
    access: {
      everyone: 'none',
      roles: { ...group('administration', 'write'), ...group('executive', 'read') },
    },
  },
  {
    category: 'ADMINISTRATION',
    name: 'admin-announcements',
    legacy: ['staff-announcements'],
    topic: 'Internal staff announcements',
    access: {
      everyone: 'none',
      roles: {
        ...group('administration', 'read'),
        'Head Administrator': 'write',
        'Assistant Head Administrator': 'write',
        ...group('executive', 'write'),
      },
    },
  },
  {
    category: 'ADMINISTRATION',
    name: 'admin-reports',
    topic: 'Escalated reports and staff performance notes',
    access: {
      everyone: 'none',
      roles: {
        ...group('administration', 'write'),
        ...group('moderation', 'read'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'ADMINISTRATION',
    name: 'staff-applications',
    topic: 'Staff applications and recruitment decisions',
    access: {
      everyone: 'none',
      roles: { ...group('administration', 'write'), ...group('executive', 'read') },
    },
  },
  {
    category: 'ADMINISTRATION',
    name: 'administrative-logs',
    legacy: ['internal-operations'],
    topic: 'Administrative actions, role sync and platform audits',
    access: {
      everyone: 'none',
      roles: {
        ...group('administration', 'read'),
        'Head Administrator': 'write',
        ...group('executive', 'read'),
      },
    },
  },

  // MODERATION -----------------------------------------------------------------
  {
    category: 'MODERATION',
    name: 'moderator-chat',
    legacy: ['moderator-headquarters'],
    topic: 'Moderator coordination',
    access: {
      everyone: 'none',
      roles: {
        ...group('moderation', 'write'),
        ...group('administration', 'read'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'MODERATION',
    name: 'moderation-reports',
    legacy: ['member-reports'],
    topic: 'Member report intake and escalation',
    access: {
      everyone: 'none',
      roles: {
        ...group('moderation', 'write'),
        ...group('administration', 'read'),
        ...group('executive', 'read'),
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
        ...group('moderation', 'read'),
        'Head Moderator': 'write',
        ...group('administration', 'manage'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'MODERATION',
    name: 'member-appeals',
    topic: 'Appeals against moderation actions',
    access: {
      everyone: 'none',
      roles: {
        ...group('moderation', 'write'),
        ...group('administration', 'read'),
        ...group('executive', 'read'),
      },
    },
  },

  // SUPPORT --------------------------------------------------------------------
  {
    category: 'SUPPORT',
    name: 'support-chat',
    legacy: ['support-headquarters'],
    topic: 'Support team coordination',
    access: {
      everyone: 'none',
      roles: {
        ...group('support', 'write'),
        ...group('administration', 'read'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'SUPPORT',
    name: 'support-tickets',
    topic: 'Support ticket queue and handling notes',
    access: {
      everyone: 'none',
      roles: {
        ...group('support', 'write'),
        ...group('administration', 'read'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'SUPPORT',
    name: 'support-logs',
    topic: 'Support outcomes and follow-ups',
    access: {
      everyone: 'none',
      roles: {
        ...group('support', 'read'),
        'Head of Support': 'write',
        ...group('administration', 'read'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'SUPPORT',
    name: 'member-questions',
    legacy: ['member-support', 'support'],
    topic: 'Ask a question and a support agent will answer it',
    slowmode: 15,
    access: {
      everyone: 'write',
      roles: { ...group('support', 'manage'), ...group('moderation', 'manage') },
    },
  },

  // COMMUNITY & OPERATIONS -----------------------------------------------------
  {
    category: 'COMMUNITY & OPERATIONS',
    name: 'community-chat',
    topic: 'Community team and operations coordination',
    access: {
      everyone: 'none',
      roles: {
        ...group('communityOps', 'write'),
        ...group('administration', 'read'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'COMMUNITY & OPERATIONS',
    name: 'event-planning',
    topic: 'Event planning and scheduling',
    access: {
      everyone: 'none',
      roles: { ...group('communityOps', 'write'), ...group('executive', 'read') },
    },
  },
  {
    category: 'COMMUNITY & OPERATIONS',
    name: 'event-announcements',
    topic: 'Scheduled LoftLife events and activities',
    access: {
      everyone: 'read',
      roles: { ...group('communityOps', 'write'), ...group('executive', 'manage') },
    },
  },
  {
    category: 'COMMUNITY & OPERATIONS',
    name: 'content-team',
    topic: 'Content production, media kits and creator collaboration',
    access: {
      everyone: 'none',
      roles: { ...group('communityOps', 'write'), ...group('executive', 'read') },
    },
  },
  {
    category: 'COMMUNITY & OPERATIONS',
    name: 'partnerships',
    topic: 'Partner relationships and partnership requests',
    access: {
      everyone: 'none',
      roles: {
        ...group('communityOps', 'write'),
        ...group('administration', 'read'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'COMMUNITY & OPERATIONS',
    name: 'city-creators',
    topic: 'City creation resources — City Creator role only',
    access: {
      everyone: 'none',
      roles: {
        ...group('cityCreator', 'write'),
        ...group('administration', 'manage'),
        ...group('executive', 'read'),
      },
    },
  },
  {
    category: 'COMMUNITY & OPERATIONS',
    name: 'community-events',
    legacy: ['events'],
    topic: 'Community events and activities',
    access: {
      everyone: 'read',
      roles: {
        'Event Team': 'write',
        'Events Manager': 'write',
        ...group('moderation', 'manage'),
      },
    },
  },

  // PUBLIC COMMUNITY -----------------------------------------------------------
  {
    category: 'PUBLIC COMMUNITY',
    name: 'welcome',
    topic: 'Welcome to LoftLife — start here',
    access: { everyone: 'read', roles: { ...group('moderation', 'manage'), ...group('executive', 'manage') } },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'rules',
    topic: 'LoftLife community rules',
    access: { everyone: 'read', roles: { ...group('moderation', 'manage'), ...group('executive', 'manage') } },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'announcements',
    topic: 'Official LoftLife announcements',
    access: { everyone: 'read', roles: { ...group('executive', 'manage') } },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'updates',
    legacy: ['loftlife-updates'],
    topic: 'Release notes, maintenance and development updates',
    access: {
      everyone: 'read',
      roles: { ...group('development', 'write'), ...group('executive', 'manage') },
    },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'general-chat',
    topic: 'Community conversation',
    access: { everyone: 'write', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'introductions',
    topic: 'Introduce yourself',
    access: { everyone: 'write', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'suggestions',
    topic: 'Suggestions for the community and the game',
    access: {
      everyone: 'write',
      roles: { ...group('communityOps', 'manage'), ...group('moderation', 'manage') },
    },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'game-discussion',
    topic: 'Gameplay discussion, tips and player resources',
    access: { everyone: 'write', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'choose-your-roles',
    topic: 'Optional notification roles — opt in and out any time',
    access: { everyone: 'read', roles: { ...group('moderation', 'manage') } },
  },
  {
    category: 'PUBLIC COMMUNITY',
    name: 'account-linking',
    topic: 'How to link your LoftLife account',
    access: { everyone: 'read', roles: { ...group('support', 'manage'), ...group('administration', 'manage') } },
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
]);

function group(name, level) {
  return Object.fromEntries(ROLE_GROUP[name].map((role) => [role, level]));
}

/** Channel names the gateway looks up by role (logs, announcements). */
export const CHANNEL_NAMES = Object.freeze({
  updates: 'updates',
  announcements: 'announcements',
  support: 'member-questions',
  technicalSupport: 'bug-reports',
  accountAssistance: 'support-tickets',
  moderationLogs: 'moderation-logs',
  integrationLogs: 'administrative-logs',
  staffAnnouncements: 'admin-announcements',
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

/** Channel names that should be hidden from @everyone. */
export function privateChannelNames() {
  return CHANNEL_SPECS.filter((spec) => isPrivateChannel(spec)).map((spec) => spec.name);
}
