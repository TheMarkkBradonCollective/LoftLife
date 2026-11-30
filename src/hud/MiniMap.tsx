import React, { useEffect, useRef } from 'react';
import { MapPinned } from 'lucide-react';
import { drawCityMap } from './cityMapDraw';
import { presentCityLabel } from '../game/cityLayout';

interface MiniMapProps {
  currentStreet: string;
  locationLabel: string;
  poseRef: React.MutableRefObject<{ x: number; z: number; yaw: number; known: boolean }>;
  presentation: 'mobile-portrait' | 'mobile-landscape' | 'tablet-portrait' | 'tablet-landscape' | 'desktop-browser' | 'desktop-app';
  onOpenMap: () => void;
}

/** Live minimap of the generated street grid. Opens the full city map. */
export const MiniMap: React.FC<MiniMapProps> = ({ currentStreet, locationLabel, poseRef, presentation, onOpenMap }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tablet = presentation.startsWith('tablet');
  const desktop = presentation.startsWith('desktop');
  const size = desktop ? 'w-52 h-40' : tablet ? 'w-44 h-36' : 'w-[132px] h-[132px]';

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const rect = canvas.getBoundingClientRect();
        const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.max(1, Math.floor(rect.width * pixelRatio));
        const height = Math.max(1, Math.floor(rect.height * pixelRatio));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const pose = poseRef.current;
        drawCityMap(ctx, width, height, {
          mode: 'mini',
          pose: { x: pose.x, z: pose.z, yaw: pose.yaw },
          pixelRatio,
        });
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [poseRef]);

  const where = locationLabel || presentCityLabel(currentStreet).title;
  return (
    <button
      type="button"
      onClick={onOpenMap}
      aria-label={`Open city map. Current location: ${where}.`}
      title="Open full map"
      className={`ll-focus ll-minimap fixed z-40 text-left ${size.split(' ')[0]}`}
      style={{
        top: desktop ? '112px' : 'calc(116px + var(--ll-safe-top, 0px))',
        left: 'calc(12px + var(--ll-safe-left, 0px))',
      }}
    >
      <span className={`ll-minimap__frame ${size}`}>
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </span>
      <span className="ll-hud-chip absolute left-1.5 top-1 text-[10px] uppercase tracking-[0.16em]">
        <MapPinned className="h-3 w-3" aria-hidden="true" />
        Map
      </span>
      <span className="ll-hud-sub mt-1 block text-[12px] leading-tight">{where}</span>
    </button>
  );
};
