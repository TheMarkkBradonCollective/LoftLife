import React, { useState } from 'react';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useSession } from '../session';
import { PasswordField } from './PasswordField';

export const FirstLoginPassword: React.FC = () => {
  const { changePassword, authBusy, authError } = useSession();
  const [password,setPassword] = useState('');
  const [confirm,setConfirm] = useState('');
  const [error,setError] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    if (password.length < 10) return setError('Use at least 10 characters.');
    if (password === '1234567890') return setError('Choose a password different from the temporary password.');
    if (password !== confirm) return setError('Your passwords do not match.');
    try { await changePassword(password); } catch { /* session displays the API error */ }
  };
  return <div className="ll-auth-scrim z-[var(--ll-z-system)]">
    <div className="ll-paper ll-auth-card">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--ll-lamp)]/20 text-[var(--ll-lamp-deep)]"><KeyRound size={24}/></div>
      <p className="ll-kicker" style={{ color: 'var(--ll-lamp-deep)' }}>Account security</p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--ll-ink)]">Set your password</h1>
      <p className="mt-2 text-sm text-[var(--ll-ink)]/65">This is your first sign-in with a temporary password. Create a new password to continue into LoftLife.</p>
      <form onSubmit={submit} className="mt-5 space-y-3" noValidate>
        <PasswordField id="first-password" label="New password" hint="(10+ characters)" autoComplete="new-password" minLength={10} value={password} onChange={setPassword} />
        <PasswordField id="first-confirm" label="Confirm new password" autoComplete="new-password" minLength={10} value={confirm} onChange={setConfirm} />
        {(error || authError) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-800">{error || authError}</p>}
        <button disabled={authBusy} className="ll-btn ll-btn--lamp w-full">{authBusy?<Loader2 className="animate-spin" size={16}/>:<ShieldCheck size={16}/>}Save password and continue</button>
      </form>
      <p className="mt-4 text-xs text-[var(--ll-ink)]/55">Your new password is securely hashed. The temporary password will no longer work.</p>
    </div>
  </div>;
};
