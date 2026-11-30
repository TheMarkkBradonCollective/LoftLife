import React, { useState } from 'react';
import { DoorOpen, Loader2, LogIn, UserPlus, WifiOff, X } from 'lucide-react';
import { useSession } from '../session';
import { dismissKeepsGuestVisit, loginIdentifierError, registerFieldErrors } from '../auth/formChecks';
import { PasswordField } from './PasswordField';

type Tab = 'login' | 'register';

const field =
  'w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/12 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#39ff14]/70 focus:ring-2 focus:ring-[#39ff14]/20';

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
    <div className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-end justify-center overflow-y-auto p-3 sm:items-center">
      <div
        className="absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(circle at 25% 20%, rgba(57,255,20,0.18), transparent 45%), radial-gradient(circle at 78% 75%, rgba(80,160,255,0.16), transparent 50%), #070a09',
        }}
      />
      <div className="relative my-auto w-[min(430px,100%)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-[#39ff14]/25 bg-[#0b100d]/95 p-5 neon-panel-glow sm:p-6">
        {onClose && (
          <button
            type="button"
            onClick={dismiss}
            aria-label={guestVisit ? 'Close sign in' : 'Keep playing offline'}
            className="absolute top-2 right-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center gap-2.5 mb-1 pr-10">
          <DoorOpen className="w-5 h-5 text-[#39ff14]" />
          <h1 className="font-display text-2xl font-bold text-[#39ff14] tracking-tight">LoftLife</h1>
        </div>
        <p className="text-xs text-slate-400 mb-5">
          {guestVisit
            ? 'Sign in or create an account to keep this visit. Closing this sheet returns you to the guest city.'
            : `Sign in to open your dashboard, messages, friends and destinations. Your character, outfit and suite from this device come online with you.${showOfflineOption ? ' You can also keep playing offline.' : ''}`}
        </p>

        <div className="flex gap-1 p-1 rounded-xl border border-white/10 mb-4" role="tablist" aria-label="Sign in or create account">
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
              className={`flex-1 min-h-11 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === entry.id
                  ? 'bg-[#39ff14] text-[#051205]'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {entry.icon}
              {entry.label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-2.5" noValidate>
          <label className="block" htmlFor="auth-handle">
            <span className="block text-[11px] uppercase tracking-wide text-slate-400 mb-1">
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
              <span id="auth-handle-error" className="mt-1 block text-xs text-red-200">{fieldErrors.handle}</span>
            ) : null}
          </label>

          {tab === 'register' && (
            <>
              <label className="block" htmlFor="auth-email">
                <span className="block text-[11px] uppercase tracking-wide text-slate-400 mb-1">
                  Email
                </span>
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
                  <span id="auth-email-error" className="mt-1 block text-xs text-red-200">{fieldErrors.email}</span>
                ) : null}
              </label>
              <label className="block" htmlFor="auth-display">
                <span className="block text-[11px] uppercase tracking-wide text-slate-400 mb-1">
                  Display name
                </span>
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
                  <span id="auth-display-error" className="mt-1 block text-xs text-red-200">{fieldErrors.displayName}</span>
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
            <div role="alert" className="px-3 py-2 rounded-lg bg-red-500/12 border border-red-500/30 text-xs text-red-200">
              {serverError}
            </div>
          )}

          <button
            type="submit"
            disabled={authBusy}
            aria-busy={authBusy}
            className="w-full mt-1 min-h-11 px-4 py-2.5 rounded-xl bg-[#39ff14] text-[#051205] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#5bff3b] transition-colors disabled:opacity-60 neon-btn-glow"
          >
            {authBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : tab === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            {authBusy ? 'Connecting…' : tab === 'login' ? 'Enter LoftLife' : 'Create my character'}
          </button>
        </form>

        {showOfflineOption && !guestVisit && (
          <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <p className="text-[11px] leading-snug text-slate-500">
              Offline keeps your character in this browser. Nothing is uploaded until you sign in.
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="shrink-0 min-h-11 px-3 py-1.5 rounded-lg border border-white/12 text-[11px] font-semibold text-slate-300 hover:bg-white/10 flex items-center gap-1.5"
            >
              <WifiOff className="w-3.5 h-3.5" />
              Play offline
            </button>
          </div>
        )}

        {status === 'offline' && showOfflineOption && !guestVisit && (
          <p className="mt-3 text-[11px] text-amber-300">
            Running without a server connection.
          </p>
        )}
      </div>
    </div>
  );
};
