import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, Clock, DoorOpen, X } from 'lucide-react';
import { sfx } from '../game/audio';
import { BUILDING_NAME } from '../../shared/resort-architecture.mjs';
import { Dialog, HudButton } from '../hud/primitives';

export interface DoorbellRequest {
  requestId: string;
  roomNumber: string;
  from: { userId: string; handle: string; name: string };
}

interface HotelDoorbellModalProps {
  request: DoorbellRequest | null;
  onAnswer: (accept: boolean) => void;
  /** Seconds before the request expires on the server. */
  timeoutSeconds?: number;
}

/**
 * The owner's side of the hotel doorbell. It only appears while the owner is
 * physically inside their suite, because the gateway only routes a ring to an
 * owner whose live location is 'room'. Accepting unlocks visitor access for the
 * visitor who rang; declining leaves the door locked.
 */
export const HotelDoorbellModal: React.FC<HotelDoorbellModalProps> = ({
  request,
  onAnswer,
  timeoutSeconds = 45,
}) => {
  const [remaining, setRemaining] = useState(timeoutSeconds);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    if (!request) return;
    startedAt.current = Date.now();
    setRemaining(timeoutSeconds);
    sfx.playIntercomRing();
    const timer = window.setInterval(() => {
      const left = Math.max(
        0,
        timeoutSeconds - Math.floor((Date.now() - startedAt.current) / 1000)
      );
      setRemaining(left);
      if (left === 0) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [request, timeoutSeconds]);

  useEffect(() => {
    if (!request) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        sfx.playKeycardBeep();
        onAnswer(true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        sfx.playClick();
        onAnswer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, onAnswer]);

  return (
    <Dialog
      open={Boolean(request)}
      onClose={() => onAnswer(false)}
      variant="glass"
      size="sm"
      title="Someone is at your door"
      eyebrow={request ? `Suite ${request.roomNumber} · ${BUILDING_NAME}` : undefined}
      icon={<Bell className="h-5 w-5" />}
      headerExtra={
        <span className="ll-t-mono inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs text-[var(--pink)]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {remaining}s
        </span>
      }
      closeLabel="Decline visit"
      testId="hotel-doorbell"
    >
      {request && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-base font-bold text-[var(--pink)]">
              {request.from.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-white">
                {request.from.name}
              </span>
              <span className="block truncate text-xs text-white/65">
                @{request.from.handle} wants to visit your suite
              </span>
            </span>
          </div>

          <p className="text-xs leading-relaxed text-white/70">
            They can look around and sit down, but they cannot move, remove or recolour your
            furniture. Only you can edit this room.
          </p>

          <div className="flex items-center gap-2">
            <HudButton
              block
              size="sm"
              variant="primary"
              theme="light"
              icon={<DoorOpen className="h-4 w-4" />}
              onClick={() => {
                sfx.playKeycardBeep();
                onAnswer(true);
              }}
            >
              Accept visit
            </HudButton>
            <HudButton
              size="sm"
              variant="secondary"
              icon={<X className="h-4 w-4" />}
              onClick={() => {
                sfx.playClick();
                onAnswer(false);
              }}
            >
              Decline
            </HudButton>
          </div>

          <p className="flex items-center gap-2 text-xs text-white/60">
            <Check className="h-3.5 w-3.5 text-[var(--pink)]" aria-hidden="true" />
            Accepting approves only this visitor, for this visit. Enter accepts · Esc declines.
          </p>
        </div>
      )}
    </Dialog>
  );
};
