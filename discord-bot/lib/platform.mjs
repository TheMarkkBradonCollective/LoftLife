/**
 * LoftLife platform client.
 *
 * The gateway never reads the platform database. Account links, membership
 * state, staff tier, ticket records and announcement approval all come from the
 * authenticated platform API:
 *
 *   POST /api/discord/service/verify              { code, discordUserId, discordUsername }
 *   POST /api/discord/service/unlink              { discordUserId }
 *   GET  /api/discord/service/lookup?discordUserId=…
 *   POST /api/discord/service/audit               { discordUserId, events }
 *   POST /api/discord/service/role-sync           { discordUserId, events }
 *   POST /api/discord/service/tickets             { ticket }
 *   GET  /api/discord/service/tickets?…
 *   POST /api/discord/service/tickets/note        { ticketId, authorDiscordId, body }
 *   POST /api/discord/service/tickets/close       { ticketId, closedByDiscordId, transcript }
 *   POST /api/discord/service/tickets/reopen      { ticketId }
 *   POST /api/discord/service/tickets/assign      { ticketId, assigneeDiscordId }
 *   POST /api/discord/service/announcements/claim { limit }
 *   POST /api/discord/service/announcements/result{ id, ok, messageId, error }
 *   GET  /api/discord/service/announcements?status=…
 *
 * Requests are HMAC-SHA256 signed over `<timestamp>.<body>` (or
 * `<METHOD> <path>` for GET) with a shared service secret. The secret never
 * leaves the two services, and nothing here logs a request body.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ROLE_TIERS, TIER_BY_KEY, PLATFORM_STAFF_TO_TIER } from './roles.mjs';

export class PlatformError extends Error {
  constructor(message, { status = 0, code = 'platform_error', retryable = false } = {}) {
    super(message);
    this.name = 'PlatformError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export function signatureFor(secret, timestamp, body) {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export function verifySignature({ secret, timestamp, body, signature }) {
  if (!secret || !timestamp || !signature) return false;
  const expected = signatureFor(secret, timestamp, body);
  const left = Buffer.from(expected, 'utf8');
  const right = Buffer.from(String(signature), 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Reject signed requests outside a short window (replay protection). */
export function timestampFresh(timestamp, now = Date.now(), windowMs = 60_000) {
  const value = Number(timestamp);
  if (!Number.isFinite(value)) return false;
  return Math.abs(now - value) <= windowMs;
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export function createPlatformClient({
  baseUrl,
  secret,
  timeoutMs = 8000,
  retries = 2,
  logger,
} = {}) {
  const enabled = Boolean(baseUrl && secret);

  async function once(method, path, body) {
    const text = body === undefined ? '' : JSON.stringify(body);
    const timestamp = String(Date.now());
    const headers = {
      accept: 'application/json',
      'x-loftlife-timestamp': timestamp,
      'x-loftlife-signature': signatureFor(secret, timestamp, text || `${method} ${path}`),
      'x-loftlife-service': 'loftlife-discord-gateway',
    };
    if (text) headers['content-type'] = 'application/json';

    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: text || undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new PlatformError('Could not reach LoftLife. Try again shortly.', {
        code: 'unreachable',
        retryable: true,
      });
    }

    const raw = await response.text();
    let data = null;
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      const message = data?.error || `LoftLife returned ${response.status}.`;
      throw new PlatformError(message, {
        status: response.status,
        code: data?.code || 'platform_error',
        retryable: RETRYABLE_STATUS.has(response.status),
      });
    }
    return data ?? {};
  }

  async function request(method, path, body) {
    if (!enabled) {
      throw new PlatformError('LoftLife account linking is not configured on this gateway.', {
        code: 'unconfigured',
      });
    }
    let attempt = 0;
    for (;;) {
      try {
        return await once(method, path, body);
      } catch (error) {
        const canRetry = error?.retryable && attempt < retries;
        if (!canRetry) throw error;
        attempt += 1;
        logger?.warn('Retrying LoftLife platform request', { path, attempt, code: error.code });
        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
      }
    }
  }

  return {
    enabled,
    verifyLink: ({ code, discordUserId, discordUsername }) =>
      request('POST', '/api/discord/service/verify', { code, discordUserId, discordUsername }),
    unlink: ({ discordUserId }) => request('POST', '/api/discord/service/unlink', { discordUserId }),
    lookup: ({ discordUserId }) =>
      request(
        'GET',
        `/api/discord/service/lookup?discordUserId=${encodeURIComponent(discordUserId)}`
      ),
    /** Append role-sync events to the platform audit trail (best effort). */
    recordAudit: ({ discordUserId, events }) =>
      request('POST', '/api/discord/service/audit', { discordUserId, events }),
    roleSync: ({ discordUserId, events }) =>
      request('POST', '/api/discord/service/role-sync', { discordUserId, events }),

    /* -------------------------------- tickets -------------------------------- */
    upsertTicket: ({ ticket }) => request('POST', '/api/discord/service/tickets', { ticket }),
    listTickets: ({ discordUserId, status, limit } = {}) => {
      const query = new URLSearchParams();
      if (discordUserId) query.set('discordUserId', String(discordUserId));
      if (status) query.set('status', String(status));
      if (limit) query.set('limit', String(limit));
      const suffix = query.toString();
      return request('GET', `/api/discord/service/tickets${suffix ? `?${suffix}` : ''}`);
    },
    addTicketNote: ({ ticketId, authorDiscordId, body }) =>
      request('POST', '/api/discord/service/tickets/note', { ticketId, authorDiscordId, body }),
    closeTicket: ({ ticketId, closedByDiscordId, transcript }) =>
      request('POST', '/api/discord/service/tickets/close', {
        ticketId,
        closedByDiscordId,
        transcript,
      }),
    reopenTicket: ({ ticketId }) =>
      request('POST', '/api/discord/service/tickets/reopen', { ticketId }),
    assignTicket: ({ ticketId, assigneeDiscordId }) =>
      request('POST', '/api/discord/service/tickets/assign', { ticketId, assigneeDiscordId }),

    /* ----------------------------- announcements ----------------------------- */
    claimAnnouncements: ({ limit = 5 } = {}) =>
      request('POST', '/api/discord/service/announcements/claim', { limit }),
    reportAnnouncement: ({ id, ok, messageId, error }) =>
      request('POST', '/api/discord/service/announcements/result', { id, ok, messageId, error }),
    listAnnouncements: ({ status, limit } = {}) => {
      const query = new URLSearchParams();
      if (status) query.set('status', String(status));
      if (limit) query.set('limit', String(limit));
      const suffix = query.toString();
      return request('GET', `/api/discord/service/announcements${suffix ? `?${suffix}` : ''}`);
    },
  };
}

/**
 * Map a platform staff role onto the canonical Discord role.
 *
 * The platform keeps six staff roles and the Discord hierarchy has the same
 * six, so the mapping is direct: founder → Founder, director → Director,
 * management → Management, administrator → Administrator, moderator →
 * Moderator, support → Support. A recorded senior-moderator department scope
 * does not invent a new Discord role; it stays a platform fact. Nothing here
 * grants authority the platform has not already recorded.
 */
export function discordRoleForPlatformStaff(staffRole) {
  const key = PLATFORM_STAFF_TO_TIER[String(staffRole ?? '').trim().toLowerCase()];
  if (!key) return null;
  return TIER_BY_KEY[key]?.name ?? null;
}

/** Canonical role names for a platform link payload, without any grants. */
export function roleNamesForPlatformStaff(staffRole) {
  const name = discordRoleForPlatformStaff(staffRole);
  return name ? [name] : [];
}

export { ROLE_TIERS };
