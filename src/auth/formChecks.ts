import { validateDisplayName, validateEmail, validateHandle, validatePassword } from '../../shared/auth-core.mjs';

/** Closing the sign-in sheet must not end a guest visit. */
export function dismissKeepsGuestVisit(status: string): boolean {
  return status === 'guest';
}

export function loginIdentifierError(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter your handle or email.';
  if (trimmed.includes('@')) {
    return validateEmail(trimmed) ? null : 'That email does not look complete.';
  }
  return validateHandle(trimmed) ? null : 'Handles are 3–20 letters, numbers, or underscores.';
}

export function registerFieldErrors(input: {
  handle: string;
  email: string;
  password: string;
  displayName: string;
}): { handle: string | null; email: string | null; password: string | null; displayName: string | null } {
  const display = input.displayName.trim();
  return {
    handle: validateHandle(input.handle) ? null : 'Handles are 3–20 letters, numbers, or underscores.',
    email: validateEmail(input.email) ? null : 'Enter a real email address.',
    password: validatePassword(input.password) ? null : 'Use 10 to 200 characters.',
    displayName: display.length === 0 || validateDisplayName(display, '') ? null : 'Display name needs at least 2 characters.',
  };
}
