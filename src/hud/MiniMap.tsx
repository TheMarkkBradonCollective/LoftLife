import React, { useEffect, useMemo, useRef } from 'react';
import { MapPinned } from 'lucide-react';
import { drawCityMap } from './cityMapDraw';
import { presentCityLabel } from '../game/cityLayout';
import { drawBuildingMap, type MapScene } from './buildingMapDraw';
import { mapFriendsForScene, scenePoint } from '../../shared/building-map.mjs';
import type { MapRouteView, MapTarget } from '../components/BuildingMapModal';
import type { RemotePlayer } from '../net/realtime';

interface MiniMapProps {
  currentStreet: string;
  locationLabel: string;
  poseRef: React.MutableRefObject<{ x: number; z: number; yaw: number; known: boolean }>;
  presentation: 'mobile-portrait' | 'mobile-landscape' | 'tablet-portrait' | 'tablet-landscape' | 'desktop-browser' | 'desktop-app';
  onOpenMap: () => void;
  /** Present indoors: the same scene the full map uses. */
  buildingScene?: MapScene | null;
  buildingRoute?: MapRouteView | null;
  buildingTarget?: MapTarget | null;
  remotePlayers?: RemotePlayer[];
  suiteNumber?: string | null;
}

/**
 * Live minimap. Outdoors it draws the generated street grid; indoors it draws
 * the current building scene from the same canonical map data as the full map.
 */
export const MiniMap: React.FC<MiniMapProps> = ({
  currentStreet,
  locationLabel,
  poseRef,
  presentation,
  onOpenMap,
  buildingScene = null,
  buildingRoute = null,
  buildingTarget = null,
  remotePlayers = [],
  suiteNumber = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tablet = presentation.startsWith('tablet');
  const desktop = presentation.startsWith('desktop');
  const size = desktop ? 'w-52 h-40' : tablet ? 'w-44 h-36' : 'w-[132px] h-[132px]';
  const friends = useMemo(
    () =>
      buildingScene
        ? mapFriendsForScene(buildingScene, remotePlayers as never[], {
            viewerSuite: suiteNumber ?? undefined,
          })
        : [],
    [buildingScene, remotePlayers, suiteNumber]
  );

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
        if (buildingScene) {
          const point = scenePoint(buildingScene, pose);
          drawBuildingMap(ctx, width, height, {
            scene: buildingScene,
            mode: 'mini',
            pixelRatio,
            player: point ? { x: point.x, z: point.z, yaw: pose.yaw } : null,
            route: buildingRoute,
            destination:
              buildingTarget && buildingRoute?.ok && buildingRoute.destinationPoint
                ? buildingRoute.destinationPoint
                : null,
            friends: friends.map((friend) => ({ x: friend.x, z: friend.z, yaw: friend.yaw })),
          });
        } else {
          drawCityMap(ctx, width, height, {
            mode: 'mini',
            pose: { x: pose.x, z: pose.z, yaw: pose.yaw },
            pixelRatio,
          });
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [poseRef, buildingScene, buildingRoute, buildingTarget, friends]);

  const where = locationLabel || presentCityLabel(currentStreet).title;
  const floorLabel = buildingScene
    ? buildingScene.kind === 'suite'
      ? `Suite ${buildingScene.suiteNumber ?? ''}`.trim()
      : buildingScene.level === 1
        ? 'Level 1'
        : `Level ${buildingScene.level}`
    : null;

  return (
    <button
      type="button"
      onClick={onOpenMap}
      aria-label={`Open map. Current location: ${where}.`}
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
      {floorLabel && (
        <span className="ll-hud-chip absolute right-1.5 top-1 text-[10px] font-bold">
          {floorLabel}
        </span>
      )}
      <span className="ll-hud-sub mt-1 block text-[12px] leading-tight">{where}</span>
    </button>
  );
};
