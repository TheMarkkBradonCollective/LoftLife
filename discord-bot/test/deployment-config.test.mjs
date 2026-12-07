import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { DEFAULT_NAMES } from '../lib/config.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(`${root}${name}`, 'utf8');

function envValue(source, name) {
  const match = source.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return match ? match[1].trim() : undefined;
}

test('the example environment targets the canonical baseline role', () => {
  // The baseline role names the tier `/update` reconciles. A stale legacy name
  // ("Member") would make onboarding and `/link` grant a role that no longer
  // exists after the rename.
  const example = read('.env.example');
  assert.ok(DEFAULT_NAMES.memberRole.startsWith('LoftLife | '));
  assert.equal(envValue(example, 'MEMBER_ROLE_NAME'), DEFAULT_NAMES.memberRole);
  assert.equal(envValue(example, 'MEMBER_ROLE_NAME'), 'LoftLife | Member');
});

test('the example environment targets the official guild', () => {
  const example = read('.env.example');
  assert.equal(envValue(example, 'GUILD_ID'), '1576000759856635966');
  // Short, machine-readable descriptions keep the deployment self-explanatory.
  assert.match(example, /DISCORD_BOT_TOKEN=/);
  assert.match(example, /CONTROL_SECRET=/);
});

test('the gateway image is a standard Node runtime', () => {
  const dockerfile = read('Dockerfile');
  assert.match(dockerfile, /^FROM .*node:24/m);
  assert.match(dockerfile, /COPY index\.mjs/);
  assert.match(dockerfile, /COPY lib \.\/lib/);
  assert.match(dockerfile, /CMD \["npm", "start"\]/);
  // No container platform, adapter or platform-specific entrypoint.
  assert.doesNotMatch(dockerfile, /wrangler|cloudflare/i);
});

test('compose restarts the gateway and loads secrets from .env', () => {
  const compose = read('docker-compose.yml');
  assert.match(compose, /restart: unless-stopped/);
  assert.match(compose, /env_file:\s*\n\s*- \.env/);
  assert.match(compose, /healthcheck:/);
  assert.match(compose, /"8788:8788"/);
});

test('no Cloudflare Containers deployment remains', () => {
  assert.equal(existsSync(`${root}wrangler.jsonc`), false);
  assert.equal(existsSync(`${root}cloudflare/worker.ts`), false);
  assert.equal(existsSync(`${root}../.github/workflows/deploy-discord-gateway.yml`), false);
});
