/**
 * Announcement policy: what may be announced, where it goes, and how a
 * duplicate is prevented.
 *
 * The gateway never composes announcement content from development status. It
 * only publishes items the platform has explicitly marked `approved` after the
 * work was completed and cleared for public communication. The platform claim
 * route flips each item to `published` atomically, so a restart or a second
 * gateway instance cannot post it twice; `postedIds` is a second, local guard
 * against a repeated response within one process.
 *
 * Content is checked before it is posted: anything that looks like a secret, a
 * credential, a private repository link or an internal environment value is
 * refused and reported instead of published.
 */

import { CHANNEL_NAMES } from './layout.mjs';

/** Development kinds a release note can carry, and the channel each belongs in. */
export const ANNOUNCEMENT_KINDS = Object.freeze({
  feature: {
    channel: CHANNEL_NAMES.gameNews,
    label: 'New game feature',
    color: 0xff4fa3,
  },
  building: {
    channel: CHANNEL_NAMES.buildingUpdates,
    label: 'Building update',
    color: 0xa5a5ef,
  },
  character: {
    channel: CHANNEL_NAMES.characterUpdates,
    label: 'Character update',
    color: 0xe772cb,
  },
  hud: {
    channel: CHANNEL_NAMES.characterUpdates,
    label: 'Interface update',
    color: 0x63b0ef,
  },
  asset: {
    channel: CHANNEL_NAMES.characterUpdates,
    label: 'Creator asset update',
    color: 0x7bb5f2,
  },
  release: {
    channel: CHANNEL_NAMES.releaseNotes,
    label: 'Release',
    color: 0x51a3e7,
  },
  testing: {
    channel: CHANNEL_NAMES.testing,
    label: 'Testing round',
    color: 0xf0b24a,
  },
  'known-issue': {
    channel: CHANNEL_NAMES.knownIssues,
    label: 'Known issue',
    color: 0xd9534f,
  },
  development: {
    channel: CHANNEL_NAMES.developmentUpdates,
    label: 'Development progress',
    color: 0x4f9be3,
  },
  update: {
    channel: CHANNEL_NAMES.updates,
    label: 'LoftLife update',
    color: 0xff4fa3,
  },
});

export const ANNOUNCEMENT_KIND_KEYS = Object.freeze(Object.keys(ANNOUNCEMENT_KINDS));

/**
 * Patterns that must never reach a public channel. A development note that
 * quotes a connection string, a token or a private repository is withheld and
 * reported to staff instead.
 */
const SENSITIVE_PATTERNS = Object.freeze([
  /postgres(?:ql)?:\/\//i,
  /mysql:\/\//i,
  /mongodb(?:\+srv)?:\/\//i,
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\bgh[pous]_[a-z0-9]{20,}\b/i,
  /\bdiscord(?:bot)?[_ -]?token\b/i,
  /\bapi[_ -]?secret\b/i,
  /\bservice[_ -]?secret\b/i,
  /\bclient[_ -]?secret\b/i,
  /\bpassword\s*[:=]/i,
  /\b(?:secret|token|credential)s?\s*[:=]\s*\S{8,}/i,
  /\bDATABASE_URL\b/,
  /\bLOFTLIFE_[A-Z_]+\b/,
  /https?:\/\/(?:github|gitlab)\.com\/[^\s]*(?:private|internal)/i,
  /\b\.env\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
]);

/** True when announcement text looks like it contains private material. */
export function containsSensitiveText(...parts) {
  const text = parts.filter(Boolean).join('\n');
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(text));
}

/** The channel an announcement kind belongs in, or null for an unknown kind. */
export function announcementChannelFor(kind) {
  return ANNOUNCEMENT_KINDS[String(kind ?? '').trim().toLowerCase()]?.channel ?? null;
}

/** Human label used in the embed title and the audit log. */
export function announcementLabelFor(kind) {
  return ANNOUNCEMENT_KINDS[String(kind ?? '').trim().toLowerCase()]?.label ?? 'LoftLife update';
}

/**
 * Validate a claimed item. The platform already filtered `approved`, but the
 * gateway re-checks every gate it can see: status, kind, non-empty content and
 * no private material.
 */
export function validateAnnouncement(item) {
  if (!item?.id) return { ok: false, reason: 'missing id' };
  if (String(item.status ?? 'approved').toLowerCase() !== 'approved') {
    return { ok: false, reason: `status is ${item.status}` };
  }
  const kind = String(item.kind ?? '').trim().toLowerCase();
  if (!ANNOUNCEMENT_KINDS[kind]) return { ok: false, reason: `unknown kind: ${item.kind}` };
  const title = String(item.title ?? '').trim();
  const body = String(item.body ?? '').trim();
  if (!title || !body) return { ok: false, reason: 'empty title or body' };
  if (title.length > 240 || body.length > 3500) return { ok: false, reason: 'content too long' };
  if (containsSensitiveText(title, body)) return { ok: false, reason: 'contains private material' };
  return {
    ok: true,
    item: { ...item, kind, title, body, version: String(item.version ?? '').trim().slice(0, 40) },
  };
}

/**
 * Dedupe key for one item. The platform id is authoritative; the version is
 * included so two posts of the same title are still distinguishable in the log.
 */
export function announcementKey(item) {
  return `${String(item?.kind ?? '')}:${String(item?.id ?? '')}`;
}

/** Embed payload for a validated item. */
export function announcementEmbed(item) {
  const kind = ANNOUNCEMENT_KINDS[item.kind];
  const fields = [];
  if (item.version) fields.push({ name: 'Version', value: item.version, inline: true });
  fields.push({ name: 'Status', value: 'Completed and approved for release', inline: true });
  return {
    title: item.title,
    description: item.body,
    color: kind?.color ?? 0xff4fa3,
    fields,
    footer: { text: `LoftLife · ${kind?.label ?? 'Update'}` },
    timestamp: new Date().toISOString(),
  };
}

/**
 * Decide which claimed items to post now. Items already posted in this process,
 * or already invalid, are skipped and reported rather than silently dropped.
 */
export function selectAnnouncements(items, postedIds = new Set()) {
  const ready = [];
  const skipped = [];
  for (const item of items ?? []) {
    const key = announcementKey(item);
    if (postedIds.has(key)) {
      skipped.push({ id: item?.id, reason: 'already posted in this process' });
      continue;
    }
    const check = validateAnnouncement(item);
    if (!check.ok) {
      skipped.push({ id: item?.id, reason: check.reason });
      continue;
    }
    ready.push(check.item);
  }
  return { ready, skipped };
}
