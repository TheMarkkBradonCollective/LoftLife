/**
 * Age status: the official Trust & Safety classification shown on every
 * player surface.
 *
 * The badge is a visual indicator only. It is derived here, server-side, from
 * a verified date of birth plus the current verification state — never from
 * anything the client sends. The same helpers drive venue authorization, so a
 * badge can never disagree with the access a player actually receives.
 *
 * MINOR  #FACC15  under 18, unverified, pending, rejected, expired or revoked
 * 18+    #F97316  verified and 18–20
 * 21+    #3B82F6  verified and 21 or older
 */

export const AGE_MINOR = 'minor';
export const AGE_18 = '18+';
export const AGE_21 = '21+';

/** Every classification, in escalating order. */
export const AGE_STATUSES = Object.freeze([AGE_MINOR, AGE_18, AGE_21]);

/** The official label, colour and access level for each status. */
export const AGE_STATUS_META = Object.freeze({
  [AGE_MINOR]: Object.freeze({
    id: AGE_MINOR,
    label: 'MINOR',
    color: '#FACC15',
    description: 'Under 18 or not age-verified. Standard (minor-level) access.',
    canAccess18: false,
    canAccess21: false,
  }),
  [AGE_18]: Object.freeze({
    id: AGE_18,
    label: '18+',
    color: '#F97316',
    description: 'Verified 18–20. Approved 18+ activities only.',
    canAccess18: true,
    canAccess21: false,
  }),
  [AGE_21]: Object.freeze({
    id: AGE_21,
    label: '21+',
    color: '#3B82F6',
    description: 'Verified 21 or older. Approved 18+ and 21+ environments.',
    canAccess18: true,
    canAccess21: true,
  }),
});

/** Venue/event ratings that may be attached to a world or listing. */
export const AGE_RATINGS = Object.freeze(['all', AGE_18, AGE_21]);

export const AGE_RULES = Object.freeze({
  minAge: 18,
  adultAge: 21,
  maxAge: 120,
  /** Verification lasts a year, then the account falls back to MINOR. */
  verificationTtlMs: 365 * 24 * 60 * 60 * 1000,
  minStatementLength: 20,
  maxStatementLength: 600,
  /** A rejected request may be retried after a day. */
  cooldownMs: 24 * 60 * 60 * 1000,
});

/** States that can never grant adult access, whatever the date of birth says. */
export const AGE_BLOCKING_VERIFICATION_STATES = Object.freeze([
  'unverified',
  'pending',
  'rejected',
  'expired',
  'revoked',
]);

/** Whole years between a date of birth and `at`, or null for an invalid date. */
export function ageInYears(dateOfBirth, at = Date.now()) {
  const value = String(dateOfBirth ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const born = new Date(Date.UTC(year, month - 1, day));
  if (
    born.getUTCFullYear() !== year ||
    born.getUTCMonth() !== month - 1 ||
    born.getUTCDate() !== day
  ) {
    return null;
  }
  const then = born.getTime();
  if (then > at) return null;
  const nowDate = new Date(at);
  let age = nowDate.getUTCFullYear() - year;
  const beforeBirthday =
    nowDate.getUTCMonth() < month - 1 ||
    (nowDate.getUTCMonth() === month - 1 && nowDate.getUTCDate() < day);
  if (beforeBirthday) age -= 1;
  if (age < 0 || age > AGE_RULES.maxAge) return null;
  return age;
}

/** True for a date the server accepts as a real, past date of birth. */
export function isValidDateOfBirth(dateOfBirth, at = Date.now()) {
  return ageInYears(dateOfBirth, at) !== null;
}

/**
 * Derive the official age status. Verification must be `verified`, unexpired
 * and unrevoked; anything else is MINOR, which is the restrictive default.
 *
 * @param {{ verificationStatus?: string, dateOfBirth?: string|null, expiresAt?: number|null, revokedAt?: number|null, underage?: boolean }} input
 * @param {number} now
 */
export function deriveAgeStatus(input = {}, now = Date.now()) {
  const verificationStatus = String(input.verificationStatus ?? 'unverified');
  if (verificationStatus !== 'verified') return AGE_MINOR;
  if (input.revokedAt) return AGE_MINOR;
  if (input.expiresAt && Number(input.expiresAt) <= now) return AGE_MINOR;
  const age = ageInYears(input.dateOfBirth, now);
  if (age === null || age < AGE_RULES.minAge) return AGE_MINOR;
  return age >= AGE_RULES.adultAge ? AGE_21 : AGE_18;
}

/** The badge object a client may see. Never contains a date of birth. */
export function ageBadge(status) {
  const meta = AGE_STATUS_META[status] ?? AGE_STATUS_META[AGE_MINOR];
  return {
    status: meta.id,
    label: meta.label,
    color: meta.color,
    canAccess18: meta.canAccess18,
    canAccess21: meta.canAccess21,
  };
}

/** Access rules for a status; used by the server before any venue entry. */
export function ageAccess(status) {
  const meta = AGE_STATUS_META[status] ?? AGE_STATUS_META[AGE_MINOR];
  return {
    status: meta.id,
    canAccess18: meta.canAccess18,
    canAccess21: meta.canAccess21,
    ratings: AGE_RATINGS.filter((rating) => canAccessAgeRating(meta.id, rating)),
  };
}

/** Server-side gate: does this age status admit a venue with `rating`? */
export function canAccessAgeRating(status, rating) {
  const meta = AGE_STATUS_META[status] ?? AGE_STATUS_META[AGE_MINOR];
  if (!rating || rating === 'all') return true;
  if (rating === AGE_21) return meta.canAccess21;
  if (rating === AGE_18) return meta.canAccess18;
  return false;
}

/** Why a rating was refused, in player-facing words. */
export function ageRatingMessage(status, rating) {
  const meta = AGE_STATUS_META[status] ?? AGE_STATUS_META[AGE_MINOR];
  if (canAccessAgeRating(meta.id, rating)) return '';
  if (rating === AGE_21) {
    return meta.id === AGE_18
      ? 'This venue is 21+. Your verified age status (18+) does not admit 21+ venues.'
      : 'This venue is 21+. Only age-verified 21+ accounts may enter.';
  }
  return 'This venue is 18+. Age verification is required before entry.';
}

/** Normalise an authored rating; unknown values fall back to all-ages. */
export function normalizeAgeRating(rating) {
  const value = String(rating ?? '').trim().toLowerCase();
  if (value === '18+' || value === '18' || value === 'adult') return AGE_18;
  if (value === '21+' || value === '21') return AGE_21;
  return 'all';
}

/** A date of birth shown back to its owner, never to anyone else. */
export function maskDateOfBirth(dateOfBirth) {
  const value = String(dateOfBirth ?? '');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `••••-••-${value.slice(8)}` : '';
}
