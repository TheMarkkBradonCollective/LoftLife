/**
 * Official Trust & Safety age status: MINOR, 18+ and 21+.
 *
 * The classification is always derived here from the private date of birth on
 * the verified account. No route accepts a client-supplied age status, and the
 * same function feeds venue authorization so the badge and the permission can
 * never disagree.
 *
 * MINOR (#FACC15) is the default and covers under-18s, unverified accounts,
 * pending/rejected requests, and expired or revoked verification.
 */
import { db, now } from './db.mjs';
import {
  AGE_MINOR,
  AGE_RULES,
  ageAccess,
  ageBadge,
  ageInYears,
  deriveAgeStatus,
  maskDateOfBirth,
  normalizeAgeRating,
} from '../shared/age-status.mjs';
import { forbidden } from './errors.mjs';

const rowFor = (userId) =>
  db
    .prepare(
      `SELECT status, date_of_birth, age_expires_at, age_revoked_at
       FROM player_verifications WHERE user_id = ?`
    )
    .get(userId);

/** Effective verification state, folding expiry and revocation in. */
export function effectiveVerificationStatus(row, at = now()) {
  if (!row) return 'unverified';
  if (row.age_revoked_at) return 'revoked';
  if (row.status === 'verified' && row.age_expires_at && Number(row.age_expires_at) <= at) {
    return 'expired';
  }
  return String(row.status ?? 'unverified');
}

/**
 * The authoritative age status. `status` is one of minor / 18+ / 21+ and is
 * the only value any client may display.
 */
export function ageStatusFor(userId, at = now()) {
  const row = rowFor(userId);
  const verificationStatus = effectiveVerificationStatus(row, at);
  const status = deriveAgeStatus(
    {
      verificationStatus: row?.status === 'verified' ? 'verified' : verificationStatus,
      dateOfBirth: row?.date_of_birth ?? null,
      expiresAt: row?.age_expires_at ?? null,
      revokedAt: row?.age_revoked_at ?? null,
    },
    at
  );
  const badge = ageBadge(status);
  const access = ageAccess(status);
  const years = ageInYears(row?.date_of_birth, at);
  return {
    ...badge,
    ...access,
    verificationStatus,
    verified: status !== AGE_MINOR,
    ageYears: status === AGE_MINOR ? null : years,
    expiresAt: row?.age_expires_at ? Number(row.age_expires_at) : null,
    revokedAt: row?.age_revoked_at ? Number(row.age_revoked_at) : null,
    dateOfBirth: maskDateOfBirth(row?.date_of_birth),
    /** Never expose the private date, even to its owner. */
    hasDateOfBirth: Boolean(row?.date_of_birth),
  };
}

/** The only age shape that may be attached to another player. */
export function publicAgeStatusFor(userId) {
  return ageBadge(ageStatusFor(userId).status);
}

/** Add the public badge to a serialized player without leaking anything else. */
export function withPublicAge(player) {
  if (!player) return player;
  const id = player.userId ?? player.id ?? player.user_id;
  if (!id) return player;
  return { ...player, age: publicAgeStatusFor(id) };
}

/** Server-side gate used before any age-rated venue or event. */
export function assertAgeAccess(userId, rating) {
  const normalized = normalizeAgeRating(rating);
  if (normalized === 'all') return;
  const age = ageStatusFor(userId);
  const allowed = normalized === '21+' ? age.canAccess21 : age.canAccess18;
  if (!allowed) {
    throw forbidden(
      normalized === '21+'
        ? 'This venue is 21+. Only age-verified 21+ accounts may enter.'
        : 'This venue is 18+. Age verification is required before entry.',
      { ageStatus: age.status, requiredRating: normalized }
    );
  }
}

/** Age status plus the rules staff need when reviewing a request. */
export function ageReviewFor(userId) {
  const row = rowFor(userId);
  const at = now();
  return {
    ageStatus: ageStatusFor(userId, at),
    dateOfBirth: row?.date_of_birth ?? null,
    ageYears: ageInYears(row?.date_of_birth, at),
    expiresAt: row?.age_expires_at ? Number(row.age_expires_at) : null,
    revokedAt: row?.age_revoked_at ? Number(row.age_revoked_at) : null,
    policy: {
      minAge: AGE_RULES.minAge,
      adultAge: AGE_RULES.adultAge,
      verificationTtlMs: AGE_RULES.verificationTtlMs,
    },
  };
}
