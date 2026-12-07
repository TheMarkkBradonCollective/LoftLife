/**
 * Environment parsing for the LoftLife Discord gateway.
 *
 * Everything the gateway needs is read once here, so the rest of the service
 * never touches `process.env` directly. Optional features degrade to "off"
 * rather than crashing the bot, and the bot refuses to start when a secret it
 * cannot work without is missing.
 */

export const DEFAULT_NAMES = Object.freeze({
  createChannel: '➕ Create a Room',
  voiceCategory: 'voice-lounges',
  memberRole: 'LoftLife | Member',
  logChannel: 'audit-log',
  supportChannel: 'support-tickets',
  reportsChannel: 'reports',
});

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function trim(value, fallback) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || fallback;
}

/**
 * Validate and normalize configuration.
 * Throws for missing required values; never logs or returns secrets elsewhere.
 */
export function loadConfig(env = process.env) {
  const required = ['DISCORD_BOT_TOKEN', 'GUILD_ID', 'CONTROL_SECRET'];
  const missing = required.filter((key) => !trim(env[key], ''));
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }

  const port = Number(env.PORT || 8788);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('PORT must be a valid TCP port number.');
  }

  const apiUrl = trim(env.LOFTLIFE_API_URL, '');
  const apiSecret = trim(env.LOFTLIFE_API_SECRET, '');

  return {
    token: env.DISCORD_BOT_TOKEN.trim(),
    guildId: String(env.GUILD_ID).trim(),
    controlSecret: String(env.CONTROL_SECRET).trim(),
    clientId: trim(env.DISCORD_CLIENT_ID, ''),
    port,
    names: {
      createChannel: trim(env.CREATE_VOICE_CHANNEL_NAME, DEFAULT_NAMES.createChannel),
      voiceCategory: trim(env.VOICE_CATEGORY_NAME, DEFAULT_NAMES.voiceCategory),
      memberRole: trim(env.MEMBER_ROLE_NAME, DEFAULT_NAMES.memberRole),
      logChannel: trim(env.MOD_LOG_CHANNEL_NAME, DEFAULT_NAMES.logChannel),
      supportChannel: trim(env.SUPPORT_CHANNEL_NAME, DEFAULT_NAMES.supportChannel),
      reportsChannel: trim(env.REPORTS_CHANNEL_NAME, DEFAULT_NAMES.reportsChannel),
    },
    // Account linking needs both halves; without them /link-account reports
    // that linking is unavailable instead of failing mysteriously.
    accountLinking: {
      enabled: Boolean(apiUrl && apiSecret),
      apiUrl: apiUrl.replace(/\/+$/, ''),
      apiSecret,
    },
    roleSync: {
      // Platform staff roles -> Discord roles. Founder is opt-in so a platform
      // database error can never silently mint a Discord Founder.
      staff: bool(env.LINK_SYNC_STAFF_ROLES, true),
      founder: bool(env.LINK_SYNC_FOUNDER_ROLE, false),
      retries: Math.max(0, Math.min(5, Number(env.ROLE_SYNC_RETRIES || 2))),
    },
    // Approved announcements only; the platform owns approval.
    announcements: {
      enabled: bool(env.ANNOUNCEMENTS_ENABLED, true),
      pollSeconds: Math.max(60, Number(env.ANNOUNCEMENT_POLL_SECONDS || 300)),
      batchLimit: Math.max(1, Math.min(10, Number(env.ANNOUNCEMENT_BATCH || 5))),
    },
    // Support tickets and member reports.
    tickets: {
      enabled: bool(env.TICKETS_ENABLED, true),
      maxOpenPerUser: Math.max(1, Math.min(5, Number(env.TICKET_MAX_OPEN || 2))),
      staffMemberLimit: Math.max(1, Math.min(40, Number(env.TICKET_STAFF_LIMIT || 20))),
      transcriptLimit: Math.max(500, Math.min(10000, Number(env.TICKET_TRANSCRIPT_CHARS || 3800))),
    },
    // Join-to-Create lifecycle safeguards.
    rooms: {
      emptySweepMs: Math.max(60_000, Number(env.ROOM_SWEEP_SECONDS || 600) * 1000),
      userLimit: Math.max(0, Math.min(99, Number(env.ROOM_DEFAULT_LIMIT || 0))),
      categoryName: trim(env.VOICE_CATEGORY_NAME, DEFAULT_NAMES.voiceCategory),
    },
    // The official server only.
    allowedGuildIds: [String(env.GUILD_ID).trim()],
  };
}

/** True when the secret is long enough for HMAC use. */
export function isStrongSecret(secret) {
  return typeof secret === 'string' && secret.length >= 32;
}
