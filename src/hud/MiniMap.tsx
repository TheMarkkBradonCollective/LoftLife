import React, { useEffect, useRef, useState } from 'react';
import { Building2, Map as MapIcon, Minus, Navigation, Plus } from 'lucide-react';
import { drawCityMap } from './cityMapDraw';
import { presentCityLabel } from '../game/cityLayout';

interface MiniMapProps {
  currentStreet: string;
  locationLabel: string;
  /** Floor / building detail for the current interior, when the player is inside. */
  floorLabel?: string | null;
  indoor?: boolean;
  poseRef: React.MutableRefObject<{ x: number; z: number; yaw: number; known: boolean }>;
  /** `sm` phones, `md` desktop, `lg` tablets. */
  size: 'sm' | 'md' | 'lg';
  onOpenMap: () => void;
  onOpenBuildingMap?: () => void;
}

const SIZES = {
  sm: { width: 132, height: 108 },
  md: { width: 208, height: 152 },
  lg: { width: 176, height: 136 },
} as const;

const ZOOM_LEVELS = [1, 1.6, 2.4];

/**
 * Live minimap of the generated street grid.
 *
 * It draws the same world the player is standing in: pose comes from the 3D
 * scene's player position, and the street/label text from the city layout. Zoom
 * is real map zoom (168 m → 70 m across), and the header carries the current
 * building floor so the map doubles as floor navigation. The full city map and
 * the building plan open from the map's own actions.
 */
export const MiniMap: React.FC<MiniMapProps> = ({
  currentStreet,
  locationLabel,
  floorLabel,
  indoor = false,
  poseRef,
  size,
  onOpenMap,
  onOpenBuildingMap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoomIndex, setZoomIndex] = useState(0);
  const zoomRef = useRef(ZOOM_LEVELS[0]);
  zoomRef.current = ZOOM_LEVELS[zoomIndex];
  const dims = SIZES[size];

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
          zoom: zoomRef.current,
        });
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [poseRef]);

  const where = locationLabel || presentCityLabel(currentStreet).title;
  const zoomLabel = ZOOM_LEVELS[zoomIndex] === 1 ? 'Wide' : ZOOM_LEVELS[zoomIndex] < 2 ? 'Close' : 'Street';

  return (
    <div className="ll-minimap" data-hud="minimap">
      <div
        className="ll-minimap__frame"
        style={{ width: `${dims.width}px`, height: `${dims.height}px` }}
      >
        <canvas ref={canvasRef} className="ll-minimap__canvas" aria-hidden="true" />
        <span className="ll-minimap__north" title="North is up">
          N
        </span>
        <span className="ll-minimap__zoom">{zoomLabel}</span>

        <div className="ll-minimap__zoom-buttons">
          <button
            type="button"
            onClick={() => setZoomIndex((value) => Math.min(ZOOM_LEVELS.length - 1, value + 1))}
            disabled={zoomIndex === ZOOM_LEVELS.length - 1}
            aria-label="Zoom in on the minimap"
            className="ll-focus ll-minimap__zoom-btn"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoomIndex((value) => Math.max(0, value - 1))}
            disabled={zoomIndex === 0}
            aria-label="Zoom out on the minimap"
            className="ll-focus ll-minimap__zoom-btn"
          >
            <Minus className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="ll-minimap__meta">
          <span className="ll-minimap__place" title={where}>
            <Navigation className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            {where}
          </span>
          {indoor && floorLabel ? (
            <span className="ll-minimap__floor" title={`Indoors · ${floorLabel}`}>
              {floorLabel}
            </span>
          ) : null}
        </div>
      </div>

      <div className="ll-minimap__actions">
        <button
          type="button"
          onClick={onOpenMap}
          aria-label={`Open the full city map. Current location: ${where}.`}
          className="ll-focus ll-minimap__action"
        >
          <MapIcon className="h-3 w-3" aria-hidden="true" />
          Map
        </button>
        {onOpenBuildingMap ? (
          <button
            type="button"
            onClick={onOpenBuildingMap}
            aria-label="Open the building plan for this floor"
            className="ll-focus ll-minimap__action"
          >
            <Building2 className="h-3 w-3" aria-hidden="true" />
            Floor
          </button>
        ) : null}
      </div>
    </div>
  );
};
