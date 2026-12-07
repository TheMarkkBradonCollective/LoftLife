import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_KIND_KEYS,
  announcementChannelFor,
  announcementEmbed,
  announcementKey,
  containsSensitiveText,
  selectAnnouncements,
  validateAnnouncement,
} from '../lib/announcements.mjs';
import { CHANNEL_SPECS } from '../lib/layout.mjs';

const approved = {
  id: 'a1',
  kind: 'building',
  title: 'Airport campus completed',
  body: 'The three-block airport campus is live with walkable terminals.',
  version: '0.9.0',
  status: 'approved',
  approvedAt: 1_700_000_000_000,
};

test('every announcement kind maps to a real channel', () => {
  const names = new Set(CHANNEL_SPECS.map((spec) => spec.name));
  for (const key of ANNOUNCEMENT_KIND_KEYS) {
    const target = ANNOUNCEMENT_KINDS[key].channel;
    assert.ok(names.has(target), `${key} → #${target}`);
  }
  assert.equal(announcementChannelFor('building'), 'building-updates');
  assert.equal(announcementChannelFor('release'), 'release-notes');
  assert.equal(announcementChannelFor('known-issue'), 'known-issues');
  assert.equal(announcementChannelFor('nonsense'), null);
});

test('only approved, complete, public items are accepted', () => {
  assert.equal(validateAnnouncement(approved).ok, true);
  assert.equal(validateAnnouncement({ ...approved, status: 'draft' }).ok, false);
  assert.equal(validateAnnouncement({ ...approved, status: 'pending' }).ok, false);
  assert.equal(validateAnnouncement({ ...approved, kind: 'rumour' }).ok, false);
  assert.equal(validateAnnouncement({ ...approved, title: '' }).ok, false);
  assert.equal(validateAnnouncement({ ...approved, body: '' }).ok, false);
  assert.equal(validateAnnouncement({ ...approved, body: 'x'.repeat(4000) }).ok, false);
  assert.equal(validateAnnouncement({ ...approved, id: '' }).ok, false);
});

test('private material is never published', () => {
  const leaks = [
    'postgres://user:pass@host/db',
    'DATABASE_URL is now set',
    'LOFTLIFE_SESSION_SECRET rotated',
    'token: abcdefghijklmnop',
    'sk-live-abcdefghijklmnopqrst',
    'ghp_abcdefghijklmnopqrstuvwx',
    '-----BEGIN RSA PRIVATE KEY-----',
  ];
  for (const leak of leaks) {
    assert.equal(containsSensitiveText(leak), true, leak);
    assert.equal(validateAnnouncement({ ...approved, body: leak }).ok, false, leak);
  }
  assert.equal(containsSensitiveText('New HUD with a minimap and voice controls.'), false);
});

test('duplicate posts are skipped, valid ones are returned', () => {
  const posted = new Set([announcementKey(approved)]);
  const { ready, skipped } = selectAnnouncements([approved, { ...approved, id: 'a2' }], posted);
  assert.equal(ready.length, 1);
  assert.equal(ready[0].id, 'a2');
  assert.equal(skipped.length, 1);
  assert.match(skipped[0].reason, /already posted/);

  const invalid = selectAnnouncements([{ ...approved, status: 'draft' }]);
  assert.equal(invalid.ready.length, 0);
  assert.match(invalid.skipped[0].reason, /status/);
});

test('the embed states that the work is complete and approved', () => {
  const embed = announcementEmbed(validateAnnouncement(approved).item);
  assert.equal(embed.title, approved.title);
  assert.equal(embed.description, approved.body);
  assert.ok(embed.fields.some((field) => field.name === 'Status' && /approved/i.test(field.value)));
  assert.ok(embed.fields.some((field) => field.name === 'Version' && field.value === '0.9.0'));
  assert.ok(embed.footer.text.startsWith('LoftLife'));
});
