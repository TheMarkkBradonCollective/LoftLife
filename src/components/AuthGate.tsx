import React, { useState } from 'react';
import { Loader2, LogIn, UserPlus, WifiOff, X } from 'lucide-react';
import { useSession } from '../session';
import { dismissKeepsGuestVisit, loginIdentifierError, registerFieldErrors } from '../auth/formChecks';
import { FriendrMark, FriendrWordmark } from '../brand/Mark';
import { PasswordField } from './PasswordField';

type Tab = 'login' | 'register';

const field = 'll-field';

/**
 * Going online. The game is playable offline by default, so this is opened from
 * inside the world and can be dismissed back to the on-device character.
 * A guest visit is not an offline session: closing the sheet must leave it running.
 */
export const AuthGate: React.FC<{ onClose?: () => void; showOfflineOption?: boolean }> = ({ onClose, showOfflineOption = true }) => {
  const { login, register, authError, authBusy, continueOffline, status } = useSession();
  const guestVisit = dismissKeepsGuestVisit(status);
  const [tab, setTab] = useState<Tab>('login');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [hideServerError, setHideServerError] = useState(false);

  const switchTab = (next: Tab) => {
    setTab(next);
    setFieldErrors({});
    setHideServerError(true);
  };

  const dismiss = () => {
    if (!guestVisit) continueOffline();
    onClose?.();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (authBusy) return;
    setHideServerError(false);
    if (tab === 'login') {
      const identifierError = loginIdentifierError(handle);
      const passwordError = password.length === 0 ? 'Enter your password.' : password.length > 200 ? 'That password is too long.' : null;
      setFieldErrors({ handle: identifierError, password: passwordError });
      if (identifierError || passwordError) return;
      await login(handle.trim(), password);
      return;
    }
    const errors = registerFieldErrors({ handle, email, password, displayName });
    setFieldErrors(errors);
    if (errors.handle || errors.email || errors.password || errors.displayName) return;
    await register({
      handle: handle.trim().toLowerCase(),
      email: email.trim(),
      password,
      displayName: displayName.trim() || handle.trim(),
    });
  };

  const serverError = hideServerError ? null : authError;

  return (
    <div className="ll-auth-scrim">
      <div className="ll-paper ll-auth-card">
        {onClose && (
          <button
            type="button"
            onClick={dismiss}
            aria-label={guestVisit ? 'Close sign in' : 'Keep playing offline'}
            className="absolute top-2 right-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--ll-ink)]/60 hover:bg-black/5"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        <div className="mb-2 flex items-center gap-3 pr-10">
          <FriendrMark size={44} />
          <div>
            <h1 className="m-0"><FriendrWordmark /></h1>
            <p className="ll-kicker mt-1" style={{ color: 'var(--ll-lamp-deep)' }}>Sign in · Let&apos;s go</p>
          </div>
        </div>
        <p className="mb-1 text-sm leading-relaxed text-[var(--ll-ink)]/70">
          {guestVisit
            ? 'Sign in or create an account to keep this visit. Closing this sheet returns you to the guest city.'
            : `Hey, welcome back! Hop in to catch your friends, your loft and your crew. Your character, fits and suite from this device come with you.${showOfflineOption ? ' Or keep playing offline.' : ''}`}
        </p>

        <div className="ll-tabs" role="tablist" aria-label="Sign in or create account">
          {(
            [
              { id: 'login' as Tab, label: 'Sign in', icon: <LogIn className="w-3.5 h-3.5" /> },
              { id: 'register' as Tab, label: 'Create account', icon: <UserPlus className="w-3.5 h-3.5" /> },
            ] as const
          ).map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              onClick={() => switchTab(entry.id)}
              className="flex items-center justify-center gap-1.5"
            >
              {entry.icon}
              {entry.label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-2.5" noValidate>
          <label className="block" htmlFor="auth-handle">
            <span className="ll-label">
              {tab === 'login' ? 'Handle or email' : 'Handle'}
            </span>
            <input
              id="auth-handle"
              className={field}
              value={handle}
              onChange={(event) => {
                setHandle(event.target.value);
                setFieldErrors((current) => ({ ...current, handle: null }));
              }}
              placeholder={tab === 'login' ? 'yourhandle or you@email.com' : 'citybuilder'}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode={tab === 'login' ? 'email' : 'text'}
              enterKeyHint="next"
              required
              maxLength={tab === 'login' ? 160 : 20}
              aria-invalid={fieldErrors.handle ? true : undefined}
              aria-describedby={fieldErrors.handle ? 'auth-handle-error' : undefined}
            />
            {fieldErrors.handle ? (
              <span id="auth-handle-error" className="mt-1 block text-xs text-red-700">{fieldErrors.handle}</span>
            ) : null}
          </label>

          {tab === 'register' && (
            <>
              <label className="block" htmlFor="auth-email">
                <span className="ll-label">Email</span>
                <input
                  id="auth-email"
                  className={field}
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setFieldErrors((current) => ({ ...current, email: null }));
                  }}
                  placeholder="you@example.com"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  inputMode="email"
                  enterKeyHint="next"
                  required
                  maxLength={160}
                  aria-invalid={fieldErrors.email ? true : undefined}
                  aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                />
                {fieldErrors.email ? (
                  <span id="auth-email-error" className="mt-1 block text-xs text-red-700">{fieldErrors.email}</span>
                ) : null}
              </label>
              <label className="block" htmlFor="auth-display">
                <span className="ll-label">Display name</span>
                <input
                  id="auth-display"
                  className={field}
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                    setFieldErrors((current) => ({ ...current, displayName: null }));
                  }}
                  placeholder="Shown to other players"
                  autoComplete="nickname"
                  maxLength={32}
                  enterKeyHint="next"
                  aria-invalid={fieldErrors.displayName ? true : undefined}
                  aria-describedby={fieldErrors.displayName ? 'auth-display-error' : undefined}
                />
                {fieldErrors.displayName ? (
                  <span id="auth-display-error" className="mt-1 block text-xs text-red-700">{fieldErrors.displayName}</span>
                ) : null}
              </label>
            </>
          )}

          <PasswordField
            id="auth-password"
            label="Password"
            hint={tab === 'register' ? '(10+ characters)' : undefined}
            value={password}
            onChange={(value) => {
              setPassword(value);
              setFieldErrors((current) => ({ ...current, password: null }));
            }}
            autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
            minLength={tab === 'login' ? 1 : 10}
            error={fieldErrors.password}
          />

          {serverError && (
            <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {serverError}
            </div>
          )}

          <button
            type="submit"
            disabled={authBusy}
            aria-busy={authBusy}
            className="ll-btn ll-btn--lamp mt-1 w-full"
          >
            {authBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : tab === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            {authBusy ? 'Connecting…' : tab === 'login' ? 'Enter FRIENDR' : 'Create my character'}
          </button>
        </form>

        {showOfflineOption && !guestVisit && (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-black/10 pt-4">
            <p className="text-xs leading-snug text-[var(--ll-ink)]/55">
              Offline keeps your character in this browser. Nothing is uploaded until you sign in.
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="ll-btn ll-btn--quiet shrink-0 border-black/15 text-[var(--ll-ink)]"
            >
              <WifiOff className="w-3.5 h-3.5" />
              Play offline
            </button>
          </div>
        )}

        {status === 'offline' && showOfflineOption && !guestVisit && (
          <p className="mt-3 text-xs text-amber-800">
            Running without a server connection.
          </p>
        )}
      </div>
    </div>
  );
};
