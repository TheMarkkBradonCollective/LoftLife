/**
 * Support tickets and member reports: the domain model, not the Discord calls.
 *
 * A ticket is a private thread in `#support-tickets` (reports use `#reports`).
 * The thread is the conversation history; the record here is the durable index
 * the platform stores, so status, assignment and staff notes survive restarts
 * and are visible to staff without exposing them to the player.
 *
 * Rules enforced here:
 * - Only players and staff can open tickets; every ticket belongs to exactly
 *   one Discord user and one LoftLife account (resolved by the platform).
 * - Status moves open → assigned → pending → closed, and closed → open on
 *   reopen. Nothing else is accepted.
 * - A staff note is never posted into the player-visible thread; the gateway
 *   mirrors it to the staff audit log and the platform record.
 * - Ticket and report text is sanitised: no control characters, no mentions,
 *   bounded length.
 */

export const TICKET_CATEGORIES = Object.freeze([
  { value: 'account', label: 'Account', description: 'Login, linking, verification or recovery' },
  { value: 'character', label: 'Character', description: 'Avatar, wardrobe or character data' },
  { value: 'purchase', label: 'Purchase', description: 'Cubits, TG-Banking or a store purchase' },
  { value: 'building', label: 'Building access', description: 'Suite, city or collaborator building rights' },
  { value: 'technical', label: 'Technical', description: 'Installation, performance or connection' },
  { value: 'bug', label: 'Bug report', description: 'Something in the game is broken' },
]);

export const REPORT_CATEGORIES = Object.freeze([
  { value: 'harassment', label: 'Harassment', description: 'Targeted abuse or threats' },
  { value: 'spam', label: 'Spam', description: 'Advertising, flooding or scam links' },
  { value: 'cheating', label: 'Cheating', description: 'Exploits, duplication or unfair advantage' },
  { value: 'content', label: 'Inappropriate content', description: 'Offensive or unsafe content' },
  { value: 'other', label: 'Something else', description: 'Anything that does not fit the list' },
]);

export const TICKET_STATUSES = Object.freeze(['open', 'assigned', 'pending', 'closed']);
const ALLOWED_TRANSITIONS = Object.freeze({
  open: ['assigned', 'pending', 'closed'],
  assigned: ['open', 'pending', 'closed'],
  pending: ['open', 'assigned', 'closed'],
  closed: ['open'],
});

const CATEGORY_VALUES = new Set([
  ...TICKET_CATEGORIES.map((entry) => entry.value),
  ...REPORT_CATEGORIES.map((entry) => entry.value),
]);

export function isTicketCategory(value) {
  return CATEGORY_VALUES.has(String(value ?? '').trim().toLowerCase());
}

export function categoryLabel(value) {
  const found = [...TICKET_CATEGORIES, ...REPORT_CATEGORIES].find(
    (entry) => entry.value === String(value ?? '').trim().toLowerCase()
  );
  return found?.label ?? 'Support';
}

/** Strip control characters and mentions, collapse whitespace, cap length. */
export function sanitizeTicketText(value, max = 900) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/@(everyone|here)/gi, 'at-$1')
    .replace(/<@[!&]?\d+>/g, 'member')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Ticket ids are readable, sortable and collision-resistant enough for one guild. */
export function ticketId(sequence, now = Date.now()) {
  const stamp = new Date(now).toISOString().slice(2, 10).replace(/-/g, '');
  return `LL-${stamp}-${String(sequence).padStart(4, '0')}`;
}

/** Thread name: compact, unique and recognisable in the channel list. */
export function ticketThreadName({ id, category, handle }) {
  const who = sanitizeTicketText(handle, 24).replace(/\s+/g, '-').toLowerCase() || 'player';
  return `${id.split('-').at(-1)}-${category}-${who}`.slice(0, 100);
}

export function canTransition(from, to) {
  return Boolean(ALLOWED_TRANSITIONS[String(from ?? '')]?.includes(String(to ?? '')));
}

/**
 * Apply a status change. Returns a new record or an error message, never a
 * partially updated one.
 */
export function applyStatus(record, status, { actorId = null, now = Date.now(), transcript = '' } = {}) {
  const next = String(status ?? '').trim().toLowerCase();
  if (!TICKET_STATUSES.includes(next)) return { error: `Unknown ticket status: ${status}` };
  if (!record) return { error: 'That ticket does not exist.' };
  if (record.status === next) return { error: `That ticket is already ${next}.` };
  if (!canTransition(record.status, next)) {
    return { error: `A ${record.status} ticket cannot become ${next}.` };
  }
  const updated = {
    ...record,
    status: next,
    updatedAt: now,
  };
  if (next === 'closed') {
    updated.closedAt = now;
    updated.closedBy = actorId;
    if (transcript) updated.transcript = String(transcript).slice(0, 3800);
  }
  if (next === 'open' || next === 'assigned') {
    updated.closedAt = null;
  }
  if (next === 'assigned' && actorId) updated.assigneeId = actorId;
  return { record: updated };
}

/** A staff note is staff-only; cap it and keep the author for accountability. */
export function createNote({ ticketId: id, authorId, body, now = Date.now() }) {
  const text = sanitizeTicketText(body, 1000);
  if (text.length < 2) return { error: 'A note needs at least two characters.' };
  return {
    note: {
      id: `${id}-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ticketId: id,
      authorId,
      body: text,
      createdAt: now,
    },
  };
}

/**
 * Who may see and act on a ticket. The opener and staff only; a report adds the
 * moderation tiers instead of support.
 */
export function ticketVisibility({ kind = 'support', openerId }) {
  return {
    openerId,
    staffTiers: kind === 'report' ? ['moderation'] : ['support'],
  };
}

/** Short status line for the pinned ticket embed. */
export function describeTicket(record) {
  if (!record) return 'No ticket record.';
  const lines = [
    `Ticket: **${record.id}**`,
    `Category: **${categoryLabel(record.category)}**`,
    `Status: **${record.status}**`,
  ];
  if (record.assigneeId) lines.push(`Assigned: <@${record.assigneeId}>`);
  lines.push(`Opened: <t:${Math.floor(Number(record.openedAt ?? 0) / 1000)}:R>`);
  if (record.closedAt) lines.push(`Closed: <t:${Math.floor(Number(record.closedAt) / 1000)}:R>`);
  return lines.join('\n');
}

/** Record shaped for `POST /api/discord/service/tickets`. */
export function platformTicket(record) {
  return {
    id: record.id,
    discordUserId: record.discordUserId,
    category: record.category === 'report' ? 'report' : record.category,
    subject: record.subject ?? '',
    status: record.status,
    assigneeDiscordId: record.assigneeId ?? null,
    threadId: record.threadId ?? '',
    channelId: record.channelId ?? '',
    transcript: record.transcript ?? '',
    openedAt: Number(record.openedAt ?? Date.now()),
    closedAt: record.closedAt ?? null,
  };
}

/** A report is a ticket with a report category, so records stay in one table. */
export function isReportCategory(category) {
  return REPORT_CATEGORIES.some((entry) => entry.value === String(category ?? ''));
}
