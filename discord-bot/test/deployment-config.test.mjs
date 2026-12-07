import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { DEFAULT_NAMES } from '../lib/config.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** wrangler.jsonc allows comments; strip them before parsing. */
function readWranglerConfig() {
  const source = readFileSync(`${root}wrangler.jsonc`, 'utf8');
  const withoutComments = source
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(withoutComments);
}

test('the deployed baseline role matches the canonical role name', () => {
  const config = readWranglerConfig();
  // The container receives MEMBER_ROLE_NAME from these vars. It must name the
  // canonical baseline role: after `/update` the legacy "Member" role is
  // renamed, so a stale value makes onboarding and `/link` grant a role that
  // does not exist.
  assert.equal(config.vars.MEMBER_ROLE_NAME, DEFAULT_NAMES.memberRole);
  assert.equal(config.vars.MEMBER_ROLE_NAME, 'LoftLife Member');
});

test('the deployed gateway targets the official guild', () => {
  const config = readWranglerConfig();
  assert.match(config.vars.GUILD_ID, /^\d{17,20}$/);
  assert.ok(config.vars.LOFTLIFE_API_URL.startsWith('https://'));
});
