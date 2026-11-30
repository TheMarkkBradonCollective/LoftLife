import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-auth-form-'));
let checks;
try {
  const out = join(dir, 'form.mjs');
  execFileSync(
    'npx',
    ['esbuild', 'src/auth/formChecks.ts', '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  checks = await import(out);
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

test('closing sign-in does not end a guest visit', () => {
  assert.equal(checks.dismissKeepsGuestVisit('guest'), true);
  assert.equal(checks.dismissKeepsGuestVisit('offline'), false);
  assert.equal(checks.dismissKeepsGuestVisit('online'), false);
});

test('sign-in accepts a handle or an email and rejects a fragment', () => {
  assert.equal(checks.loginIdentifierError('citybuilder'), null);
  assert.equal(checks.loginIdentifierError('you@example.com'), null);
  assert.equal(checks.loginIdentifierError('ab'), 'Handles are 3–20 letters, numbers, or underscores.');
  assert.ok(checks.loginIdentifierError('not-an-email'));
  assert.ok(checks.loginIdentifierError('a@b'));
  assert.equal(checks.loginIdentifierError('  '), 'Enter your handle or email.');
});

test('create-account checks match the server rules', () => {
  const good = checks.registerFieldErrors({
    handle: 'City_Builder',
    email: 'you@example.com',
    password: 'longenough1',
    displayName: '',
  });
  assert.deepEqual(good, { handle: null, email: null, password: null, displayName: null });

  const bad = checks.registerFieldErrors({
    handle: 'no',
    email: 'nope',
    password: 'short',
    displayName: 'A',
  });
  assert.ok(bad.handle);
  assert.ok(bad.email);
  assert.ok(bad.password);
  assert.ok(bad.displayName);
});
