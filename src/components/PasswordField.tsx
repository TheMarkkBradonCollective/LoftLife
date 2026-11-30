import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
  error?: string | null;
  hint?: string;
}

const inputClass = 'll-field pr-12';

/** 16px text so a phone keyboard does not zoom the page, with a show/hide control. */
export const PasswordField: React.FC<PasswordFieldProps> = ({
  id,
  label,
  value,
  onChange,
  autoComplete,
  minLength,
  error,
  hint,
}) => {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  return (
    <label className="block" htmlFor={id}>
      <span className="ll-label">
        {label}
        {hint ? <span className="normal-case tracking-normal text-slate-500"> {hint}</span> : null}
      </span>
      <span className="relative block">
        <input
          id={id}
          className={inputClass}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          required
          minLength={minLength}
          maxLength={200}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <button
          type="button"
          className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--ll-ink)]/55 hover:bg-black/5"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
      {error ? (
        <span id={errorId} className="mt-1 block text-xs text-red-700">
          {error}
        </span>
      ) : null}
    </label>
  );
};
