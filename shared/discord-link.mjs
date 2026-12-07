/**
 * Discord account-linking rules shared by the Cloudflare Worker and the Node
 * API server.
 *
 * One LoftLife account ↔ one Discord account. A short-lived, single-use code
 * proves the person controls both: it is created from an authenticated
 * LoftLife session and redeemed by the Discord bot, which calls the platform
 * with a signed service request. Codes are stored only as SHA-256 digests.
 */

export const LINK_CODE_TTL_MS = 10 * 60 * 1000;
export const LINK_CODE_LENGTH = 8;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
export const DISCORD_ID_RE = /^\d{15,25}$/;

/** Uppercase, strip separators, validate the alphabet. */
export function normalizeLinkCode(value) {
  const code = String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (code.length !== LINK_CODE_LENGTH) return null;
  for (const char of code) if (!ALPHABET.includes(char)) return null;
  return code;
}

/** Human-friendly display form, e.g. `K7QF-2M9P`. */
export function formatLinkCode(code) {
  const normalized = normalizeLinkCode(code);
  if (!normalized) return '';
  return `${normalized.slice(0, 4)}-${normalized.slice(4)}`;
}

/** Cryptographically random code with unbiased alphabet selection. */
export function generateLinkCode(cryptoImpl = globalThis.crypto) {
  const limit = 256 - (256 % ALPHABET.length);
  let code = '';
  while (code.length < LINK_CODE_LENGTH) {
    const bytes = new Uint8Array(LINK_CODE_LENGTH * 2);
    cryptoImpl.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= limit) continue;
      code += ALPHABET[byte % ALPHABET.length];
      if (code.length === LINK_CODE_LENGTH) break;
    }
  }
  return code;
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function digest(algorithm, data) {
  const cryptoImpl = globalThis.crypto;
  return cryptoImpl.subtle.digest(algorithm, new TextEncoder().encode(data));
}

export async function hashLinkCode(code) {
  const normalized = normalizeLinkCode(code) ?? String(code ?? '').toUpperCase();
  return toHex(await digest('SHA-256', `loftlife-discord-link:${normalized}`));
}

export async function hmacHex(secret, message) {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return toHex(signature);
}

/** Constant-time string comparison that does not leak length via early exit. */
export function constantTimeEqual(left, right) {
  const a = String(left ?? '');
  const b = String(right ?? '');
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    diff |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }
  return diff === 0;
}

export function timestampFresh(timestamp, now = Date.now(), windowMs = 60_000) {
  const value = Number(timestamp);
  if (!Number.isFinite(value)) return false;
  return Math.abs(now - value) <= windowMs;
}

/**
 * Verify the bot's HMAC service request.
 * Signature covers `<timestamp>.<raw body>` (or `<method> <path>` for GET).
 */
export async function verifyServiceSignature({ secret, timestamp, signature, body, now = Date.now() }) {
  if (!secret) return { ok: false, reason: 'unconfigured' };
  if (!timestampFresh(timestamp, now)) return { ok: false, reason: 'stale' };
  if (!signature) return { ok: false, reason: 'missing' };
  const expected = await hmacHex(secret, `${timestamp}.${body ?? ''}`);
  if (!constantTimeEqual(expected, signature)) return { ok: false, reason: 'bad_signature' };
  return { ok: true };
}

export function sanitizeDiscordUsername(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 64);
}

/**
 * Shape returned by every link endpoint.
 *
 * The backend is the source of truth for every authorization fact here:
 * `staffRole` comes from the platform staff table, `seniorModerator` from its
 * recorded department scope, `player` from the live account, and
 * `cityCreator` from approved city ownership. Discord roles never feed back
 * into these values.
 *
 * @param {{linked?: boolean, handle?: string|null, displayName?: string|null, discordUserId?: string|null, discordUsername?: string|null, linkedAt?: number|null, staffRole?: string|null, seniorModerator?: boolean, player?: boolean, cityCreator?: boolean, suspendedUntil?: number|null}} [input]
 */
export function linkView(input = {}) {
  const {
    linked,
    handle = null,
    displayName = null,
    discordUserId = null,
    discordUsername = null,
    linkedAt = 0,
    staffRole = null,
    seniorModerator = false,
    player = false,
    cityCreator = false,
    suspendedUntil = 0,
  } = input;
  if (!linked) return { linked: false };
  return {
    linked: true,
    handle: handle ?? null,
    displayName: displayName ?? null,
    discordUserId: discordUserId ?? null,
    discordUsername: discordUsername ?? null,
    linkedAt: Number(linkedAt ?? 0) || null,
    staffRole: staffRole ?? null,
    seniorModerator: Boolean(seniorModerator),
    player: Boolean(player),
    cityCreator: Boolean(cityCreator),
    suspendedUntil: Number(suspendedUntil ?? 0) || 0,
  };
}
