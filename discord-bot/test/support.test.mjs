import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REPORT_CATEGORIES,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  applyStatus,
  canTransition,
  categoryLabel,
  createNote,
  describeTicket,
  isReportCategory,
  isTicketCategory,
  platformTicket,
  sanitizeTicketText,
  ticketId,
  ticketThreadName,
  ticketVisibility,
} from '../lib/support.mjs';

const base = {
  id: 'LL-261207-0001',
  kind: 'support',
  category: 'account',
  subject: 'Cannot link',
  discordUserId: '123456789012345678',
  status: 'open',
  assigneeId: null,
  threadId: '900',
  channelId: '800',
  openedAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  closedAt: null,
  transcript: '',
};

test('ticket categories cover the support workflow', () => {
  assert.deepEqual(
    TICKET_CATEGORIES.map((entry) => entry.value),
    ['account', 'character', 'purchase', 'building', 'technical', 'bug']
  );
  assert.deepEqual(
    REPORT_CATEGORIES.map((entry) => entry.value),
    ['harassment', 'spam', 'cheating', 'content', 'other']
  );
  for (const entry of [...TICKET_CATEGORIES, ...REPORT_CATEGORIES]) {
    assert.ok(entry.label && entry.description);
    assert.equal(isTicketCategory(entry.value), true);
  }
  assert.equal(isTicketCategory('nonsense'), false);
  assert.equal(isReportCategory('spam'), true);
  assert.equal(isReportCategory('account'), false);
  assert.equal(categoryLabel('purchase'), 'Purchase');
});

test('ticket text is sanitised: no mentions, no control characters', () => {
  const text = sanitizeTicketText('  hi @everyone <@123> \u0007 there  ', 100);
  assert.ok(!text.includes('@everyone'));
  assert.ok(!text.includes('<@123>'));
  assert.equal(text, 'hi at-everyone member there');
  assert.equal(sanitizeTicketText('x'.repeat(5000)).length, 900);
});

test('ticket ids and thread names are readable and bounded', () => {
  const id = ticketId(7, Date.UTC(2026, 11, 7));
  assert.match(id, /^LL-\d{6}-0007$/);
  const name = ticketThreadName({ id, category: 'account', handle: 'Test Player' });
  assert.match(name, /^0007-account-test-player$/);
  assert.ok(name.length <= 100);
});

test('only the documented status transitions are allowed', () => {
  assert.deepEqual(TICKET_STATUSES, ['open', 'assigned', 'pending', 'closed']);
  assert.equal(canTransition('open', 'assigned'), true);
  assert.equal(canTransition('open', 'closed'), true);
  assert.equal(canTransition('assigned', 'pending'), true);
  assert.equal(canTransition('closed', 'open'), true);
  assert.equal(canTransition('closed', 'assigned'), false);
  assert.equal(canTransition('open', 'open'), false);
});

test('status changes update the record atomically', () => {
  const assigned = applyStatus(base, 'assigned', { actorId: 'staff-1', now: 5 });
  assert.equal(assigned.record.status, 'assigned');
  assert.equal(assigned.record.assigneeId, 'staff-1');

  const closed = applyStatus(assigned.record, 'closed', { actorId: 'staff-1', now: 9, transcript: 'log' });
  assert.equal(closed.record.status, 'closed');
  assert.equal(closed.record.closedAt, 9);
  assert.equal(closed.record.transcript, 'log');

  const reopened = applyStatus(closed.record, 'open', { actorId: 'staff-2', now: 10 });
  assert.equal(reopened.record.status, 'open');
  assert.equal(reopened.record.closedAt, null);

  assert.ok(applyStatus(base, 'nonsense').error);
  assert.ok(applyStatus(null, 'closed').error);
  assert.ok(applyStatus(base, 'open').error, 'no-op transitions are refused');
  assert.ok(applyStatus(base, 'pending').error === undefined);
});

test('a closed ticket cannot jump straight to assigned', () => {
  const closed = { ...base, status: 'closed' };
  assert.ok(applyStatus(closed, 'assigned').error);
  assert.equal(applyStatus(closed, 'open').record.status, 'open');
});

test('staff notes are sanitised and always attributed', () => {
  const { note, error } = createNote({ ticketId: 'LL-1', authorId: '42', body: '  Refunded @here  ' });
  assert.equal(error, undefined);
  assert.equal(note.body, 'Refunded at-here');
  assert.equal(note.authorId, '42');
  assert.equal(note.ticketId, 'LL-1');
  assert.ok(createNote({ ticketId: 'LL-1', authorId: '42', body: ' ' }).error);
});

test('the platform payload never carries a second identity', () => {
  const payload = platformTicket(base);
  assert.equal(payload.id, base.id);
  assert.equal(payload.discordUserId, base.discordUserId);
  assert.equal(payload.status, 'open');
  assert.ok(!('userId' in payload), 'the platform resolves the account itself');
});

test('visibility is scoped to the opener and the right staff tiers', () => {
  assert.deepEqual(ticketVisibility({ kind: 'support', openerId: '1' }).staffTiers, ['support']);
  assert.deepEqual(ticketVisibility({ kind: 'report', openerId: '1' }).staffTiers, ['moderation']);
});

test('describeTicket renders status, category and assignment', () => {
  const text = describeTicket({ ...base, status: 'assigned', assigneeId: '555' });
  assert.match(text, /LL-261207-0001/);
  assert.match(text, /Account/);
  assert.match(text, /assigned/);
  assert.match(text, /<@555>/);
});
