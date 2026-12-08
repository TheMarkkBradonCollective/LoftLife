/**
 * LoftLife identity and social reputation: AURA, PULSE, STREAKS, VERIFIED and
 * ACHIEVEMENTS.
 *
 * Everything here is server-authoritative. The client can read these values and
 * can describe how they are earned, but no route accepts a submitted score,
 * balance, connection total, verification flag or achievement award.
 *
 *   - AURA is earned by positive community contributions. Each signal has a
 *     per-UTC-day cap and an idempotency key, so replaying a request earns
 *     nothing extra.
 *   - PULSE is earned by real activity. The same action with the same ref
 *     inside the repeat window earns nothing, and every signal has a daily cap.
 *   - A lifetime connection is one unique player pair, recorded once and never
 *     removed. Removing a friendship or expiring a streak never lowers a
 *     lifetime total, and the same peer is never counted twice.
 *   - VERIFIED can only be set by staff holding `verify_players`, after a
 *     submitted request; every change is written to an append-only history.
 *   - Achievements are awarded when the server observes a real metric crossing
 *     a threshold. Award rows are unique per stage, so a re-evaluation is a
 *     no-op.
 */
import { db, newId, now, tx, audit } from './db.mjs';
import { badRequest, conflict, notFound } from './errors.mjs';
import {
  AGE_RULES,
  isValidDateOfBirth,
} from '../shared/age-status.mjs';
import { ageReviewFor, ageStatusFor, effectiveVerificationStatus } from './ageStatus.mjs';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_BY_ID,
  ACHIEVEMENT_STAGE_TOTAL,
  AURA_RULES,
  AURA_SIGNALS,
  AURA_SIGNAL_LIST,
  MEMBERSHIP_TIERS,
  PULSE_RULES,
  PULSE_SIGNALS,
  PULSE_SIGNAL_LIST,
  STREAK_RULES,
  VERIFICATION_RULES,
  VERIFICATION_STATE_META,
  achievementProgress,
  achievementStage,
  auraTier,
  pulseTier,
} from '../shared/identity.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC day key, so a day boundary is the same for every player. */
export function dayKey(at = now()) {
  return new Date(at).toISOString().slice(0, 10);
}

const pair = (a, b) => (a < b ? [a, b] : [b, a]);

const STAFF_ACCOUNT_ROLES = new Set([
  'admin',
  'staff',
  'founder',
  'director',
  'management',
  'administrator',
  'moderator',
  'support',
]);

function identityRow(userId) {
  return db
    .prepare(
      `SELECT user_id, aura, pulse, connections_lifetime, best_streak_days,
              membership_tier, membership_since, updated_at
       FROM player_identity WHERE user_id = ?`
    )
    .get(userId);
}

/** Create the identity row on first use; never touches a score. */
export function ensureIdentity(userId) {
  const existing = identityRow(userId);
  if (existing) return existing;
  const user = db.prepare('SELECT id, created_at FROM users WHERE id = ?').get(userId);
  if (!user) throw notFound('Player not found');
  const at = now();
  db.prepare(
    `INSERT INTO player_identity (user_id, membership_since, updated_at)
     VALUES (?, ?, ?) ON CONFLICT DO NOTHING`
  ).run(userId, Number(user.created_at ?? at), at);
  return identityRow(userId);
}

/* --------------------------------- AURA ---------------------------------- */

/**
 * Award AURA for a real server-observed event. Returns `{ awarded: false }`
 * when a cap, a replay or an unknown signal prevents the award; callers can
 * ignore the result because nothing they can send can force an award.
 */
export function recordAura(userId, kind, { ref = null, idempotencyKey = null } = {}) {
  const signal = AURA_SIGNALS[kind];
  if (!signal) throw badRequest(`Unknown AURA signal: ${kind}`);
  const identity = ensureIdentity(userId);

  if (idempotencyKey) {
    const prior = db.prepare('SELECT points FROM aura_events WHERE idempotency_key = ?').get(idempotencyKey);
    if (prior) return { awarded: false, reason: 'duplicate', aura: Number(identity.aura) };
  }

  const today = dayKey();
  const dayRows = db
    .prepare(
      'SELECT COUNT(*) AS n, COALESCE(SUM(points), 0) AS points FROM aura_events WHERE user_id = ? AND day_key = ?'
    )
    .get(userId, today);
  if (Number(dayRows.n) >= signal.dailyCap) {
    return { awarded: false, reason: 'signal_daily_cap', aura: Number(identity.aura) };
  }
  const remaining = AURA_RULES.dailyEarnCap - Number(dayRows.points ?? 0);
  if (remaining <= 0) {
    return { awarded: false, reason: 'daily_cap', aura: Number(identity.aura) };
  }
  const points = Math.min(signal.points, remaining, AURA_RULES.maxPointsPerEvent);
  const key = idempotencyKey ?? `aura:${userId}:${kind}:${ref ?? 'none'}:${newId('a')}`;
  try {
    db.prepare(
      `INSERT INTO aura_events (id, user_id, kind, points, ref, day_key, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(newId('aura'), userId, kind, points, ref, today, key, now());
  } catch {
    return { awarded: false, reason: 'duplicate', aura: Number(identity.aura) };
  }
  db.prepare('UPDATE player_identity SET aura = aura + ?, updated_at = ? WHERE user_id = ?').run(
    points,
    now(),
    userId
  );
  return { awarded: true, points, aura: Number(identity.aura) + points };
}

/* --------------------------------- PULSE --------------------------------- */

/** Award PULSE for a real, validated activity. */
export function recordPulse(userId, kind, ref = null) {
  const signal = PULSE_SIGNALS[kind];
  if (!signal) throw badRequest(`Unknown PULSE signal: ${kind}`);
  const identity = ensureIdentity(userId);
  const at = now();

  if (ref) {
    const recent = db
      .prepare(
        `SELECT 1 AS hit FROM pulse_events
         WHERE user_id = ? AND kind = ? AND ref = ? AND created_at > ? LIMIT 1`
      )
      .get(userId, kind, String(ref), at - PULSE_RULES.repeatWindowMs);
    if (recent) return { awarded: false, reason: 'repeat', pulse: Number(identity.pulse) };
  }

  const today = dayKey(at);
  const dayRows = db
    .prepare(
      'SELECT COUNT(*) AS n, COALESCE(SUM(points), 0) AS points FROM pulse_events WHERE user_id = ? AND day_key = ?'
    )
    .get(userId, today);
  if (Number(dayRows.n) >= signal.dailyCap) {
    return { awarded: false, reason: 'signal_daily_cap', pulse: Number(identity.pulse) };
  }
  const remaining = PULSE_RULES.dailyEarnCap - Number(dayRows.points ?? 0);
  if (remaining <= 0) return { awarded: false, reason: 'daily_cap', pulse: Number(identity.pulse) };
  const points = Math.min(signal.points, remaining);
  db.prepare(
    `INSERT INTO pulse_events (id, user_id, kind, points, ref, day_key, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId('pulse'),
    userId,
    kind,
    points,
    ref === null ? null : String(ref),
    today,
    `pulse:${userId}:${kind}:${ref ?? 'none'}:${newId('p')}`,
    at
  );
  db.prepare('UPDATE player_identity SET pulse = pulse + ?, updated_at = ? WHERE user_id = ?').run(
    points,
    at,
    userId
  );
  const result = { awarded: true, points, pulse: Number(identity.pulse) + points };
  syncAchievements(userId);
  return result;
}

/* -------------------------------- STREAKS -------------------------------- */

/** One unique, lifetime connection between two players. */
export function onConnection(userId, peerId) {
  if (!userId || !peerId || userId === peerId) return { connected: false };
  if (!STREAK_RULES.selfConnection && userId === peerId) return { connected: false };
  const at = now();
  const [a, b] = pair(userId, peerId);
  let created = false;

  tx(() => {
    ensureIdentity(userId);
    ensureIdentity(peerId);
    const forward = db
      .prepare(
        'INSERT INTO player_connections (user_id, peer_id, first_connected_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING'
      )
      .run(userId, peerId, at);
    db.prepare(
      'INSERT INTO player_connections (user_id, peer_id, first_connected_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING'
    ).run(peerId, userId, at);
    created = forward.changes > 0;

    const existing = db.prepare('SELECT id, started_at, best_days FROM streaks WHERE a = ? AND b = ?').get(a, b);
    if (existing) {
      const days = Math.max(1, Math.floor((at - Number(existing.started_at)) / DAY_MS) + 1);
      db.prepare(
        `UPDATE streaks SET status = 'active', last_interaction_at = ?, best_days = ?, updated_at = ? WHERE id = ?`
      ).run(at, Math.max(Number(existing.best_days), days), at, existing.id);
    } else {
      db.prepare(
        `INSERT INTO streaks (id, a, b, status, started_at, last_interaction_at, best_days, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, 1, ?)`
      ).run(newId('streak'), a, b, at, at, at);
    }

    if (created) {
      for (const id of [userId, peerId]) {
        db.prepare(
          'UPDATE player_identity SET connections_lifetime = connections_lifetime + 1, updated_at = ? WHERE user_id = ?'
        ).run(at, id);
      }
    }
  });

  if (created) {
    recordAura(userId, 'first_connection', {
      ref: peerId,
      idempotencyKey: `connection:${userId}:${peerId}`,
    });
    recordAura(peerId, 'first_connection', {
      ref: userId,
      idempotencyKey: `connection:${peerId}:${userId}`,
    });
    recordPulse(userId, 'connection', peerId);
    recordPulse(peerId, 'connection', userId);
  }
  syncAchievements(userId);
  syncAchievements(peerId);
  return { connected: true, created };
}

export function expireStreaks(userId) {
  const cutoff = now() - STREAK_RULES.activeWindowMs;
  db.prepare(
    `UPDATE streaks SET status = 'expired', updated_at = ?
     WHERE status = 'active' AND last_interaction_at < ? AND (a = ? OR b = ?)`
  ).run(now(), cutoff, userId, userId);
}

/** Active and expired connections, and the lifetime total. */
export function getStreaks(userId) {
  ensureIdentity(userId);
  expireStreaks(userId);
  const rows = db
    .prepare(
      `SELECT s.id, s.a, s.b, s.status, s.started_at, s.last_interaction_at, s.best_days,
              u.handle, p.display_name
       FROM streaks s
       JOIN users u ON u.id = CASE WHEN s.a = ? THEN s.b ELSE s.a END
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE s.a = ? OR s.b = ?`
    )
    .all(userId, userId, userId);

  const view = (row) => {
    const peerId = row.a === userId ? row.b : row.a;
    return {
      id: row.id,
      peerId,
      handle: row.handle,
      displayName: row.display_name ?? row.handle,
      status: row.status,
      startedAt: Number(row.started_at),
      lastInteractionAt: Number(row.last_interaction_at),
      bestDays: Number(row.best_days),
      activeDays: Math.max(1, Math.floor((Number(row.last_interaction_at) - Number(row.started_at)) / DAY_MS) + 1),
    };
  };
  const all = rows.map(view);
  const active = all.filter((row) => row.status === 'active').sort((l, r) => r.lastInteractionAt - l.lastInteractionAt);
  const expired = all.filter((row) => row.status !== 'active').sort((l, r) => r.lastInteractionAt - l.lastInteractionAt);
  const identity = identityRow(userId);
  return {
    lifetime: Number(identity.connections_lifetime),
    activeCount: active.length,
    expiredCount: expired.length,
    totalTracked: all.length,
    bestDays: Math.max(Number(identity.best_streak_days), ...all.map((row) => row.bestDays), 0),
    active,
    expired: expired.slice(0, 12),
  };
}

/* ------------------------------ ACHIEVEMENTS ------------------------------ */

/** Real counters, read from the tables that own them. */
export function profileStats(userId) {
  const one = (sql, ...params) => Number(db.prepare(sql).get(...params)?.n ?? 0);
  const identity = ensureIdentity(userId);
  return {
    furniture: one(
      "SELECT COALESCE(SUM(qty), 0) AS n FROM inventory WHERE user_id = ? AND kind = 'furniture'",
      userId
    ),
    clothing: one(
      "SELECT COALESCE(SUM(qty), 0) AS n FROM inventory WHERE user_id = ? AND kind = 'clothing'",
      userId
    ),
    friends: one(
      `SELECT COUNT(*) AS n FROM friendships
       WHERE status = 'accepted' AND (a = ? OR b = ?)`,
      userId,
      userId
    ),
    connections: Number(identity.connections_lifetime),
    messages: one('SELECT COUNT(*) AS n FROM chat_messages WHERE user_id = ?', userId),
    worlds: one('SELECT COUNT(*) AS n FROM worlds WHERE owner_id = ?', userId),
    builds: one("SELECT COUNT(*) AS n FROM pulse_events WHERE user_id = ? AND kind = 'build'", userId),
    purchases: one("SELECT COUNT(*) AS n FROM ledger WHERE user_id = ? AND reason LIKE 'purchase:%' AND status = 'completed'", userId),
    aura: Number(identity.aura),
    pulse: Number(identity.pulse),
    bestStreak: Math.max(
      Number(identity.best_streak_days),
      Number(db.prepare('SELECT COALESCE(MAX(best_days), 0) AS n FROM streaks WHERE a = ? OR b = ?').get(userId, userId)?.n ?? 0)
    ),
    verified: verificationFor(userId).status === 'verified' ? 1 : 0,
  };
}

/**
 * Award every achievement stage the player's real metrics have reached.
 * Idempotent: an existing stage is never written twice.
 */
export function syncAchievements(userId) {
  ensureIdentity(userId);
  const stats = profileStats(userId);
  const at = now();
  const awarded = [];
  for (const achievement of ACHIEVEMENTS) {
    const stage = achievementStage(achievement, stats[achievement.metric] ?? 0);
    if (stage <= 0) continue;
    for (let index = 1; index <= stage; index += 1) {
      const exists = db
        .prepare('SELECT 1 AS hit FROM achievement_awards WHERE user_id = ? AND achievement_id = ? AND stage = ?')
        .get(userId, achievement.id, index);
      if (exists) continue;
      db.prepare(
        `INSERT INTO achievement_awards (id, user_id, achievement_id, stage, label, awarded_at)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`
      ).run(newId('ach'), userId, achievement.id, index, achievement.stages[index - 1] ?? '', at);
      awarded.push({
        id: achievement.id,
        name: achievement.name,
        stage: index,
        label: achievement.stages[index - 1] ?? '',
        awardedAt: at,
      });
    }
  }
  for (const entry of awarded) {
    recordAura(userId, 'achievement', {
      ref: `${entry.id}:${entry.stage}`,
      idempotencyKey: `achievement:${userId}:${entry.id}:${entry.stage}`,
    });
  }
  return awarded;
}

function achievementList(userId, stats) {
  const awards = db
    .prepare(
      'SELECT achievement_id, stage, label, awarded_at FROM achievement_awards WHERE user_id = ? ORDER BY awarded_at DESC'
    )
    .all(userId);
  const latest = new Map();
  for (const award of awards) {
    if (!latest.has(award.achievement_id)) latest.set(award.achievement_id, Number(award.stage));
  }
  return ACHIEVEMENTS.map((achievement) => {
    const progress = achievementProgress(achievement, stats[achievement.metric] ?? 0);
    return { ...progress, awardedStage: latest.get(achievement.id) ?? 0 };
  });
}

/* -------------------------------- VERIFIED ------------------------------- */

export function verificationFor(userId) {
  const row = db
    .prepare(
      `SELECT status, statement, requested_at, reviewed_at, reviewed_by, note, updated_at,
              date_of_birth, age_expires_at, age_revoked_at
       FROM player_verifications WHERE user_id = ?`
    )
    .get(userId);
  const status = effectiveVerificationStatus(row);
  const meta = VERIFICATION_STATE_META[status] ?? VERIFICATION_STATE_META.unverified;
  return {
    status,
    label: meta.label,
    description: meta.description,
    statement: row?.statement ?? '',
    requestedAt: row?.requested_at ? Number(row.requested_at) : null,
    reviewedAt: row?.reviewed_at ? Number(row.reviewed_at) : null,
    reviewedBy: row?.reviewed_by ?? null,
    note: row?.note ?? '',
    verified: status === 'verified',
    expiresAt: row?.age_expires_at ? Number(row.age_expires_at) : null,
    age: ageStatusFor(userId),
    canRequest:
      status === 'unverified' ||
      status === 'expired' ||
      status === 'revoked' ||
      (status === 'rejected' && now() - Number(row?.requested_at ?? 0) >= VERIFICATION_RULES.cooldownMs),
    nextRequestAt:
      status === 'rejected' && row?.requested_at
        ? Number(row.requested_at) + VERIFICATION_RULES.cooldownMs
        : null,
  };
}

export function requestVerification(userId, body = {}) {
  ensureIdentity(userId);
  const statement = String(body.statement ?? '')
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim()
    .slice(0, VERIFICATION_RULES.maxStatementLength);
  if (statement.length < VERIFICATION_RULES.minStatementLength) {
    throw badRequest(
      `Describe how staff can verify you in at least ${VERIFICATION_RULES.minStatementLength} characters`
    );
  }
  const dateOfBirth = String(body.dateOfBirth ?? '').trim();
  if (!isValidDateOfBirth(dateOfBirth)) {
    throw badRequest('Enter a real date of birth in YYYY-MM-DD form');
  }
  const current = verificationFor(userId);
  if (current.status === 'verified') throw conflict('Your account is already verified');
  if (current.status === 'pending') throw conflict('Your verification request is already under review');
  if (!current.canRequest) {
    throw conflict('A new verification request is not available yet', { availableAt: current.nextRequestAt });
  }
  const at = now();
  db.prepare(
    `INSERT INTO player_verifications (user_id, status, statement, requested_at, reviewed_at, reviewed_by, note, updated_at, date_of_birth)
     VALUES (?, 'pending', ?, ?, NULL, NULL, '', ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       status = 'pending', statement = excluded.statement, requested_at = excluded.requested_at,
       reviewed_at = NULL, reviewed_by = NULL, note = '', updated_at = excluded.updated_at,
       date_of_birth = excluded.date_of_birth, age_expires_at = NULL, age_revoked_at = NULL`
  ).run(userId, statement, at, at, dateOfBirth);
  db.prepare(
    'INSERT INTO verification_events (id, user_id, actor_id, action, note, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(newId('ver'), userId, userId, 'requested', '', at);
  audit(userId, 'identity.verification.request', 'pending review');
  return verificationFor(userId);
}

/** Staff review. `decision` is 'verified' or 'rejected'. */
export function reviewVerification({ actorId, userId, decision, note = '' }) {
  if (!['verified', 'rejected'].includes(decision)) {
    throw badRequest('Decision must be verified or rejected');
  }
  const row = db
    .prepare('SELECT status, date_of_birth, age_revoked_at FROM player_verifications WHERE user_id = ?')
    .get(userId);
  if (!row) throw notFound('That player has no verification request');
  if (row.status === 'verified' && decision === 'verified' && !row.age_revoked_at) {
    return verificationFor(userId);
  }
  if (decision === 'verified') {
    if (!isValidDateOfBirth(row.date_of_birth)) {
      throw conflict('That request has no valid date of birth to verify');
    }
  } else if (row.status !== 'pending') {
    throw conflict('That verification request is not awaiting review');
  }
  const cleanNote = String(note ?? '').trim().slice(0, 280);
  const at = now();
  db.prepare(
    `UPDATE player_verifications
     SET status = ?, reviewed_at = ?, reviewed_by = ?, note = ?, updated_at = ?,
         age_expires_at = ?, age_revoked_at = NULL
     WHERE user_id = ?`
  ).run(decision, at, actorId ?? null, cleanNote, at, decision === 'verified' ? at + AGE_RULES.verificationTtlMs : null, userId);
  db.prepare(
    'INSERT INTO verification_events (id, user_id, actor_id, action, note, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(newId('ver'), userId, actorId ?? null, decision, cleanNote, at);
  audit(actorId, `identity.verification.${decision}`, `${userId} · ${cleanNote}`.slice(0, 400));
  if (decision === 'verified') {
    recordAura(userId, 'verified_identity', {
      ref: userId,
      idempotencyKey: `verified:${userId}`,
    });
    syncAchievements(userId);
  }
  return verificationFor(userId);
}

/**
 * Revoke a previously verified account. Adult access ends immediately and the
 * account returns to MINOR; the history keeps the reason and the reviewer.
 */
export function revokeVerification({ actorId, userId, note = '' }) {
  const row = db
    .prepare('SELECT status, age_revoked_at FROM player_verifications WHERE user_id = ?')
    .get(userId);
  if (!row) throw notFound('That player has no verification record');
  if (row.age_revoked_at) return verificationFor(userId);
  const cleanNote = String(note ?? '').trim().slice(0, 280) || 'Verification revoked by staff';
  const at = now();
  db.prepare(
    `UPDATE player_verifications
     SET status = 'unverified', reviewed_at = ?, reviewed_by = ?, note = ?, updated_at = ?,
         age_expires_at = NULL, age_revoked_at = ?
     WHERE user_id = ?`
  ).run(at, actorId ?? null, cleanNote, at, at, userId);
  db.prepare(
    'INSERT INTO verification_events (id, user_id, actor_id, action, note, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(newId('ver'), userId, actorId ?? null, 'revoked', cleanNote, at);
  audit(actorId, 'identity.verification.revoked', `${userId} · ${cleanNote}`.slice(0, 400));
  return verificationFor(userId);
}

export function listVerificationQueue(status = 'pending') {
  const state = ['pending', 'verified', 'rejected', 'unverified'].includes(status) ? status : 'pending';
  return db
    .prepare(
      `SELECT v.user_id, v.status, v.statement, v.requested_at, v.reviewed_at, v.note,
              v.date_of_birth, v.age_expires_at, v.age_revoked_at,
              u.handle, p.display_name
       FROM player_verifications v
       JOIN users u ON u.id = v.user_id
       LEFT JOIN profiles p ON p.user_id = v.user_id
       WHERE v.status = ?
       ORDER BY v.requested_at DESC LIMIT 100`
    )
    .all(state)
    .map((row) => ({
      userId: row.user_id,
      handle: row.handle,
      displayName: row.display_name ?? row.handle,
      status: row.status,
      statement: row.statement,
      requestedAt: row.requested_at ? Number(row.requested_at) : null,
      reviewedAt: row.reviewed_at ? Number(row.reviewed_at) : null,
      note: row.note,
      // Staff-only review data: the private date of birth never reaches a
      // non-staff client, and the derived status is what everyone else sees.
      dateOfBirth: row.date_of_birth ?? null,
      age: ageReviewFor(row.user_id),
    }));
}

export function verificationHistory(userId) {
  return db
    .prepare(
      `SELECT e.action, e.note, e.created_at, e.actor_id, u.handle AS actor_handle
       FROM verification_events e
       LEFT JOIN users u ON u.id = e.actor_id
       WHERE e.user_id = ? ORDER BY e.created_at DESC LIMIT 50`
    )
    .all(userId)
    .map((row) => ({
      action: row.action,
      note: row.note,
      actorId: row.actor_id,
      actorHandle: row.actor_handle,
      createdAt: Number(row.created_at),
    }));
}

/* ------------------------------- membership ------------------------------ */

export function membershipFor(userId) {
  const identity = ensureIdentity(userId);
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  const published = Number(
    db.prepare('SELECT COUNT(*) AS n FROM worlds WHERE owner_id = ? AND published = 1').get(userId)?.n ?? 0
  );
  let tier = 'member';
  if (user?.role && STAFF_ACCOUNT_ROLES.has(String(user.role))) tier = 'staff';
  else if (published > 0) tier = 'city_creator';
  if (tier !== identity.membership_tier) {
    db.prepare('UPDATE player_identity SET membership_tier = ?, updated_at = ? WHERE user_id = ?').run(
      tier,
      now(),
      userId
    );
  }
  const meta = MEMBERSHIP_TIERS[tier] ?? MEMBERSHIP_TIERS.member;
  return {
    tier,
    label: meta.label,
    description: meta.description,
    since: Number(identity.membership_since),
  };
}

/* ------------------------------- dashboard ------------------------------- */

/**
 * The complete identity section of a profile: real counters, reputation
 * breakdowns, streak history, verification state and achievement progress.
 * No wallet or balance data is read here, so this module never depends on the
 * economy module.
 */
export function identityDashboard(userId) {
  ensureIdentity(userId);
  syncAchievements(userId);
  const identity = identityRow(userId);
  const stats = profileStats(userId);
  const streaks = getStreaks(userId);

  const auraRows = db
    .prepare('SELECT kind, COUNT(*) AS n, COALESCE(SUM(points), 0) AS points FROM aura_events WHERE user_id = ? GROUP BY kind')
    .all(userId);
  const auraByKind = new Map(auraRows.map((row) => [row.kind, row]));
  const auraBreakdown = AURA_SIGNAL_LIST.map((signal) => {
    const row = auraByKind.get(signal.id);
    return {
      ...signal,
      earned: Number(row?.points ?? 0),
      events: Number(row?.n ?? 0),
    };
  });

  const today = dayKey();
  const pulseRows = db
    .prepare('SELECT kind, COUNT(*) AS n, COALESCE(SUM(points), 0) AS points FROM pulse_events WHERE user_id = ? AND day_key = ? GROUP BY kind')
    .all(userId, today);
  const pulseByKind = new Map(pulseRows.map((row) => [row.kind, row]));
  const pulseBreakdown = PULSE_SIGNAL_LIST.map((signal) => ({
    ...signal,
    todayPoints: Number(pulseByKind.get(signal.id)?.points ?? 0),
    todayEvents: Number(pulseByKind.get(signal.id)?.n ?? 0),
  }));

  const achievements = achievementList(userId, stats);
  const unlockedStages = achievements.reduce((total, entry) => total + entry.awardedStage, 0);
  const recentAwards = db
    .prepare(
      `SELECT achievement_id, stage, label, awarded_at FROM achievement_awards
       WHERE user_id = ? ORDER BY awarded_at DESC LIMIT 6`
    )
    .all(userId)
    .map((row) => {
      const definition = ACHIEVEMENT_BY_ID[row.achievement_id];
      return {
        id: row.achievement_id,
        name: definition?.name ?? row.achievement_id,
        description: definition?.description ?? '',
        category: definition?.category ?? 'Milestone',
        stage: Number(row.stage),
        label: row.label,
        awardedAt: Number(row.awarded_at),
      };
    });

  const recentAura = db
    .prepare('SELECT kind, points, created_at FROM aura_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 5')
    .all(userId)
    .map((row) => ({
      kind: row.kind,
      label: AURA_SIGNALS[row.kind]?.label ?? row.kind,
      points: Number(row.points),
      createdAt: Number(row.created_at),
    }));

  return {
    aura: {
      value: Number(identity.aura),
      tier: auraTier(identity.aura).label,
      breakdown: auraBreakdown,
      recent: recentAura,
      rules: { dailyEarnCap: AURA_RULES.dailyEarnCap, selfAward: AURA_RULES.selfAward },
    },
    pulse: {
      value: Number(identity.pulse),
      tier: pulseTier(identity.pulse).label,
      today: pulseBreakdown.reduce((total, entry) => total + entry.todayPoints, 0),
      breakdown: pulseBreakdown,
      rules: { dailyEarnCap: PULSE_RULES.dailyEarnCap },
    },
    streaks,
    verified: verificationFor(userId),
    age: ageStatusFor(userId),
    verificationHistory: verificationHistory(userId),
    membership: membershipFor(userId),
    achievements: {
      total: ACHIEVEMENT_STAGE_TOTAL,
      unlocked: unlockedStages,
      definitions: ACHIEVEMENTS.length,
      progress: achievements,
      recent: recentAwards,
    },
    stats,
  };
}
