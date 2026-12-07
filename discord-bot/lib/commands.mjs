/**
 * Slash command catalog.
 *
 * Plain data so command registration, permission checks and tests agree on one
 * definition. `defaultPermission` is the Discord permission that hides a
 * command from ordinary members; real enforcement always happens server-side
 * in `handlers.mjs` (Discord's setting is cosmetic and editable by admins).
 */

/** Minimum LoftLife tier required, or `member` for everyone. */
export const COMMANDS = Object.freeze([
  {
    name: 'setup',
    description: 'Provision LoftLife categories, channels, embeds and privacy',
    tier: 'founder',
    defaultPermission: 'Administrator',
    options: [],
  },
  {
    name: 'update',
    description: 'Create and reconcile the official LoftLife role hierarchy',
    tier: 'founder',
    defaultPermission: 'Administrator',
    options: [],
  },
  {
    name: 'announce',
    description: 'Post a branded announcement',
    tier: 'director',
    defaultPermission: 'ManageGuild',
    options: [
      { type: 'string', name: 'message', description: 'Announcement body', required: true, max: 3500 },
      { type: 'string', name: 'title', description: 'Announcement title', required: false, max: 240 },
      { type: 'channel', name: 'channel', description: 'Where to post (default: #updates)', required: false },
    ],
  },
  {
    name: 'warn',
    description: 'Warn a member and record it in the moderation log',
    tier: 'trial-moderator',
    capability: 'ModerateMembers',
    defaultPermission: 'ModerateMembers',
    options: [
      { type: 'user', name: 'member', description: 'Member to warn', required: true },
      { type: 'string', name: 'reason', description: 'Why', required: true, max: 400 },
    ],
  },
  {
    name: 'timeout',
    description: 'Time a member out',
    tier: 'trial-moderator',
    capability: 'ModerateMembers',
    defaultPermission: 'ModerateMembers',
    options: [
      { type: 'user', name: 'member', description: 'Member to time out', required: true },
      { type: 'integer', name: 'minutes', description: 'Duration in minutes (1-40320)', required: true, min: 1, max: 40320 },
      { type: 'string', name: 'reason', description: 'Why', required: false, max: 400 },
    ],
  },
  {
    name: 'untimeout',
    description: 'Remove a member’s timeout',
    tier: 'trial-moderator',
    capability: 'ModerateMembers',
    defaultPermission: 'ModerateMembers',
    options: [
      { type: 'user', name: 'member', description: 'Member to release', required: true },
      { type: 'string', name: 'reason', description: 'Why', required: false, max: 400 },
    ],
  },
  {
    name: 'kick',
    description: 'Kick a member',
    tier: 'moderator',
    capability: 'KickMembers',
    defaultPermission: 'KickMembers',
    options: [
      { type: 'user', name: 'member', description: 'Member to kick', required: true },
      { type: 'string', name: 'reason', description: 'Why', required: true, max: 400 },
    ],
  },
  {
    name: 'ban',
    description: 'Ban a member',
    tier: 'moderator',
    capability: 'BanMembers',
    defaultPermission: 'BanMembers',
    options: [
      { type: 'user', name: 'member', description: 'Member to ban', required: true },
      { type: 'string', name: 'reason', description: 'Why', required: true, max: 400 },
      { type: 'integer', name: 'delete_days', description: 'Delete this many days of messages (0-7)', required: false, min: 0, max: 7 },
    ],
  },
  {
    name: 'unban',
    description: 'Unban a user ID',
    tier: 'moderator',
    capability: 'BanMembers',
    defaultPermission: 'BanMembers',
    options: [
      { type: 'string', name: 'user_id', description: 'Discord user ID', required: true, max: 25 },
      { type: 'string', name: 'reason', description: 'Why', required: false, max: 400 },
    ],
  },
  {
    name: 'purge',
    description: 'Delete recent messages in this channel',
    tier: 'trial-moderator',
    capability: 'ManageMessages',
    defaultPermission: 'ManageMessages',
    options: [
      { type: 'integer', name: 'count', description: 'How many (1-100)', required: true, min: 1, max: 100 },
      { type: 'user', name: 'member', description: 'Only this member’s messages', required: false },
    ],
  },
  {
    name: 'slowmode',
    description: 'Set channel slowmode',
    tier: 'trial-moderator',
    capability: 'ManageMessages',
    defaultPermission: 'ManageChannels',
    options: [
      { type: 'integer', name: 'seconds', description: '0 to disable (max 21600)', required: true, min: 0, max: 21600 },
    ],
  },
  {
    name: 'lock',
    description: 'Lock this channel for @everyone',
    tier: 'trial-moderator',
    capability: 'ManageMessages',
    defaultPermission: 'ManageChannels',
    options: [{ type: 'string', name: 'reason', description: 'Why', required: false, max: 300 }],
  },
  {
    name: 'unlock',
    description: 'Unlock this channel for @everyone',
    tier: 'trial-moderator',
    capability: 'ManageMessages',
    defaultPermission: 'ManageChannels',
    options: [{ type: 'string', name: 'reason', description: 'Why', required: false, max: 300 }],
  },
  {
    name: 'userinfo',
    description: 'Show account, roles and link status',
    tier: 'loftlife-member',
    options: [{ type: 'user', name: 'member', description: 'Member to inspect', required: false }],
  },
  {
    name: 'serverinfo',
    description: 'Show LoftLife server information',
    tier: 'loftlife-member',
    options: [],
  },
  {
    name: 'ping',
    description: 'Check gateway and platform latency',
    tier: 'loftlife-member',
    options: [],
  },
  {
    name: 'help',
    description: 'List LoftLife commands and how to get support',
    tier: 'loftlife-member',
    options: [],
  },
  {
    name: 'link',
    description: 'Link your LoftLife account using a code from Settings',
    tier: 'loftlife-member',
    options: [
      { type: 'string', name: 'code', description: 'Code from LoftLife → Settings → Account → Discord', required: true, max: 40 },
    ],
  },
  {
    name: 'unlink',
    description: 'Disconnect your LoftLife account from Discord',
    tier: 'loftlife-member',
    options: [],
  },
  {
    name: 'whois',
    description: 'Show your linked LoftLife account (staff can check members)',
    tier: 'loftlife-member',
    options: [{ type: 'user', name: 'member', description: 'Member to check (staff only)', required: false }],
  },
  {
    name: 'sync',
    description: 'Re-apply LoftLife roles for a member from the platform',
    tier: 'administrator',
    defaultPermission: 'ManageRoles',
    options: [{ type: 'user', name: 'member', description: 'Member to synchronize', required: true }],
  },
  {
    name: 'room',
    description: 'Manage your temporary voice room',
    tier: 'loftlife-member',
    options: [
      { type: 'subcommand', name: 'rename', description: 'Rename your room', options: [{ type: 'string', name: 'name', description: 'New name', required: true, max: 90 }] },
      { type: 'subcommand', name: 'limit', description: 'Set the room’s user limit', options: [{ type: 'integer', name: 'number', description: '0 for unlimited', required: true, min: 0, max: 99 }] },
      { type: 'subcommand', name: 'lock', description: 'Stop new people joining' },
      { type: 'subcommand', name: 'unlock', description: 'Allow anyone to join' },
      { type: 'subcommand', name: 'invite', description: 'Allow a member into your room', options: [{ type: 'user', name: 'member', description: 'Who to allow', required: true }] },
      { type: 'subcommand', name: 'kick', description: 'Remove someone from your room', options: [{ type: 'user', name: 'member', description: 'Who to remove', required: true }] },
      { type: 'subcommand', name: 'delete', description: 'Delete your room now' },
    ],
  },
]);

export const COMMAND_BY_NAME = Object.freeze(
  Object.fromEntries(COMMANDS.map((command) => [command.name, command]))
);

/** Permission bits referenced by `defaultPermission`. */
export const COMMAND_PERMISSION_FLAGS = Object.freeze(
  Object.fromEntries(
    COMMANDS.filter((command) => command.defaultPermission).map((command) => [
      command.name,
      command.defaultPermission,
    ])
  )
);
