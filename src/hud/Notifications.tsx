import React from 'react';
import { MessageCircle, X } from 'lucide-react';
import { cx } from './primitives';

interface NotificationsProps {
  hint: string | null;
  npcChat: { speaker: string; message: string } | null;
  onDismissNpc: () => void;
  /** Extra top offset when the top HUD is present. */
  offset: 'hud' | 'none';
}

/**
 * Compact, non-blocking notifications. They sit under the top HUD so they never
 * cover the avatar, the joystick or the action cluster.
 */
export const Notifications: React.FC<NotificationsProps> = ({
  hint,
  npcChat,
  onDismissNpc,
  offset,
}) => {
  if (!hint && !npcChat) return null;
  return (
    <div
      className="ll-toasts pointer-events-none fixed z-[var(--ll-z-toast)] flex flex-col items-stretch gap-2"
      style={{ top: offset === 'hud' ? 'calc(var(--ll-safe-top, 0px) + 118px)' : 16 }}
      aria-live="polite"
    >
      {hint && (
        <div className="ll-hud-text ll-animate-pop px-1 text-center text-sm font-extrabold leading-snug">
          {hint}
        </div>
      )}
      {npcChat && (
        <div className="ll-notice ll-toast pointer-events-auto flex w-full items-start gap-2.5 py-2.5 pl-4 pr-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--ll-lamp)]">
            <MessageCircle className="w-3.5 h-3.5 text-white" aria-hidden="true" />
          </span>
          <div className="min-w-0 text-xs leading-relaxed">
            <span className="mr-1 font-semibold text-white">{npcChat.speaker}</span>
            <span className="text-white/80">{npcChat.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissNpc}
            aria-label="Dismiss conversation"
            className={cx('ll-focus ml-auto shrink-0 rounded-md p-1 text-white/60 hover:bg-white/12 hover:text-white')}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
