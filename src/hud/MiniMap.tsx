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
      className={`ll-focus ll-surface fixed z-40 overflow-hidden rounded-2xl border border-white/20 text-left shadow-xl ${size}`}
      style={{
        top: desktop ? '64px' : 'calc(82px + var(--ll-safe-top, 0px))',
        left: 'calc(12px + var(--ll-safe-left, 0px))',
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-[var(--ll-night)]/92 px-2 py-1.5">
        <span className="min-w-0 truncate text-[12px] font-semibold text-white">{where}</span>
        <MapPinned className="h-3.5 w-3.5 shrink-0 text-[var(--ll-lamp)]" aria-hidden="true" />
      </div>
      <span className="absolute right-2 top-1.5 rounded-md bg-[var(--ll-night)]/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ll-lamp-soft)]">Map</span>
    </button>
  );
};
