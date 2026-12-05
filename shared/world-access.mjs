/**
 * Main-world (TheCity) access policy.
 *
 * LoftLife is temporarily a hotel-first experience: the city stays built and
 * preserved, but public access is closed behind a configuration flag. This
 * module is the single source of truth for who may enter it, and it is used by
 * the Node gateway, the Cloudflare Worker and the client. Hiding a button is
 * never the control — the gateway refuses the socket join and every travel
 * destination to the city is filtered out for ineligible players.
 *
 * Configuration (server-side only, never in the bundle):
 *
 *   LOFTLIFE_WORLD_ACCESS=open      reopens the city to everyone (future release)
 *   LOFTLIFE_WORLD_ACCESS=restricted  default: staff and beta testers only
 *   LOFTLIFE_BETA_TESTERS=alice,bob   comma-separated handles or emails
 *
 * Roles come from the account record (`users.role`); no individual user is
 * hardcoded in the client.
 */

/** Environment variable that reopens the world when set to `open`. */
export const WORLD_ACCESS_ENV = 'LOFTLIFE_WORLD_ACCESS';
/** Environment variable listing beta testers by handle or email. */
export const BETA_TESTERS_ENV = 'LOFTLIFE_BETA_TESTERS';

export const WORLD_ACCESS_MODES = Object.freeze(['restricted', 'open']);

/** Account roles that always keep staff access to the city. */
export const WORLD_STAFF_ROLES = Object.freeze([
  'admin',
  'staff',
  'founder',
  'director',
  'management',
  'administrator',
  'moderator',
  'support',
]);

/** Account roles used for closed-beta access. */
export const WORLD_BETA_ROLES = Object.freeze(['beta', 'betatester', 'beta_tester', 'tester']);

/** Public copy shown wherever the city would otherwise be entered. */
export const MAIN_WORLD_NOTICE = Object.freeze({
  status: 'under_development',
  eyebrow: 'TheCity',
  title: 'THE CITY IS UNDER DEVELOPMENT',
  message:
    "We're building something bigger. The city will return in a future LoftLife release.",
  hotelLabel: 'Grand Hotel Lobby',
  hotelHref: '#hotel',
});

/** Every travel destination that lives inside the public city. */
export const CITY_TRAVEL_LOCATIONS = Object.freeze([
  'world',
  'airport',
  'clothing_store',
]);

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {'restricted' | 'open'}
 */
export function worldAccessMode(env = process.env) {
  const raw = String(env?.[WORLD_ACCESS_ENV] ?? '')
    .trim()
    .toLowerCase();
  if (['open', 'live', 'public', 'enabled', '1', 'true', 'yes'].includes(raw)) return 'open';
  return 'restricted';
}

/**
 * Handles/emails allowed to test the city while it is under development.
 * @param {Record<string, string | undefined>} [env]
 * @returns {string[]}
 */
export function betaTesterList(env = process.env) {
  const raw = String(env?.[BETA_TESTERS_ENV] ?? '');
  const out = [];
  for (const entry of raw.split(',')) {
    const value = entry.trim().toLowerCase();
    if (value && !out.includes(value)) out.push(value);
  }
  return out;
}

/** @param {unknown} role */
function normalizeRole(role) {
  return String(role ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

/** @param {{ handle?: string | null, email?: string | null }} actor */
function onBetaAllowlist(actor, env) {
  const list = betaTesterList(env);
  if (list.length === 0) return false;
  const handle = String(actor?.handle ?? '').trim().toLowerCase();
  const email = String(actor?.email ?? '').trim().toLowerCase();
  return (handle !== '' && list.includes(handle)) || (email !== '' && list.includes(email));
}

/**
 * Resolve one actor's access to the main world.
 *
 * @param {{ role?: string | null, handle?: string | null, email?: string | null, isGuest?: boolean } | null | undefined} actor
 * @param {Record<string, string | undefined>} [env]
 * @returns {{
 *   status: 'under_development' | 'live',
 *   allowed: boolean,
 *   reason: 'flag_open' | 'staff' | 'beta_role' | 'beta_allowlist' | 'guest_restricted' | 'under_development',
 *   role: string,
 *   badge: string | null,
 *   title: string,
 *   message: string,
 * }}
 */
export function canEnterMainWorld(actor, env = process.env) {
  const mode = worldAccessMode(env);
  const role = normalizeRole(actor?.role);
  const base = {
    status: mode === 'open' ? 'live' : MAIN_WORLD_NOTICE.status,
    title: MAIN_WORLD_NOTICE.title,
    message: MAIN_WORLD_NOTICE.message,
    role: role || 'guest',
  };
  if (mode === 'open') {
    return { ...base, allowed: true, reason: 'flag_open', badge: null };
  }
  if (!actor || actor.isGuest) {
    return { ...base, allowed: false, reason: 'guest_restricted', badge: null };
  }
  if (WORLD_STAFF_ROLES.includes(role)) {
    return { ...base, allowed: true, reason: 'staff', badge: 'STAFF ACCESS' };
  }
  if (WORLD_BETA_ROLES.includes(role)) {
    return { ...base, allowed: true, reason: 'beta_role', badge: 'BETA ACCESS' };
  }
  if (onBetaAllowlist(actor, env)) {
    return { ...base, allowed: true, reason: 'beta_allowlist', badge: 'BETA ACCESS' };
  }
  return { ...base, allowed: false, reason: 'under_development', badge: null };
}

/**
 * Trimmed access record for the API/UI. Never includes another player's data.
 * @param {Parameters<typeof canEnterMainWorld>[0]} actor
 * @param {Record<string, string | undefined>} [env]
 */
export function worldAccessPayload(actor, env = process.env) {
  const access = canEnterMainWorld(actor, env);
  return {
    status: access.status,
    allowed: access.allowed,
    reason: access.reason,
    role: access.role,
    badge: access.badge,
    title: access.title,
    message: access.message,
    flag: worldAccessMode(env),
    notice: { ...MAIN_WORLD_NOTICE },
  };
}

/**
 * Message for a refused entry. Kept identical on the gateway and in the UI.
 * @param {ReturnType<typeof canEnterMainWorld>} access
 */
export function worldAccessDeniedMessage(access) {
  if (access?.status === 'under_development') return MAIN_WORLD_NOTICE.message;
  return 'You do not have access to TheCity right now.';
}

/**
 * A city travel destination is one that lands outside the hotel.
 * @param {{ kind?: string, location?: string } | null | undefined} destination
 */
export function isCityTravelDestination(destination) {
  if (!destination) return false;
  if (destination.kind !== 'city') return false;
  return CITY_TRAVEL_LOCATIONS.includes(String(destination.location ?? '').trim());
}

/** True for the raw city spawn place used by the realtime socket. */
export function isCityPlace(place) {
  return !place || place.kind === undefined || place.kind === 'city';
}
