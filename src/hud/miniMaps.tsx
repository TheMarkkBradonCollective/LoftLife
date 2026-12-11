import React, { useEffect, useRef } from 'react';
import { drawCityMap } from './cityMapDraw';
import { ROOM_WIDTH, ROOM_DEPTH } from '../game/catalog';
import type { PlacedItem } from '../game/types';

/** Live room plan: boundary, placed furniture and the player's own marker. */
export const SuiteMiniMap: React.FC<{
  items: PlacedItem[];
  playerPoseRef: React.MutableRefObject<{ x: number; z: number; yaw: number }>;
}> = ({ items, playerPoseRef }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = ref.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const size = canvas.width;
      const pad = 18;
      const scale = (size - pad * 2) / Math.max(ROOM_WIDTH, ROOM_DEPTH);
      const roomLeft = pad + (ROOM_DEPTH - ROOM_WIDTH) * scale / 2;
      const roomTop = pad;
      const pxX = (gx: number) => roomLeft + gx * scale;
      const pxZ = (gz: number) => roomTop + gz * scale;
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = 'rgb(26,31,53)';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(248, 165, 194, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(roomLeft, roomTop, ROOM_WIDTH * scale, ROOM_DEPTH * scale);
      ctx.strokeStyle = 'rgba(148,184,158,0.18)';
      ctx.lineWidth = 1;
      for (let i = 1; i < Math.max(ROOM_WIDTH, ROOM_DEPTH); i += 2) {
        ctx.beginPath();
        ctx.moveTo(pxX(i), roomTop);
        ctx.lineTo(pxX(i), roomTop + ROOM_DEPTH * scale);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(roomLeft, pxZ(i));
        ctx.lineTo(roomLeft + ROOM_WIDTH * scale, pxZ(i));
        ctx.stroke();
      }
      for (const item of items) {
        ctx.fillStyle = item.color || 'rgb(124,154,130)';
        ctx.globalAlpha = item.wall ? 0.45 : 0.8;
        ctx.fillRect(pxX(item.gx), pxZ(item.gz), Math.max(4, scale * 1), Math.max(4, scale * 1));
      }
      ctx.globalAlpha = 1;
      const pose = playerPoseRef.current;
      const x = pxX(Math.max(0, Math.min(ROOM_WIDTH, pose.x + ROOM_WIDTH / 2)));
      const z = pxZ(Math.max(0, Math.min(ROOM_DEPTH, pose.z + ROOM_DEPTH / 2)));
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(-pose.yaw);
      ctx.fillStyle = 'rgb(244,114,182)';
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(-5, -5);
      ctx.lineTo(0, -2);
      ctx.lineTo(5, -5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [items, playerPoseRef]);
  return <canvas ref={ref} width={320} height={320} className="w-full rounded-xl border border-[var(--ll-lamp)]/20" />;
};

/** Compact live city plan; the full interactive map is one tap away. */
export const CityMiniMap: React.FC<{
  playerPoseRef: React.MutableRefObject<{ x: number; z: number; yaw: number }>;
}> = ({ playerPoseRef }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = ref.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.floor(420 * pixelRatio);
        const height = Math.floor(280 * pixelRatio);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        drawCityMap(ctx, width, height, {
          mode: 'full',
          pose: playerPoseRef.current,
          pixelRatio,
        });
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [playerPoseRef]);
  return <canvas ref={ref} className="aspect-[3/2] w-full rounded-xl border border-white/15" />;
};
