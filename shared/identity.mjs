/**
 * LoftLife identity and social reputation rules, shared by the server, the
 * edge and the client.
 *
 * Every number a player sees on their profile is produced by these rules on the
 * server. The client may render them and may describe how they are earned, but
 * it can never submit a balance, a score, a connection total, a verification
 * flag or an achievement award.
 *
 *   AURA       social reputation, purple  #A78BFA
 *   PULSE      activity and engagement, blue  #38BDF8
 *   STREAKS    connections between players, pink  #EC4899
 *   VERIFIED   identity authenticity, green  #22C55E
 *   ACHIEVEMENTS  milestones, yellow  #FACC15
 */

/* ------------------------------- colour ---------------------------------- */

export const IDENTITY_COLORS = Object.freeze({
  aura: '#A78BFA',
  pulse: '#38BDF8',
  streaks: '#EC4899',
  verified: '#22C55E',
  achievements: '#FACC15',
});

/* --------------------------------- AURA ----------------------------------- */

/**
 * AURA signals. Each is a real server-side event; `points` is what one event
 * is worth and `dailyCap` is the number of settled events per UTC day that can
 * earn anything at all. `once` signals can only ever settle once per account
 * (or once per peer where stated).
 */
export const AURA_SIGNALS = Object.freeze({
  profile_complete: {
    id: 'profile_complete',
    label: 'Complete your profile',
    description: 'Display name, biography and a saved character.',
    points: 5,
    dailyCap: 1,
    once: true,
  },
  first_connection: {
    id: 'first_connection',
    label: 'Make a connection',
    description: 'Accepted connections with distinct players.',
    points: 3,
    dailyCap: 5,
    once: false,
    perPeer: true,
  },
  achievement: {
    id: 'achievement',
    label: 'Unlock an achievement',
    description: 'Every achievement stage you unlock adds reputation.',
    points: 2,
    dailyCap: 10,
    once: false,
  },
  community_host: {
    id: 'community_host',
    label: 'Host a public space',
    description: 'Your world is published and visited by other players.',
    points: 4,
    dailyCap: 3,
    once: false,
  },
  verified_identity: {
    id: 'verified_identity',
    label: 'Verified identity',
    description: 'A completed identity verification reviewed by LoftLife staff.',
    points: 15,
    dailyCap: 1,
    once: true,
  },
});

export const AURA_SIGNAL_LIST = Object.freeze(
  Object.values(AURA_SIGNALS).map((signal) => Object.freeze({ ...signal }))
);

/** Anti-abuse limits enforced by the server, independent of the UI. */
export const AURA_RULES = Object.freeze({
  dailyEarnCap: 60,
  maxPointsPerEvent: 15,
  /** A player can never award themselves reputation. */
  selfAward: false,
  /** Events are recorded with an idempotency key and can never be replayed. */
  idempotent: true,
});

/** AURA tiers used for the profile card label. */
export const AURA_TIERS = Object.freeze([
  { min: 0, label: 'Newcomer' },
  { min: 25, label: 'Acquaintance' },
  { min: 75, label: 'Known Face' },
  { min: 175, label: 'Local' },
  { min: 400, label: 'Community Pillar' },
  { min: 800, label: 'City Icon' },
]);

export function auraTier(value) {
  const score = Math.max(0, Math.trunc(Number(value) || 0));
  let tier = AURA_TIERS[0];
  for (const entry of AURA_TIERS) if (score >= entry.min) tier = entry;
  return tier;
}

/* --------------------------------- PULSE ---------------------------------- */

/**
 * PULSE signals. Meaningful activity only: each action is worth its points at
 * most `dailyCap` times per UTC day, and repeated identical actions within the
 * window are deduplicated by the ref so no action can be farmed.
 */
export const PULSE_SIGNALS = Object.freeze({
  message: {
    id: 'message',
    label: 'Talk with the city',
    description: 'Messages sent in city, world, party or direct chat.',
    points: 1,
    dailyCap: 10,
  },
  build: {
    id: 'build',
    label: 'Build and decorate',
    description: 'Validated build operations in your own spaces.',
    points: 2,
    dailyCap: 15,
  },
  purchase: {
    id: 'purchase',
    label: 'Take part in the economy',
    description: 'Completed purchases from LoftLife shops.',
    points: 3,
    dailyCap: 5,
  },
  connection: {
    id: 'connection',
    label: 'Meet someone new',
    description: 'A new accepted connection with another player.',
    points: 2,
    dailyCap: 5,
  },
  travel: {
    id: 'travel',
    label: 'Ride the city',
    description: 'LoftLine, bus and taxi journeys that complete.',
    points: 1,
    dailyCap: 8,
  },
});

export const PULSE_SIGNAL_LIST = Object.freeze(
  Object.values(PULSE_SIGNALS).map((signal) => Object.freeze({ ...signal }))
);

export const PULSE_RULES = Object.freeze({
  dailyEarnCap: 80,
  /** Same action + same ref inside this window earns nothing twice. */
  repeatWindowMs: 30 * 60 * 1000,
  selfAward: false,
  idempotent: true,
});

export const PULSE_TIERS = Object.freeze([
  { min: 0, label: 'Quiet' },
  { min: 50, label: 'Around' },
  { min: 150, label: 'Active' },
  { min: 350, label: 'Scene Regular' },
  { min: 750, label: 'Nightlife' },
  { min: 1500, label: 'Always On' },
]);

export function pulseTier(value) {
  const score = Math.max(0, Math.trunc(Number(value) || 0));
  let tier = PULSE_TIERS[0];
  for (const entry of PULSE_TIERS) if (score >= entry.min) tier = entry;
  return tier;
}

/* --------------------------------- STREAKS -------------------------------- */

/**
 * STREAKS tracks connections between players.
 *
 * The lifetime total is the number of unique players a player has connected
 * with. It is append-only: removing or expiring a connection never reduces it,
 * and the same player can never be counted twice. Active streaks are the pairs
 * that have interacted inside the window; expired ones stay as history.
 */
export const STREAK_RULES = Object.freeze({
  /** A streak stays active while the pair interacted inside this window. */
  activeWindowMs: 14 * 24 * 60 * 60 * 1000,
  /** Minimum days a connection must survive to count as a streak. */
  minDays: 1,
  /** A player can only create connections through real, accepted interactions. */
  selfConnection: false,
  /** Repeated one-way interactions never create another lifetime connection. */
  lifetimeUnique: true,
});

/* -------------------------------- VERIFIED -------------------------------- */

/**
 * VERIFIED is an identity-authenticity state, not a badge that can be bought
 * and not a reputation score. An account is verified only after it submits a
 * verification request and staff with the verification permission approve it.
 */
export const VERIFICATION_STATES = Object.freeze([
  'unverified',
  'pending',
  'verified',
  'rejected',
]);

export const VERIFICATION_STATE_META = Object.freeze({
  unverified: {
    label: 'Not verified',
    description: 'No verification request has been submitted.',
  },
  pending: {
    label: 'Verification pending',
    description: 'A verification request is waiting for staff review.',
  },
  verified: {
    label: 'Verified',
    description: 'Identity verified by LoftLife staff.',
  },
  rejected: {
    label: 'Verification declined',
    description: 'The last verification request was declined. A new request can be submitted.',
  },
  expired: {
    label: 'Verification expired',
    description: 'Age verification has expired. The account is MINOR until it is reviewed again.',
  },
  revoked: {
    label: 'Verification revoked',
    description: 'Staff revoked the verification. The account is MINOR and adult access is closed.',
  },
});

export const VERIFICATION_RULES = Object.freeze({
  /** A statement is required so a reviewer has something to check. */
  minStatementLength: 20,
  maxStatementLength: 600,
  /** Purchasable: never. Reputation-earned: never. */
  purchasable: false,
  /** Only this permission may change a verification outcome. */
  permission: 'verify_players',
  cooldownMs: 24 * 60 * 60 * 1000,
});

/* ------------------------------- MEMBERSHIP ------------------------------- */

/** Membership status shown on the profile. Derived from real account state. */
export const MEMBERSHIP_TIERS = Object.freeze({
  member: { label: 'Member', description: 'A LoftLife resident account.' },
  city_creator: { label: 'City Creator', description: 'Approved creator of a published city space.' },
  staff: { label: 'Staff', description: 'A member of the LoftLife team.' },
});

/* ------------------------------- ACHIEVEMENTS ----------------------------- */

/**
 * Achievement definitions. `metric` names a counter the server computes from
 * real tables; `thresholds` are ascending stages. Progress is the raw metric,
 * the stage is the number of thresholds reached, and an award row is written
 * only when the server observes the metric crossing a threshold.
 */
export const ACHIEVEMENTS = Object.freeze([
  {
    id: 'welcome_home',
    name: 'Welcome Home',
    description: 'Own your first piece of furniture.',
    category: 'Housing',
    metric: 'furniture',
    thresholds: [1],
    stages: ['Moved in'],
  },
  {
    id: 'collector',
    name: 'Collector',
    description: 'Build a furniture collection across your spaces.',
    category: 'Housing',
    metric: 'furniture',
    thresholds: [10, 50, 200],
    stages: ['Curator', 'Collector', 'Archivist'],
  },
  {
    id: 'social_butterfly',
    name: 'Social Butterfly',
    description: 'Establish lifetime connections with other players.',
    category: 'Social',
    metric: 'connections',
    thresholds: [1, 5, 25, 100],
    stages: ['Hello', 'Connected', 'Well Known', 'Everywhere'],
  },
  {
    id: 'pulse_runner',
    name: 'Pulse Runner',
    description: 'Build up PULSE through real activity around the city.',
    category: 'Activity',
    metric: 'pulse',
    thresholds: [50, 250, 1000],
    stages: ['Warming Up', 'In Motion', 'Nightlife'],
  },
  {
    id: 'aura_rising',
    name: 'Aura Rising',
    description: 'Earn AURA through positive community contributions.',
    category: 'Reputation',
    metric: 'aura',
    thresholds: [25, 100, 400],
    stages: ['Noticed', 'Respected', 'Community Pillar'],
  },
  {
    id: 'streaker',
    name: 'Streaker',
    description: 'Keep a connection active over several days.',
    category: 'Social',
    metric: 'bestStreak',
    thresholds: [7, 30],
    stages: ['Seven Days', 'A Month Strong'],
  },
  {
    id: 'host',
    name: 'Host',
    description: 'Publish a world or city space for other players.',
    category: 'Creative',
    metric: 'worlds',
    thresholds: [1, 3],
    stages: ['Open House', 'Landlord'],
  },
  {
    id: 'builder',
    name: 'Builder',
    description: 'Place, move and edit furniture in your spaces.',
    category: 'Creative',
    metric: 'builds',
    thresholds: [25, 250],
    stages: ['Handy', 'Master Builder'],
  },
  {
    id: 'chatterbox',
    name: 'Chatterbox',
    description: 'Take part in the conversation across LoftLife chat.',
    category: 'Social',
    metric: 'messages',
    thresholds: [25, 500],
    stages: ['Chatty', 'Voice of the City'],
  },
  {
    id: 'shopper',
    name: 'Shopper',
    description: 'Buy from LoftLife shops with Yuanzi and Tongbao.',
    category: 'Economy',
    metric: 'purchases',
    thresholds: [3, 25],
    stages: ['First Receipt', 'Regular'],
  },
  {
    id: 'verified_you',
    name: 'Verified You',
    description: 'Complete identity verification with LoftLife staff.',
    category: 'Identity',
    metric: 'verified',
    thresholds: [1],
    stages: ['Verified'],
  },
]);

export const ACHIEVEMENT_BY_ID = Object.freeze(
  Object.fromEntries(ACHIEVEMENTS.map((entry) => [entry.id, Object.freeze(entry)]))
);

export const ACHIEVEMENT_METRICS = Object.freeze([
  'furniture',
  'connections',
  'pulse',
  'aura',
  'bestStreak',
  'worlds',
  'builds',
  'messages',
  'purchases',
  'verified',
]);

/** The stage reached for a metric value: 0 = not started. */
export function achievementStage(achievement, value) {
  const metric = Math.max(0, Math.trunc(Number(value) || 0));
  let stage = 0;
  for (const threshold of achievement.thresholds) if (metric >= threshold) stage += 1;
  return stage;
}

/** Progress detail for one achievement at a metric value. */
export function achievementProgress(achievement, value) {
  const metric = Math.max(0, Math.trunc(Number(value) || 0));
  const stage = achievementStage(achievement, metric);
  const next = achievement.thresholds[stage] ?? null;
  const previous = stage > 0 ? achievement.thresholds[stage - 1] : 0;
  return {
    id: achievement.id,
    name: achievement.name,
    description: achievement.description,
    category: achievement.category,
    stages: achievement.stages,
    thresholds: achievement.thresholds,
    value: metric,
    stage,
    maxStage: achievement.thresholds.length,
    next,
    label: stage > 0 ? achievement.stages[stage - 1] : null,
    progress: next === null ? 1 : Math.min(1, Math.max(0, (metric - previous) / (next - previous))),
  };
}

/** Total achievement stages in the shipped definition set. */
export const ACHIEVEMENT_STAGE_TOTAL = ACHIEVEMENTS.reduce(
  (total, entry) => total + entry.thresholds.length,
  0
);
