import React, { useCallback, useRef, useState } from 'react';
import { hudAnchorStyle } from '../../shared/hud-layout.mjs';
import { HudElementId, ResolvedHudElement } from './hudLayoutTypes';

interface HudElementProps {
  id: HudElementId;
  element: ResolvedHudElement;
  children: React.ReactNode;
  className?: string;
  /** z-index for the fixed wrapper. */
  layer?: number;
  /** Arrange mode from the customization panel: the element can be dragged. */
  draggable?: boolean;
  /** The player's saved offset for this element, before drag. */
  baseOffset: { x: number; y: number };
  /** New absolute saved offset while dragging (base + drag delta). */
  onDrag?: (id: HudElementId, offset: { x: number; y: number }) => void;
}

const ORIGIN: Record<string, string> = {
  'top-left': 'top left',
  'top-right': 'top right',
  'bottom-left': 'bottom left',
  'bottom-right': 'bottom right',
  'bottom-center': 'bottom center',
};

/**
 * Anchored HUD wrapper.
 *
 * Placement comes from the saved layout (anchor + drag delta), never from a
 * hardcoded screen coordinate, so a rotated phone or a resized window keeps the
 * element where the player put it. In arrange mode the element itself is the
 * drag handle and reports an absolute saved offset back to the layout hook.
 */
export const HudElement: React.FC<HudElementProps> = ({
  id,
  element,
  children,
  className,
  layer = 40,
  draggable = false,
  baseOffset,
  onDrag,
}) => {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number } | null>(null);
  const anchorStyle = hudAnchorStyle(element.anchor, element.offset) as React.CSSProperties & {
    transform?: string;
  };

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!draggable) return;
      // Let buttons inside the element keep working while arranging.
      if ((event.target as HTMLElement).closest('button,a,input,select,textarea')) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
      setDragging(true);
      event.preventDefault();
    },
    [draggable]
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const dx = Math.round(event.clientX - drag.startX);
      const dy = Math.round(event.clientY - drag.startY);
      onDrag?.(id, { x: baseOffset.x + dx, y: baseOffset.y + dy });
    },
    [baseOffset.x, baseOffset.y, id, onDrag]
  );

  const endDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  }, []);

  if (!element.enabled) return null;

  return (
    <div
      className={className}
      data-hud-element={id}
      data-hud-dragging={dragging ? 'true' : undefined}
      style={{
        position: 'fixed',
        zIndex: layer,
        ...anchorStyle,
        transform: `${anchorStyle.transform ?? ''} scale(${element.scale / 100})`.trim(),
        transformOrigin: ORIGIN[element.anchor] ?? 'center',
        opacity: element.opacity,
        touchAction: draggable ? 'none' : undefined,
        pointerEvents: draggable ? 'auto' : undefined,
        cursor: draggable ? (dragging ? 'grabbing' : 'grab') : undefined,
        outline: draggable ? '1px dashed rgba(255,255,255,0.4)' : undefined,
        outlineOffset: draggable ? '4px' : undefined,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {children}
      {draggable && (
        <span className="ll-hud-arrange-tag" aria-hidden="true">
          Drag
        </span>
      )}
    </div>
  );
};
