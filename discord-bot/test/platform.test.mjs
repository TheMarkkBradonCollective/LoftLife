import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PlatformError,
  discordRoleForPlatformStaff,
  roleNamesForPlatformStaff,
  signatureFor,
  timestampFresh,
  verifySignature,
} from '../lib/platform.mjs';
import { createLogger, redact } from '../lib/log.mjs';

test('service signatures verify and tampering fails', () => {
  const secret = 'a'.repeat(32);
  const timestamp = String(Date.now());
  const body = JSON.stringify({ code: 'ABCD-2345', discordUserId: '123456789012345678' });
  const signature = signatureFor(secret, timestamp, body);
  assert.equal(verifySignature({ secret, timestamp, body, signature }), true);
  assert.equal(verifySignature({ secret, timestamp, body: body + ' ', signature }), false);
  assert.equal(verifySignature({ secret: 'b'.repeat(32), timestamp, body, signature }), false);
  assert.equal(verifySignature({ secret, timestamp: '0', body, signature }), false);
  assert.equal(verifySignature({ secret: '', timestamp, body, signature }), false);
});

test('signatures are rejected outside the replay window', () => {
  assert.equal(timestampFresh(String(Date.now())), true);
  assert.equal(timestampFresh(String(Date.now() - 120_000)), false);
  assert.equal(timestampFresh('not-a-number'), false);
});

test('the six platform staff roles map onto the same six Discord roles', () => {
  const expected = {
    founder: 'LoftLife | Founder',
    director: 'LoftLife | Director',
    management: 'LoftLife | Management',
    administrator: 'LoftLife | Administrator',
    moderator: 'LoftLife | Moderator',
    support: 'LoftLife | Support',
  };
  for (const [input, output] of Object.entries(expected)) {
    assert.equal(discordRoleForPlatformStaff(input), output);
    assert.deepEqual(roleNamesForPlatformStaff(input), [output]);
  }
  assert.equal(discordRoleForPlatformStaff('admin'), 'LoftLife | Administrator');
  assert.equal(discordRoleForPlatformStaff('player'), null);
  assert.equal(discordRoleForPlatformStaff(undefined), null);
  assert.deepEqual(roleNamesForPlatformStaff('nonsense'), []);
});

test('PlatformError carries status, code and retryability', () => {
  const error = new PlatformError('nope', { status: 409, code: 'account_taken' });
  assert.equal(error.status, 409);
  assert.equal(error.code, 'account_taken');
  assert.equal(error.retryable, false);
  assert.equal(new PlatformError('later', { retryable: true }).retryable, true);
});

test('logs redact tokens and secrets', () => {
  const token = 'MTA1NjA2NjU5MjM1NjQzNjQxMg.GxYzAb.abcdefghijklmnopqrstuvwxyz12';
  const line = redact(`login failed for ${token} authorization: Bearer abc.def`);
  assert.ok(!line.includes(token));
  assert.ok(!/Bearer abc\.def/.test(line));

  const lines = [];
  const logger = createLogger({
    sink: { log: (line) => lines.push(line), warn: () => {}, error: (line) => lines.push(line) },
  });
  logger.info('connected', { token });
  assert.ok(lines.every((line) => !line.includes(token)));
});
