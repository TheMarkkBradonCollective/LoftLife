/**
 * Slash command catalog.
 *
 * Plain data so registration, permission checks and tests agree on one
 * definition. `defaultPermission` only hides a command in Discord's picker;
 * real enforcement always happens server-side in `handlers.mjs`, against the
 * caller's LoftLife role and the capability the command needs.
 *
 * The catalog deliberately stays small: no command duplicates something
 * Discord already does (no `/serverinfo`, no `/userinfo`, no `/ping`), and
 * staff commands appear only for the tiers that can use them.
 */

/** Minimum LoftLife tier required; `member` means everyone in the server. */
export const COMMANDS = Object.freeze([
  /* ------------------------------- everyone -------------------------------- */
  {
    name: 'help',
    description: 'List LoftLife commands and where to get help',
    tier: 'member',
    options: [],
  },
  {
    name: 'verify',
    description: 'Show your LoftLife connection status and re-apply your role',
    tier: 'member',
    options: [],
  },
  {
    name: 'link-account',
    description: 'Link your LoftLife account with a code from Settings',
    tier: 'member',
    options: [
      {
        type: 'string',
        name: 'code',
        description: 'Code from LoftLife → Settings → Account → Discord',
        required: true,
        max: 40,
      },
    ],
  },
  {
    name: 'unlink-account',
    description: 'Disconnect your LoftLife account from Discord',
    tier: 'member',
    options: [],
  },
  {
    name: 'support',
    description: 'Open a private support ticket with the LoftLife team',
    tier: 'member',
    options: [
      {
        type: 'string',
        name: 'category',
        description: 'What is the ticket about?',
        required: true,
        choices: [
          { name: 'Account', value: 'account' },
          { name: 'Character', value: 'character' },
          { name: 'Purchase', value: 'purchase' },
          { name: 'Building access', value: 'building' },
          { name: 'Technical', value: 'technical' },
          { name: 'Bug report', value: 'bug' },
        ],
      },
      { type: 'string', name: 'subject', description: 'One-line summary', required: true, max: 120 },
      { type: 'string', name: 'details', description: 'What happened?', required: true, max: 1500 },
    ],
  },
  {
    name: 'report',
    description: 'Privately report a player or a message to the moderation team',
    tier: 'member',
    options: [
      {
        type: 'string',
        name: 'category',
        description: 'What are you reporting?',
        required: true,
        choices: [
          { name: 'Harassment', value: 'harassment' },
          { name: 'Spam', value: 'spam' },
          { name: 'Cheating', value: 'cheating' },
          { name: 'Inappropriate content', value: 'content' },
          { name: 'Something else', value: 'other' },
        ],
      },
      { type: 'user', name: 'member', description: 'Who is involved?', required: false },
      { type: 'string', name: 'details', description: 'What happened?', required: true, max: 1500 },
    ],
  },
  {
    name: 'player-info',
    description: 'Show your LoftLife profile summary (staff can look up members)',
    tier: 'member',
    options: [{ type: 'user', name: 'member', description: 'Member to look up (staff only)', required: false }],
  },
  {
    name: 'game-status',
    description: 'Show gateway and LoftLife connection status',
    tier: 'member',
    options: [],
  },
  {
    name: 'updates',
    description: 'Show recent approved LoftLife release updates',
    tier: 'member',
    options: [],
  },
  {
    name: 'room',
    description: 'Manage your temporary voice room',
    tier: 'member',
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

  /* -------------------------------- support -------------------------------- */
  {
    name: 'ticket',
    description: 'Staff: assign, note, close, reopen or inspect a support ticket',
    tier: 'support',
    defaultPermission: 'ManageThreads',
    options: [
      { type: 'subcommand', name: 'assign', description: 'Assign this ticket to yourself' },
      { type: 'subcommand', name: 'note', description: 'Add a staff-only note', options: [{ type: 'string', name: 'body', description: 'The note', required: true, max: 900 }] },
      { type: 'subcommand', name: 'close', description: 'Close this ticket' },
      { type: 'subcommand', name: 'reopen', description: 'Reopen this ticket' },
      { type: 'subcommand', name: 'status', description: 'Show this ticket’s record' },
    ],
  },

  /* ------------------------------- moderation ------------------------------- */
  {
    name: 'warn',
    description: 'Warn a member and record it in the audit log',
    tier: 'moderator',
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
    tier: 'moderator',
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
    tier: 'moderator',
    capability: 'ModerateMembers',
    defaultPermission: 'ModerateMembers',
    options: [
      { type: 'user', name: 'member', description: 'Member to release', required: true },
      { type: 'string', name: 'reason', description: 'Why', required: false, max: 400 },
    ],
  },
  {
    name: 'purge',
    description: 'Delete recent messages in this channel',
    tier: 'moderator',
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
    tier: 'moderator',
    capability: 'ManageMessages',
    defaultPermission: 'ManageMessages',
    options: [{ type: 'integer', name: 'seconds', description: '0 to disable (max 21600)', required: true, min: 0, max: 21600 }],
  },
  {
    name: 'lock',
    description: 'Lock this channel for @everyone',
    tier: 'moderator',
    capability: 'ManageMessages',
    defaultPermission: 'ManageChannels',
    options: [{ type: 'string', name: 'reason', description: 'Why', required: false, max: 300 }],
  },
  {
    name: 'unlock',
    description: 'Unlock this channel for @everyone',
    tier: 'moderator',
    capability: 'ManageMessages',
    defaultPermission: 'ManageChannels',
    options: [{ type: 'string', name: 'reason', description: 'Why', required: false, max: 300 }],
  },
  {
    name: 'kick',
    description: 'Kick a member',
    tier: 'administrator',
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
    tier: 'administrator',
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
    tier: 'administrator',
    capability: 'BanMembers',
    defaultPermission: 'BanMembers',
    options: [
      { type: 'string', name: 'user_id', description: 'Discord user ID', required: true, max: 25 },
      { type: 'string', name: 'reason', description: 'Why', required: false, max: 400 },
    ],
  },

  /* ------------------------------ staff/leadership -------------------------- */
  {
    name: 'sync',
    description: 'Re-apply a member’s LoftLife role from the platform',
    tier: 'management',
    defaultPermission: 'ManageRoles',
    options: [{ type: 'user', name: 'member', description: 'Member to synchronize', required: true }],
  },
  {
    name: 'announce',
    description: 'Post a branded staff announcement',
    tier: 'director',
    defaultPermission: 'ManageMessages',
    options: [
      { type: 'string', name: 'message', description: 'Announcement body', required: true, max: 3500 },
      { type: 'string', name: 'title', description: 'Announcement title', required: false, max: 240 },
      { type: 'channel', name: 'channel', description: 'Where to post (default: #announcements)', required: false },
    ],
  },
  {
    name: 'publish-updates',
    description: 'Publish approved LoftLife development announcements now',
    tier: 'management',
    defaultPermission: 'ManageMessages',
    options: [],
  },
  {
    name: 'setup',
    description: 'Provision the LoftLife categories, channels, guides and privacy',
    tier: 'founder',
    defaultPermission: 'Administrator',
    options: [],
  },
  {
    name: 'update',
    description: 'Create and reconcile the eight official LoftLife roles',
    tier: 'founder',
    defaultPermission: 'Administrator',
    options: [],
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
