import React, { useRef, useState } from 'react';
import { ArrowUp, FastForward, Hand, Mic, Sparkles } from 'lucide-react';
import { touchInput } from '../game/touchInput';
import type { PresentationMode } from '../ui/presentation';

type TouchLayout = Extract<
  PresentationMode,
  'mobile-portrait' | 'mobile-landscape' | 'tablet-portrait' | 'tablet-landscape'
>;

interface TouchControlsProps {
  /** Hidden while a modal is open so taps reach the dialog. */
  active: boolean;
  /** Drag-look is only meaningful in third-person Play View. */
  lookEnabled: boolean;
  voiceEnabled: boolean;
  /** Which touch presentation the controls belong to. */
  layout: TouchLayout;
  onEmote: () => void;
  onTalkStart: () => void;
  onTalkEnd: () => void;
}

const STICK_RADIUS = 46;

interface LayoutSpec {
  stick: { size: number; className: string };
  radius: number;
  actions: string;
  interact: number;
  secondary: number;
  lookPad: string;
}

/**
 * Every touch target gets its own arrangement: a portrait phone keeps controls
 * wrapped around the thumb arc above the tab bar, a landscape phone pushes them
 * to the outer edges, and tablets get larger, further-apart controls.
 */
const LAYOUTS: Record<TouchLayout, LayoutSpec> = {
  'mobile-portrait': {
    stick: { size: 118, className: 'left-[18px] bottom-[calc(78px+var(--ll-safe-bottom))]' },
    radius: STICK_RADIUS,
    actions: 'right-[16px] bottom-[calc(88px+var(--ll-safe-bottom))]',
    interact: 58,
    secondary: 46,
    lookPad: 'right-0 top-24 bottom-[200px] w-1/2',
  },
  'mobile-landscape': {
    stick: { size: 104, className: 'left-[16px] bottom-[14px]' },
    radius: 40,
    actions: 'right-[14px] top-1/2 -translate-y-1/2',
    interact: 54,
    secondary: 44,
    lookPad: 'right-0 top-16 bottom-0 w-1/2',
  },
  'tablet-portrait': {
    stick: { size: 138, className: 'left-[22px] bottom-[calc(22px+var(--ll-safe-bottom))]' },
    radius: 54,
    actions: 'right-[16px] bottom-[calc(22px+var(--ll-safe-bottom))]',
    interact: 64,
    secondary: 52,
    lookPad: 'right-0 top-28 bottom-[150px] w-[62%]',
  },
  'tablet-landscape': {
    stick: { size: 124, className: 'left-[20px] bottom-[18px]' },
    radius: 48,
    actions: 'right-[18px] bottom-[22px]',
    interact: 60,
    secondary: 48,
    lookPad: 'right-0 top-20 bottom-2 w-1/2',
  },
};

/**
 * Touch controls: a virtual stick, a drag-look pad and contextual buttons.
 * Everything feeds `touchInput`, which the viewport's render loop already reads,
 * so the movement and camera mechanics are unchanged by the redesign.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  active,
  lookEnabled,
  voiceEnabled,
  layout,
  onEmote,
  onTalkStart,
  onTalkEnd,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const stickPointer = useRef<number | null>(null);
  const lookPointer = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprint, setSprint] = useState(false);

  if (!active) return null;

  const spec = LAYOUTS[layout];

  const moveStick = (clientX: number, clientY: number) => {
    const rect = stickRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const distance = Math.hypot(dx, dy);
    const scale = distance > spec.radius ? spec.radius / distance : 1;
    const kx = dx * scale;
    const ky = dy * scale;
    setKnob({ x: kx, y: ky });
    touchInput.moveX = kx / spec.radius;
    touchInput.moveZ = ky / spec.radius;
  };

  const releaseStick = () => {
    stickPointer.current = null;
    setKnob({ x: 0, y: 0 });
    touchInput.moveX = 0;
    touchInput.moveZ = 0;
  };

  const toggleSprint = () => {
    const next = !sprint;
    setSprint(next);
    touchInput.sprint = next;
  };

  const knobSize = Math.round(spec.stick.size * 0.4);

  return (
    <>
      {/* Drag-look pad: sits under the action buttons, never over them */}
      {lookEnabled && (
        <div
          className={`fixed z-20 touch-none ${spec.lookPad}`}
          onPointerDown={(event) => {
            lookPointer.current = event.pointerId;
            lookLast.current = { x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (lookPointer.current !== event.pointerId) return;
            const dx = event.clientX - lookLast.current.x;
            const dy = event.clientY - lookLast.current.y;
            lookLast.current = { x: event.clientX, y: event.clientY };
            touchInput.lookDx += dx * 0.005;
            touchInput.lookDy += dy * 0.004;
          }}
          onPointerUp={() => {
            lookPointer.current = null;
          }}
          onPointerCancel={() => {
            lookPointer.current = null;
          }}
          aria-hidden="true"
        />
      )}

      {/* Virtual stick */}
      <div
        ref={stickRef}
        className={`ll-touch-stick fixed z-[25] touch-none ${spec.stick.className}`}
        style={{ width: spec.stick.size, height: spec.stick.size }}
        onPointerDown={(event) => {
          stickPointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          moveStick(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (stickPointer.current !== event.pointerId) return;
          moveStick(event.clientX, event.clientY);
        }}
        onPointerUp={releaseStick}
        onPointerCancel={releaseStick}
        aria-label="Movement stick"
        role="application"
      >
        <span className="ll-touch-stick__ring" aria-hidden="true" />
        <span className="ll-touch-stick__cross" aria-hidden="true" />
        <span className="ll-touch-stick__label">Move</span>
        <div
          className="ll-touch-stick__knob"
          style={{
            width: knobSize,
            height: knobSize,
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
        />
      </div>

      {/* Contextual buttons */}
      <div className={`fixed z-[25] flex flex-col items-end gap-2 ${spec.actions}`}>
        {voiceEnabled && (
          <button
            type="button"
            aria-label="Push to talk"
            className="ll-touch-action ll-touch-action--voice touch-none"
            style={{ width: spec.secondary, height: spec.secondary }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              onTalkStart();
            }}
            onPointerUp={onTalkEnd}
            onPointerCancel={onTalkEnd}
            onPointerLeave={onTalkEnd}
          >
            <Mic style={{ width: spec.secondary * 0.42, height: spec.secondary * 0.42 }} />
          </button>
        )}

        <button
          type="button"
          aria-label="Interact"
          className="ll-touch-action ll-touch-action--interact"
          style={{ width: spec.interact, height: spec.interact }}
          onClick={() => {
            touchInput.interact = true;
          }}
        >
          <Hand style={{ width: spec.interact * 0.44, height: spec.interact * 0.44 }} />
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Emote"
            className="ll-touch-action"
            style={{ width: spec.secondary, height: spec.secondary }}
            onClick={onEmote}
          >
            <Sparkles style={{ width: spec.secondary * 0.44, height: spec.secondary * 0.44 }} />
          </button>
          <button
            type="button"
            aria-label="Toggle sprint"
            aria-pressed={sprint}
            className="ll-touch-action"
            data-active={sprint ? 'true' : 'false'}
            style={{ width: spec.secondary, height: spec.secondary }}
            onClick={toggleSprint}
          >
            <FastForward style={{ width: spec.secondary * 0.44, height: spec.secondary * 0.44 }} />
          </button>
          <button
            type="button"
            aria-label="Jump"
            className="ll-touch-action"
            style={{ width: spec.secondary, height: spec.secondary }}
            onClick={() => {
              touchInput.jump = true;
            }}
          >
            <ArrowUp style={{ width: spec.secondary * 0.44, height: spec.secondary * 0.44 }} />
          </button>
        </div>
      </div>
    </>
  );
};
