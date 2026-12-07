/**
 * LoftLife platform client.
 *
 * The gateway never reads the platform database. Account links, membership
 * state and platform staff tier come from the authenticated platform API:
 *
 *   POST /api/discord/service/verify    { code, discordUserId, discordUsername }
 *   POST /api/discord/service/unlink    { discordUserId }
 *   POST /api/discord/service/audit     { discordUserId, events: [...] }
 *   GET  /api/discord/service/lookup?discordUserId=...
 *
 * Requests are HMAC-SHA256 signed over `<timestamp>.<body>` with a shared
 * service secret. The secret never leaves the two services.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export class PlatformError extends Error {
  constructor(message, { status = 0, code = 'platform_error' } = {}) {
    super(message);
    this.name = 'PlatformError';
    this.status = status;
    this.code = code;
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

export function createPlatformClient({ baseUrl, secret, timeoutMs = 8000, logger } = {}) {
  const enabled = Boolean(baseUrl && secret);

  async function request(method, path, body) {
    if (!enabled) {
      throw new PlatformError('LoftLife account linking is not configured on this gateway.', {
        code: 'unconfigured',
      });
    }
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
      logger?.warn('LoftLife platform request failed', { path, error: error?.message });
      throw new PlatformError('Could not reach LoftLife. Try again shortly.', { code: 'unreachable' });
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
      });
    }
    return data ?? {};
  }

  return {
    enabled,
    verifyLink: ({ code, discordUserId, discordUsername }) =>
      request('POST', '/api/discord/service/verify', { code, discordUserId, discordUsername }),
    unlink: ({ discordUserId }) =>
      request('POST', '/api/discord/service/unlink', { discordUserId }),
    lookup: ({ discordUserId }) =>
      request(
        'GET',
        `/api/discord/service/lookup?discordUserId=${encodeURIComponent(discordUserId)}`
      ),
    /** Append role-sync events to the platform audit trail (best effort). */
    recordAudit: ({ discordUserId, events }) =>
      request('POST', '/api/discord/service/audit', { discordUserId, events }),
  };
}

/**
 * Map a platform staff role onto the canonical Discord tier name.
 *
 * The platform keeps its own six staff roles; Discord has a wider hierarchy.
 * A platform moderator flagged as senior maps to Head Moderator, and platform
 * support maps to the Support Team tier. Nothing here grants authority the
 * platform has not already recorded.
 */
export function discordRoleForPlatformStaff(staffRole, { seniorModerator = false } = {}) {
  switch (String(staffRole ?? '').toLowerCase()) {
    case 'founder':
      return 'Founder';
    case 'director':
      return 'Directors';
    case 'management':
      return 'Management';
    case 'administrator':
    case 'admin':
      return 'Administrators';
    case 'head_moderator':
    case 'head-moderator':
      return 'Head Moderator';
    case 'moderator':
      return seniorModerator ? 'Head Moderator' : 'Moderator';
    case 'support_team':
    case 'support-team':
    case 'support':
      return 'Support Team';
    default:
      return null;
  }
}
