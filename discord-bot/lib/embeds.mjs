/**
 * Branded embed content.
 *
 * Every setup embed carries a hidden footer marker (`LoftLife Server Setup`),
 * so `/setup` edits its own message instead of reposting. User-facing helpers
 * here never include secrets, account identifiers beyond a member's own handle,
 * or links to private resources.
 */
import { ROLE_TIERS, describeHierarchy } from './roles.mjs';
import { TICKET_CATEGORIES, REPORT_CATEGORIES, categoryLabel } from './support.mjs';

export const BRAND = Object.freeze({
  color: 0xff4fa3,
  accent: 0xa5a5ef,
  info: 0x63b0ef,
  warning: 0xf0b24a,
  danger: 0xd9534f,
  success: 0x69b06a,
  footer: 'LoftLife',
});

export const EMBED_MARKER = 'LoftLife Server Setup';

export function baseEmbed({ title, description, color = BRAND.color, fields = [], footer } = {}) {
  return {
    title,
    description,
    color,
    fields,
    footer: { text: footer ?? BRAND.footer },
  };
}

export function markerFor(channelName, key) {
  return `${EMBED_MARKER} · ${channelName} · ${key}`;
}

export function actionEmbed({ title, description, color = BRAND.color, fields = [], footer } = {}) {
  return baseEmbed({ title, description, color, fields, footer: footer ?? BRAND.footer });
}

const channel = (key) => `#${channelLabel(key)}`;

function roleList() {
  return ROLE_TIERS.map((tier, index) => `${index + 1}. ${tier.name}`).join('\n');
}

const TICKET_LINES = TICKET_CATEGORIES.map(
  (entry) => `• **${entry.label}** — ${entry.description}`
).join('\n');
const REPORT_LINES = REPORT_CATEGORIES.map(
  (entry) => `• **${entry.label}** — ${entry.description}`
).join('\n');

/** Channel mentions by canonical name. */
function channelLabel(key) {
  switch (key) {
    case 'welcome':
      return 'welcome';
    case 'rules':
      return 'rules';
    case 'announcements':
      return 'announcements';
    case 'updates':
      return 'updates';
    case 'game-information':
    case 'gameInformation':
      return 'game-information';
    case 'general':
      return 'general';
    case 'introductions':
      return 'introductions';
    case 'media':
      return 'media';
    case 'suggestions':
      return 'suggestions';
    case 'questions':
      return 'questions';
    case 'game-news':
    case 'gameNews':
      return 'game-news';
    case 'building-updates':
    case 'buildingUpdates':
      return 'building-updates';
    case 'character-updates':
    case 'characterUpdates':
      return 'character-updates';
    case 'events':
      return 'events';
    case 'player-help':
    case 'playerHelp':
      return 'player-help';
    case 'creator-announcements':
    case 'creatorAnnouncements':
      return 'creator-announcements';
    case 'creator-discussion':
    case 'creatorDiscussion':
      return 'creator-discussion';
    case 'asset-updates':
    case 'assetUpdates':
      return 'asset-updates';
    case 'creator-support':
    case 'creatorSupport':
      return 'creator-support';
    case 'support-tickets':
    case 'supportTickets':
      return 'support-tickets';
    case 'bug-reports':
    case 'bugReports':
      return 'bug-reports';
    case 'account-help':
    case 'accountHelp':
      return 'account-help';
    case 'technical-support':
    case 'technicalSupport':
      return 'technical-support';
    case 'staff-announcements':
    case 'staffAnnouncements':
      return 'staff-announcements';
    case 'staff-chat':
    case 'staffChat':
      return 'staff-chat';
    case 'moderation':
      return 'moderation';
    case 'reports':
      return 'reports';
    case 'staff-resources':
    case 'staffResources':
      return 'staff-resources';
    case 'audit-log':
    case 'auditLog':
      return 'audit-log';
    case 'development-updates':
    case 'developmentUpdates':
      return 'development-updates';
    case 'testing':
      return 'testing';
    case 'release-notes':
    case 'releaseNotes':
      return 'release-notes';
    case 'known-issues':
    case 'knownIssues':
      return 'known-issues';
    case 'voice-rooms':
    case 'voiceRooms':
      return 'voice-rooms';
    default:
      return String(key);
  }
}

/** Guides posted (and then edited in place) by `/setup`. */
export function setupEmbeds() {
  return [
    {
      channel: 'welcome',
      key: 'welcome',
      embed: baseEmbed({
        title: 'Welcome to LoftLife',
        description:
          'LoftLife is a living 3D social world. This server is the official community hub: news, ' +
          'events, player help and the people building the city.\n\n' +
          '**Start here**\n' +
          `• Read ${channel('rules')} and say hello in ${channel('introductions')}\n` +
          `• Link your game account with \`/link-account\` — see ${channel('account-help')}\n` +
          `• Need help? Open a private ticket with \`/support\`\n` +
          `• Browse releases in ${channel('release-notes')} and ${channel('updates')}`,
        color: BRAND.color,
        fields: [
          { name: 'Game', value: 'Play at loftlife — accounts, cities and multiplayer', inline: true },
          { name: 'Discord is optional', value: 'In-game social features never require this server', inline: true },
        ],
      }),
    },
    {
      channel: 'rules',
      key: 'rules',
      embed: baseEmbed({
        title: 'Community rules',
        description: [
          '**1. Be decent.** No harassment, hate speech, threats or targeted abuse.',
          '**2. Keep it safe.** No doxxing, sexual content involving minors, or dangerous links.',
          '**3. No spam.** No advertising, flooding, scam links or unsolicited DMs.',
          '**4. Play fair.** Exploits, duplication and cheating ruin the world for everyone.',
          '**5. Respect privacy.** Do not post another player’s private information or account details.',
          '**6. Use the right place.** Account problems belong in a private ticket, not public chat.',
          '**7. Follow staff direction.** Moderators act on these rules; appeals go to a ticket.',
        ].join('\n'),
        color: BRAND.warning,
        fields: [
          {
            name: 'Enforcement',
            value: 'Warnings, timeouts, kicks and bans are recorded in the staff audit log. A Discord action never changes your game account on its own.',
          },
        ],
      }),
    },
    {
      channel: 'game-information',
      key: 'game-information',
      embed: baseEmbed({
        title: 'How LoftLife works',
        description:
          'Accounts, characters, suites, cities, building rights and the economy are owned by the ' +
          'LoftLife platform — not by Discord. Discord roles show your community standing and open ' +
          'the right channels; they never grant or remove in-game permissions.',
        color: BRAND.info,
        fields: [
          { name: 'Official role hierarchy', value: roleList() },
          {
            name: 'Account linking',
            value:
              'Generate a one-time code in LoftLife → Settings → Account → Discord, then run ' +
              '`/link-account`. `/verify` shows your status; `/unlink-account` disconnects.',
          },
          {
            name: 'Support',
            value: `\`/support\` opens a private ticket. Bug reports belong in ${channel('bug-reports')}; the community can help in ${channel('questions')} and ${channel('player-help')}.`,
          },
        ],
      }),
    },
    {
      channel: 'account-help',
      key: 'account-linking',
      embed: baseEmbed({
        title: 'Link and verify your LoftLife account',
        description:
          'Linking proves that this Discord account and your LoftLife account belong to the same ' +
          'person. It is optional, and it is the only way to receive your community role.',
        color: BRAND.accent,
        fields: [
          {
            name: 'How to link',
            value:
              '1. Sign in to LoftLife.\n2. Open **Settings → Account → Discord → Get link code**.\n' +
              '3. Run `/link-account` here with that code.\nThe code is single use and expires in 10 minutes.',
          },
          {
            name: 'Verify, reconnect, disconnect',
            value:
              '`/verify` shows your connection status and re-applies your role.\n' +
              '`/unlink-account` disconnects; you can reconnect later with a fresh code.',
          },
          {
            name: 'Privacy',
            value:
              'We store the Discord user ID and link timestamp only. No Discord password, no access token in this server, and never your game credentials.',
          },
        ],
      }),
    },
    {
      channel: 'questions',
      key: 'support',
      embed: baseEmbed({
        title: 'Getting help',
        description: `The community can help with gameplay in ${channel('questions')} and ${channel('player-help')}. Private account, purchase and character issues belong in a ticket.`,
        color: BRAND.info,
        fields: [
          { name: 'Open a ticket', value: '`/support` — private to you and authorized staff' },
          { name: 'Report a player', value: '`/report` — private to you and the moderation team' },
          { name: 'Ticket categories', value: TICKET_LINES },
          { name: 'Reports', value: REPORT_LINES },
        ],
      }),
    },
    {
      channel: 'staff-resources',
      key: 'staff-guide',
      staffOnly: true,
      embed: baseEmbed({
        title: 'Staff guide',
        description:
          'Staff access comes from your LoftLife role. Discord permissions are a convenience, ' +
          'never the authority: the gateway re-checks your role and the capability on every command.',
        color: BRAND.accent,
        fields: [
          {
            name: 'Hierarchy',
            value: describeHierarchy(),
          },
          {
            name: 'Where things happen',
            value: `${channel('moderation')} · ${channel('reports')} · ${channel('support-tickets')} · ${channel('staff-chat')} · ${channel('audit-log')}`,
          },
          {
            name: 'Moderation records',
            value:
              'Every warning, timeout, kick and ban is posted to the audit log. Discord actions never ' +
              'become an in-game punishment automatically — validate in the platform console first.',
          },
          {
            name: 'Tickets',
            value:
              '`/ticket assign|note|close|reopen|status` inside a ticket thread. Staff notes are ' +
              'mirrored to the audit log, never into the player-visible thread.',
          },
        ],
      }),
    },
  ];
}

export function welcomeDirectMessage(guildName) {
  return baseEmbed({
    title: `Welcome to ${guildName}`,
    description:
      'Thanks for joining the official LoftLife community.\n\n' +
      `• Read ${channel('rules')} and introduce yourself in ${channel('introductions')}\n` +
      '• Link your account with `/link-account` using a code from LoftLife → Settings → Account → Discord\n' +
      '• Open a private ticket at any time with `/support`',
    color: BRAND.color,
    footer: BRAND.footer,
  });
}

export function roomPanel(roomName, ownerId) {
  return baseEmbed({
    title: roomName,
    description: `Temporary room for <@${ownerId}>. Use the buttons or \`/room\` to rename, limit, lock or delete it.`,
    color: BRAND.accent,
    footer: 'LoftLife temporary room',
  });
}

/** Starter message for a support ticket thread. */
export function ticketEmbed(record) {
  return baseEmbed({
    title: `${categoryLabel(record.category)} · ${record.id}`,
    description: record.subject
      ? `**${record.subject}**\n\n${record.details ?? ''}`.trim()
      : record.details ?? 'No details provided.',
    color: BRAND.info,
    fields: [
      { name: 'Opened by', value: `<@${record.discordUserId}>`, inline: true },
      { name: 'Status', value: record.status, inline: true },
      { name: 'Category', value: categoryLabel(record.category), inline: true },
    ],
    footer: 'LoftLife support · staff only beyond this point',
  });
}

export function ticketAssignedEmbed(record, staffId) {
  return baseEmbed({
    title: 'Ticket assigned',
    description: `<@${staffId}> is handling this ticket.`,
    color: BRAND.accent,
    footer: `LoftLife support · ${record.id}`,
  });
}

export function ticketClosedEmbed(record, staffId) {
  return baseEmbed({
    title: 'Ticket closed',
    description: `Closed by <@${staffId}>. Ask staff to reopen it, or open a new ticket with \`/support\`.`,
    color: BRAND.success,
    footer: `LoftLife support · ${record.id}`,
  });
}

export function ticketReopenedEmbed(record, staffId) {
  return baseEmbed({
    title: 'Ticket reopened',
    description: `Reopened by <@${staffId}>.`,
    color: BRAND.warning,
    footer: `LoftLife support · ${record.id}`,
  });
}

/** Starter message for a private member report. */
export function reportEmbed(record) {
  return baseEmbed({
    title: `Report · ${record.id}`,
    description: record.subject ? `**${record.subject}**\n\n${record.details ?? ''}` : record.details ?? '',
    color: BRAND.danger,
    fields: [
      { name: 'Reported by', value: `<@${record.discordUserId}>`, inline: true },
      { name: 'Category', value: categoryLabel(record.category), inline: true },
      { name: 'Status', value: record.status, inline: true },
    ],
        footer: 'LoftLife moderation · private',
  });
}

/** Buttons for ticket controls. */
export const TICKET_BUTTONS = Object.freeze({
  assign: 'loftlife:ticket:assign',
  close: 'loftlife:ticket:close',
  reopen: 'loftlife:ticket:reopen',
  note: 'loftlife:ticket:note',
  reportClose: 'loftlife:report:close',
});
