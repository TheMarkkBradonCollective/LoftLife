import assert from 'node:assert/strict';
import test from 'node:test';
import { CATEGORY_ORDER, CHANNEL_SPECS, isPrivateChannel } from '../lib/layout.mjs';
import { ROLE_GROUP, TIER_BY_KEY, ROLE_TIERS } from '../lib/roles.mjs';
import { BOT_PERMISSIONS, auditMarkdown, plannedRoleChanges, verifyGuild } from '../lib/audit.mjs';

const LEVELS = {
  none: { allow: [], deny: ['ViewChannel'] },
  read: { allow: ['ViewChannel'], deny: ['SendMessages'] },
  write: { allow: ['ViewChannel', 'SendMessages'], deny: [] },
  manage: { allow: ['ViewChannel', 'SendMessages', 'ManageMessages', 'ManageThreads'], deny: [] },
  voice: { allow: ['ViewChannel', 'Connect', 'Speak'], deny: ['SendMessages'] },
};

function overwritesFor(spec) {
  if (spec.type === 'voice') return [{ name: '@everyone', ...LEVELS.voice }];
  const level = spec.access?.everyone ?? 'none';
  const rows = [{ name: '@everyone', ...(LEVELS[level] ?? LEVELS.write) }];
  const roles = { ...(spec.access?.roles ?? {}) };
  if (isPrivateChannel(spec) && !roles[ROLE_GROUP.founder[0]]) roles[ROLE_GROUP.founder[0]] = 'manage';
  for (const [roleName, roleLevel] of Object.entries(roles)) {
    rows.push({ name: roleName, ...(LEVELS[roleLevel] ?? LEVELS.read) });
  }
  return rows;
}

function compliantSnapshot() {
  const categories = CATEGORY_ORDER.map((name, index) => ({
    id: `cat-${index}`,
    name,
    position: CATEGORY_ORDER.length - index,
    overwrites: ['CITY CREATORS', 'SUPPORT', 'STAFF', 'DEVELOPMENT'].includes(name)
      ? [{ name: '@everyone', allow: [], deny: ['ViewChannel'] }]
      : [],
  }));

  const channels = CHANNEL_SPECS.map((spec, index) => ({
    id: `ch-${index}`,
    name: spec.name === 'create-lobby' ? '➕ Create a Room' : spec.name,
    type: spec.type === 'voice' ? 2 : 0,
    parentId: categories.find((category) => category.name === spec.category)?.id ?? null,
    parentName: spec.category,
    position: index,
    overwrites: overwritesFor(spec),
  }));

  const roles = ROLE_TIERS.map((tier, index) => ({
    id: `role-${tier.key}`,
    name: tier.name,
    color: tier.color,
    position: 30 - index,
    hoist: tier.hoist,
    managed: false,
    permissions: tier.permissions,
    members: 0,
  }));
  roles.push({
    id: 'bot-role',
    name: 'LoftLife Bot',
    color: 0,
    position: 40,
    hoist: false,
    managed: true,
    permissions: BOT_PERMISSIONS,
    members: null,
  });

  return {
    capturedAt: '2026-12-07T00:00:00.000Z',
    guild: { id: 'guild', name: 'LoftLife', ownerId: 'owner', memberCount: 120 },
    roles,
    categories,
    channels,
    bot: { id: 'bot', position: 40, permissions: BOT_PERMISSIONS },
  };
}

test('a correctly configured guild passes every verification check', () => {
  const result = verifyGuild(compliantSnapshot());
  assert.equal(result.failed, 0, result.checks.filter((c) => !c.pass).map((c) => c.name).join('; '));
  assert.ok(result.passed >= 10);
});

test('missing or misordered roles fail verification', () => {
  const snapshot = compliantSnapshot();
  snapshot.roles = snapshot.roles.filter((role) => role.name !== TIER_BY_KEY.support.name);
  const result = verifyGuild(snapshot);
  assert.equal(result.checks.find((check) => check.name.includes('eight official roles')).pass, false);

  const reordered = compliantSnapshot();
  const founder = reordered.roles.find((role) => role.name === TIER_BY_KEY.founder.name);
  founder.position = 23;
  assert.equal(
    verifyGuild(reordered).checks.find((check) => check.name.includes('hierarchy order')).pass,
    false
  );
});

test('a wrong colour, duplicate prefix or extra Administrator fails', () => {
  const wrongColour = compliantSnapshot();
  wrongColour.roles.find((role) => role.name === TIER_BY_KEY.director.name).color = 0x000000;
  assert.equal(
    verifyGuild(wrongColour).checks.find((check) => check.name.includes('colours')).pass,
    false
  );

  const duplicated = compliantSnapshot();
  duplicated.roles.push({
    id: 'x',
    name: 'LoftLife | LoftLife | Member',
    color: 0,
    position: 1,
    permissions: [],
  });
  assert.equal(
    verifyGuild(duplicated).checks.find((check) => check.name.includes('prefix')).pass,
    false
  );

  const overprivileged = compliantSnapshot();
  overprivileged.roles.find((role) => role.name === TIER_BY_KEY.administrator.name).permissions = [
    'Administrator',
  ];
  assert.equal(
    verifyGuild(overprivileged).checks.find((check) => check.name.includes('Administrator')).pass,
    false
  );
});

test('a member who can see a staff channel fails verification', () => {
  const snapshot = compliantSnapshot();
  const staffChat = snapshot.channels.find((channel) => channel.name === 'staff-chat');
  staffChat.overwrites.push({ name: TIER_BY_KEY.member.name, allow: ['ViewChannel'], deny: [] });
  const result = verifyGuild(snapshot);
  assert.equal(
    result.checks.find((check) => check.name.includes('Private categories')).pass,
    false
  );

  const open = compliantSnapshot();
  const openStaff = open.channels.find((channel) => channel.name === 'staff-chat');
  openStaff.overwrites = [{ name: '@everyone', allow: ['ViewChannel'], deny: [] }];
  assert.equal(
    verifyGuild(open).checks.find((check) => check.name.includes('Private categories')).pass,
    false
  );
});

test('city creator and support access are verified separately', () => {
  const noCreator = compliantSnapshot();
  const creatorChannel = noCreator.channels.find((channel) => channel.name === 'creator-discussion');
  creatorChannel.overwrites = [{ name: '@everyone', allow: [], deny: ['ViewChannel'] }];
  assert.equal(
    verifyGuild(noCreator).checks.find((check) => check.name.includes('City Creator')).pass,
    false
  );

  const noSupport = compliantSnapshot();
  const tickets = noSupport.channels.find((channel) => channel.name === 'support-tickets');
  tickets.overwrites = [{ name: '@everyone', allow: [], deny: ['ViewChannel'] }];
  assert.equal(
    verifyGuild(noSupport).checks.find((check) => check.name.includes('Support can work')).pass,
    false
  );
});

test('an obsolete ladder role is reported by the audit and the plan', () => {
  const snapshot = compliantSnapshot();
  snapshot.roles.push({
    id: 'legacy',
    name: 'Head Moderator',
    color: 0x111111,
    position: 5,
    permissions: ['ManageMessages'],
    managed: false,
    members: 2,
  });
  const result = verifyGuild(snapshot);
  assert.equal(
    result.checks.find((check) => check.name.includes('obsolete roles')).pass,
    false
  );
  const plan = plannedRoleChanges(snapshot);
  assert.ok(plan.retired.some((entry) => entry.startsWith('Head Moderator')));
});

test('the markdown audit documents state, plan and verification', () => {
  const markdown = auditMarkdown(compliantSnapshot());
  assert.match(markdown, /# LoftLife Discord audit/);
  assert.match(markdown, /## Roles as Discord reports them/);
  assert.match(markdown, /## Proposed role changes/);
  assert.match(markdown, /## Verification/);
  assert.match(markdown, /PASS — All eight official roles exist/);
  assert.match(markdown, /0 failed/);
});
