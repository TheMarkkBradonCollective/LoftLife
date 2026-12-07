import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Mic, MicOff, Settings2, VolumeX, X } from 'lucide-react';
import {
  MIC_MODE_INFO,
  MIC_MODES,
  VOICE_RANGE_INFO,
  VOICE_RANGES,
} from '../../shared/voice-controls.mjs';
import type { VoiceSnapshot } from '../session';
import { cx } from './primitives';

const STATUS_LABEL: Record<VoiceSnapshot['indicator'], string> = {
  off: 'Mic off',
  unavailable: 'No microphone',
  denied: 'Mic blocked',
  requesting: 'Allow mic…',
  'range-off': 'Range off',
  idle: 'Mic ready',
  transmitting: 'Talking',
  muted: 'Muted',
  suspended: 'Mic paused',
};

/** Short labels for the chip: the mode the player is in, at a glance. */
const MODE_SHORT: Record<string, string> = {
  'push-to-talk': 'PTT',
  'toggle-to-talk': 'Toggle',
  'voice-activation': 'Voice',
  'open-mic': 'Open',
  'push-to-mute': 'P-Mute',
};

/** The HUD calls the middle projection "Normal"; the voice policy calls it Talk. */
const RANGE_SHORT: Record<string, string> = {
  off: 'Off',
  whisper: 'Whisper',
  talk: 'Normal',
  shout: 'Shout',
};

interface VoiceControlProps {
  voice: VoiceSnapshot;
  onCycleRange: () => void;
  onRangeChange: (range: VoiceSnapshot['range']) => void;
  onMicPress: () => void;
  onMicRelease: () => void;
  onMicModeChange: (mode: VoiceSnapshot['micMode']) => void;
  onToggleMute: (muted: boolean) => void;
  onOpenSettings: () => void;
  /** Labels stay on desktop; phones keep the icon and an accessible name. */
  showLabel: boolean;
  accent: string;
}

/**
 * Compact voice HUD that expands downward from the upper-right corner.
 *
 * The closed state is one small chip showing microphone mode and projection.
 * Opening it reveals mute, activation mode (Open Mic, Push-to-Talk,
 * Toggle-to-Talk and the two policies the voice engine already supports),
 * projection (Whisper / Normal / Shout) and the real hold-to-talk control.
 *
 * Every control drives the shared VoiceControlState in `src/session.tsx`; the
 * chip never shows activity the proximity voice engine did not report.
 */
export const VoiceControl: React.FC<VoiceControlProps> = ({
  voice,
  onCycleRange,
  onRangeChange,
  onMicPress,
  onMicRelease,
  onMicModeChange,
  onToggleMute,
  onOpenSettings,
  showLabel,
  accent,
}) => {
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(false);
  const pointerRef = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const range = VOICE_RANGE_INFO[voice.range];
  const micMode = MIC_MODE_INFO[voice.micMode];
  const status = STATUS_LABEL[voice.indicator];
  const blocked = voice.status === 'denied' || voice.status === 'unsupported';
  const silent = voice.range === 'off';
  // Only a mute the player chose reads as "Muted"; the engine's reconnect pause
  // reads as "Paused" so the badge never lies about the microphone.
  const muted = voice.userMuted;
  const paused = voice.suspended && !voice.userMuted;
  // What the second chip line says. A mic that was never enabled is "off", not
  // "paused", and only a mute the player chose says Muted.
  const projection = muted
    ? 'Muted'
    : voice.transmitting
      ? 'Talking'
      : voice.indicator === 'off'
        ? 'Mic off'
        : voice.indicator === 'denied'
          ? 'Blocked'
          : voice.indicator === 'unavailable'
            ? 'No mic'
            : paused
              ? 'Paused'
              : RANGE_SHORT[voice.range];

  // A menu or modal opening mid-hold must never leave the microphone latched.
  useEffect(() => {
    if (open) return;
    pointerRef.current = null;
    setHeld(false);
  }, [open]);

  useEffect(
    () => () => {
      pointerRef.current = null;
      onMicRelease();
    },
    [onMicRelease]
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const chipTone = voice.transmitting
    ? 'll-voice__chip--live'
    : muted || paused || silent || blocked
      ? 'll-voice__chip--quiet'
      : '';

  return (
    <div className="ll-voice" ref={wrapRef} style={{ ['--ll-accent' as string]: accent } as React.CSSProperties}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Voice: ${status}, ${micMode.label}, range ${range.label}. ${
          open ? 'Close' : 'Open'
        } voice controls.`}
        data-state={
          voice.transmitting ? 'transmitting' : muted ? 'muted' : paused ? 'paused' : silent ? 'silent' : 'ready'
        }
        className={cx('ll-focus ll-hud-panel ll-voice__chip', chipTone, held && 'ring-1 ring-white/70')}
      >
                  <span className="ll-voice__signal" aria-hidden="true">
          {blocked || muted || paused || silent ? (
            <MicOff className="ll-voice__icon" />
          ) : (
            <Mic className="ll-voice__icon" />
          )}
        </span>
        <span className="ll-voice__chip-text">
          {showLabel ? (
            <>
              <span className="ll-voice__mode">{MODE_SHORT[voice.micMode] ?? micMode.label}</span>
              <span className="ll-voice__projection">{projection}</span>
            </>
          ) : (
            <span className="ll-voice__mode">{RANGE_SHORT[voice.range]}</span>
          )}
        </span>
        <ChevronDown className={cx('ll-voice__caret', open && 'll-voice__caret--open')} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Voice controls"
          className="ll-popover ll-voice__panel"
          data-hud="voice-panel"
        >
          <div className="ll-voice__head">
            <div className="min-w-0">
              <p className="ll-voice__title">Voice</p>
              <p className="ll-voice__sub">
                {status} · {micMode.label}
                {voice.muted || voice.userMuted ? ' · muted' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close voice controls"
              className="ll-focus ll-voice__close"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            aria-pressed={muted}
            onClick={() => onToggleMute(!muted)}
            className={cx('ll-focus ll-voice__mute', muted && 'll-voice__mute--on')}
          >
            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            {muted ? 'Mic muted — tap to unmute' : 'Mute microphone'}
          </button>

          <div className="ll-voice__group">
            <span className="ll-voice__group-label">Activation</span>
            <div className="ll-voice__grid ll-voice__grid--2" role="group" aria-label="Microphone activation mode">
              {MIC_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={voice.micMode === mode}
                  onClick={() => {
                    onMicRelease();
                    onMicModeChange(mode);
                  }}
                  className={cx('ll-focus ll-voice__option', voice.micMode === mode && 'll-voice__option--on')}
                >
                  {MIC_MODE_INFO[mode].label}
                </button>
              ))}
            </div>
          </div>

          <div className="ll-voice__group">
            <span className="ll-voice__group-label">
              Projection
              <span className="ll-voice__hint">{range.meters ? `${range.meters} m` : 'silent'}</span>
            </span>
            <div className="ll-voice__grid ll-voice__grid--4" role="group" aria-label="Voice range">
              {VOICE_RANGES.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  aria-pressed={voice.range === entry}
                  onClick={() => onRangeChange(entry)}
                  className={cx('ll-focus ll-voice__option', voice.range === entry && 'll-voice__option--on')}
                >
                  {RANGE_SHORT[entry] ?? VOICE_RANGE_INFO[entry].label}
                </button>
              ))}
            </div>
            <button type="button" onClick={onCycleRange} className="ll-focus ll-voice__cycle">
              Cycle projection ({range.meters ? `${range.meters} m` : 'silent'})
            </button>
          </div>

          {voice.micMode === 'open-mic' ? (
            <p className="ll-voice__note">
              Open Mic transmits whenever the projection is on and the mic is unmuted.
            </p>
          ) : voice.micMode === 'voice-activation' ? (
            <p className="ll-voice__note">
              Voice Activation listens continuously and opens the mic when it hears speech.
            </p>
          ) : voice.micMode === 'push-to-mute' ? (
            <p className="ll-voice__note">Push-to-Mute is normally live; hold the mic to go quiet.</p>
          ) : voice.micMode === 'toggle-to-talk' ? (
            <button
              type="button"
              aria-pressed={voice.transmitting}
              onClick={() => onMicPress()}
              className={cx('ll-focus ll-voice__talk', voice.transmitting && 'll-voice__talk--live')}
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              {voice.transmitting ? 'Tap to stop talking' : 'Tap to talk'}
            </button>
          ) : (
            <button
              type="button"
              aria-label="Push to talk. Hold to transmit."
              aria-pressed={voice.transmitting}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pointerRef.current = event.pointerId;
                setHeld(true);
                onMicPress();
              }}
              onPointerUp={() => {
                pointerRef.current = null;
                setHeld(false);
                onMicRelease();
              }}
              onPointerCancel={() => {
                pointerRef.current = null;
                setHeld(false);
                onMicRelease();
              }}
              onLostPointerCapture={() => {
                if (pointerRef.current === null) return;
                pointerRef.current = null;
                setHeld(false);
                onMicRelease();
              }}
              className={cx(
                'll-focus ll-voice__talk touch-none select-none',
                voice.transmitting && 'll-voice__talk--live'
              )}
            >
              {blocked ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              {blocked ? 'Microphone unavailable' : 'Hold to talk'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
            className="ll-focus ll-voice__settings"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            Audio &amp; voice settings
          </button>
        </div>
      )}
    </div>
  );
};
