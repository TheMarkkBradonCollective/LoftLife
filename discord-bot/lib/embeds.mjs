/**
 * Branded embed content for the official LoftLife server.
 *
 * Specs are plain Discord API embed objects (no discord.js builders) so they
 * can be unit-tested and sent/edited directly. `SETUP_EMBEDS` is the single
 * source of truth used by `/setup` for idempotent post/update.
 */

export const BRAND = Object.freeze({
  color: 0x78c58b,
  accent: 0x4a9d6a,
  warning: 0xe0a34e,
  danger: 0xc0392b,
  footer: 'LoftLife',
});

export const EMBED_MARKER = 'LoftLife Server Setup';

export function baseEmbed({ title, description, color = BRAND.color, fields = [], footer = BRAND.footer }) {
  const embed = { color };
  if (title) embed.title = title;
  if (description) embed.description = description;
  if (fields.length > 0) embed.fields = fields;
  embed.footer = { text: footer };
  embed.timestamp = new Date(0).toISOString();
  return embed;
}

/** Footer used to recognise our own messages on later `/setup` runs. */
export function markerFor(channelName, key) {
  return `${EMBED_MARKER}:${channelName}:${key}`;
}

const WELCOME = baseEmbed({
  title: 'Welcome to LoftLife',
  description: [
    'LoftLife is a living 3D social world: a modern city, your own suite, and a community that builds together.',
    '',
    'This is the official community server. Playing LoftLife does **not** require Discord, and Discord is never required for support.',
  ].join('\n'),
  fields: [
    {
      name: 'Start here',
      value: [
        '**1.** Read **#rules**',
        '**2.** Link your account in **#account-linking**',
        '**3.** Opt in to event or update notifications in **#choose-your-roles**',
        '**4.** Say hello in **#introductions**',
      ].join('\n'),
    },
    {
      name: 'Need a hand?',
      value:
        'Ask in **#member-questions**. **#bug-reports** is for bugs and technical problems, and **#support-tickets** tracks account and linking issues.',
    },
  ],
});

const COMMUNITY_INFO = baseEmbed({
  title: 'Community information',
  description: 'How this server is organised and who to talk to.',
  fields: [
    {
      name: 'PUBLIC COMMUNITY',
      value:
        '**#welcome** · **#rules** · **#announcements** · **#updates** · **#general-chat** · **#introductions** · **#suggestions** · **#game-discussion** · **#choose-your-roles** · **#account-linking**',
    },
    {
      name: 'HELP',
      value: '**#member-questions** · **#bug-reports** · **#feature-requests** · **#support-tickets**',
    },
    {
      name: 'COMMUNITY & OPERATIONS',
      value: '**#event-announcements** · **#community-events** · **#city-creators**',
    },
    { name: 'VOICE LOUNGES', value: '**#voice-rooms** — how temporary rooms work' },
    {
      name: 'Departments',
      value:
        'Executive Leadership · Development Team · Administration · Moderation · Support Team · Community & Operations · Community Members. Staff areas are private; community roles never grant staff powers.',
    },
  ],
});

const RULES = baseEmbed({
  title: 'LoftLife Community Guidelines',
  description: 'These rules keep the community welcoming, respectful and safe. Staff enforce them consistently.',
  fields: [
    { name: '1. Respect people', value: 'No harassment, hate speech, threats, slurs or targeted abuse.' },
    { name: '2. Keep it appropriate', value: 'Use the right channel and keep content suitable for a broad community.' },
    { name: '3. Protect privacy', value: 'Never share credentials, addresses or anyone else’s personal information.' },
    { name: '4. No spam or scams', value: 'No flooding, impersonation, phishing, or unsolicited advertising.' },
    { name: '5. Follow staff direction', value: 'Moderators and support agents may ask you to stop or move a conversation. Please comply, then appeal in **#member-questions** or **#member-appeals** if needed.' },
    { name: '6. Discord is optional', value: 'In-game reports and support remain available and are never replaced by this server.' },
  ],
});

const ROLE_SELECTION = baseEmbed({
  title: 'Choose your notification roles',
  description: [
    '**Event Notifications** — upcoming events and community activities.',
    '**Update Notifications** — LoftLife development, releases and maintenance.',
    '',
    'These roles are optional, grant no permissions, and are never staff roles. Select or deselect them below at any time; deselecting removes the role immediately.',
  ].join('\n'),
});

const ACCOUNT_LINKING = baseEmbed({
  title: 'Link your LoftLife account',
  description: [
    'Linking proves that this Discord account belongs to your LoftLife account. It gives you the **Verified Member** role and lets staff help you faster.',
    '',
    '**Steps**',
    '1. Sign in to LoftLife.',
    '2. Open **Settings → Account → Discord** and choose **Get link code**.',
    '3. In this server run `/link code:<your code>`.',
    '',
    'Codes expire after 10 minutes and can only be used once. Linking never shares your password, email or game data.',
  ].join('\n'),
  fields: [
    { name: 'Already linked?', value: 'Run `/whois` to check. Use `/unlink` to disconnect at any time.' },
    { name: 'No account yet?', value: 'You can still join the community. Create an account when you are ready, then link it.' },
  ],
});

const ANNOUNCEMENTS = baseEmbed({
  title: 'LoftLife updates',
  description: [
    'Platform news, release notes, maintenance and community notices are posted here.',
    'Only executive leadership and the Development Team can post. Everything else belongs in **#general-chat**; opt in to **Update Notifications** in **#choose-your-roles** to be pinged.',
  ].join('\n'),
  color: BRAND.accent,
});

const SUPPORT = baseEmbed({
  title: 'Support & reporting',
  description: [
    'Post in **#member-questions** and a support agent will pick it up. Please include what you were doing, what happened, and your device if it is a bug. Bugs belong in **#bug-reports**; account and linking issues go to **#support-tickets**.',
    '',
    '**Account or login issue** — include your LoftLife handle, never your password.',
    '**Another player** — use the in-game report tool first; it reaches platform moderation with the evidence attached.',
    '**Payment or store issue** — include the receipt or transaction time.',
    '',
    'Staff will never ask for your password or a login code.',
  ].join('\n'),
  fields: [
    { name: 'Urgent safety issue', value: 'Mention **@Moderator** or **@Head Administrator** in your post. Do not post personal information publicly.' },
  ],
});

const VOICE_ROOMS = baseEmbed({
  title: 'Temporary voice rooms',
  description: [
    'Join **➕ Create a Room** and the bot creates a private voice room for you, plus a paired text chat.',
    '',
    '**As the room owner you can**',
    '• Rename the room — `/room rename name:<text>`',
    '• Cap the size — `/room limit number:<1-99>`',
    '• Lock or unlock — `/room lock` · `/room unlock`',
    '• Allow or remove someone — `/room invite @user` · `/room kick @user`',
    '• Delete the room — `/room delete`',
    '',
    'Or use the buttons in your room’s text chat.',
    '',
    'Rooms are deleted automatically once everyone leaves, and are recovered after a bot restart.',
  ].join('\n'),
});

const STAFF = baseEmbed({
  title: 'LoftLife staff',
  description: [
    'Staff coordination channel. Treat member information as confidential.',
    '',
    '**Departments** — Executive Leadership · Development Team · Administration · Moderation · Support Team · Community & Operations · Community Members (41 roles).',
    '**Private areas** — executive, development, administration, moderation, support and community-operations channels are hidden from @everyone; **#bug-reports** and **#feature-requests** stay open as public intake.',
    '**Logs** — **#moderation-logs** records moderation actions; **#administrative-logs** holds admin, role-sync and platform audit events; **#executive-logs** holds appointments and escalations.',
  ].join('\n'),
});

const CITY_CREATORS = baseEmbed({
  title: 'City creators',
  description: [
    'This channel is for approved **City Creator** members: city resources, development discussion and creator tools.',
    '',
    'City creation is authorized by LoftLife itself, not by a Discord role. A member is eligible when the LoftLife backend confirms they own an approved city; the bot then grants the role and with it this channel.',
    'Leaving LoftLife city ownership removes the role and this access automatically. Do not ask staff to grant it manually.',
  ].join('\n'),
  color: 0xa5a5ef,
});

const EVENT_ANNOUNCEMENTS = baseEmbed({
  title: 'Community events',
  description: [
    'Scheduled LoftLife events are posted here by the **Event Team** and **Events Manager**.',
    'Opt in to **Event Notifications** in **#choose-your-roles** to be pinged about them.',
  ].join('\n'),
  color: 0x3c83d5,
});

const RULES_LINK = (label, channelId) => (channelId ? `**${label}** — <#${channelId}>` : `**${label}**`);

/**
 * Messages `/setup` owns. Each entry posts one embed (with optional
 * components) into one channel and is edited in place on later runs.
 */
export function setupEmbeds(ids = {}) {
  return [
    { channel: 'welcome', key: 'welcome', embed: WELCOME },
    {
      channel: 'welcome',
      key: 'community',
      embed: {
        ...COMMUNITY_INFO,
        fields: COMMUNITY_INFO.fields.map((field) => ({
          ...field,
          value: field.name === 'START HERE' ? RULES_LINK('#welcome', ids.welcome) : field.value,
        })),
      },
    },
    { channel: 'rules', key: 'rules', embed: RULES },
    { channel: 'choose-your-roles', key: 'roles', embed: ROLE_SELECTION },
    { channel: 'account-linking', key: 'linking', embed: ACCOUNT_LINKING },
    { channel: 'updates', key: 'announcements', embed: ANNOUNCEMENTS },
    { channel: 'member-questions', key: 'support', embed: SUPPORT },
    { channel: 'voice-rooms', key: 'voice', embed: VOICE_ROOMS },
    { channel: 'city-creators', key: 'city-creators', embed: CITY_CREATORS },
    { channel: 'event-announcements', key: 'events', embed: EVENT_ANNOUNCEMENTS },
    { channel: 'admin-announcements', key: 'staff', embed: STAFF, staffOnly: true },
  ];
}

/** Welcome DM sent to a new member (best-effort; DMs may be closed). */
export function welcomeDirectMessage(guildName) {
  return baseEmbed({
    title: `Welcome to ${guildName}`,
    description: [
      'Thanks for joining. Two quick things:',
      '• Read the rules in the server.',
      '• Link your LoftLife account from **Settings → Account → Discord**, then run `/link`.',
      '',
      'Discord is optional — you can always play and get support in-game.',
    ].join('\n'),
  });
}

/** Room chat panel. */
export function roomPanel(roomName, ownerId) {
  return baseEmbed({
    title: 'Your temporary room',
    description: [
      `**Voice:** ${roomName}`,
      `**Owner:** <@${ownerId}>`,
      '',
      'Use the buttons below, or the `/room` commands. The room is deleted when everyone leaves.',
    ].join('\n'),
  });
}

/** Small status embed used by moderation replies. */
export function actionEmbed({ title, description, color = BRAND.color, fields = [], footer = BRAND.footer }) {
  return baseEmbed({ title, description, color, fields, footer });
}
