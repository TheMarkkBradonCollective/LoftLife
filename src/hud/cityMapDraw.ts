/**
 * Outdoor map drawing.
 *
 * The city map — streets, blocks, districts, landmarks and stops — has been
 * deleted and archived under `archive/map-data-2026-12-10/`. The map now draws
 * the empty ground surface and the player's position only, so it cannot show
 * data that no longer exists in the world.
 */

export interface MapPose {
  x: number;
  z: number;
  yaw: number;
}

interface DrawOptions {
  mode: 'mini' | 'full';
  pose: MapPose;
  /** Canvas pixels per CSS pixel, so labels stay readable on a phone. */
  pixelRatio?: number;
  /** Kept for the minimap zoom control. */
  zoom?: number;
}

export function drawCityMap(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawOptions
): void {
  const { mode, pose } = options;
  const dpr = options.pixelRatio ?? 1;
  const zoom = Math.max(0.6, Math.min(4, Number(options.zoom) || 1));

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#16130f';
  ctx.fillRect(0, 0, width, height);

  // One flat surface: no roads, blocks or landmarks.
  const pad = (mode === 'mini' ? 8 : 36) * dpr;
  ctx.fillStyle = '#2a2b27';
  ctx.fillRect(pad, pad, Math.max(1, width - pad * 2), Math.max(1, height - pad * 2));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1 * dpr;
  ctx.strokeRect(pad, pad, Math.max(1, width - pad * 2), Math.max(1, height - pad * 2));

  // Player arrow at the centre of the view.
  const px = mode === 'mini' ? width / 2 : width / 2;
  const py = mode === 'mini' ? height / 2 : height / 2;
  ctx.save();
  ctx.translate(px, py);
  // yaw 0 faces +Z, which is down on this map. Positive yaw turns toward +X.
  ctx.rotate(pose.yaw);
  ctx.fillStyle = '#f472b6';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 * dpr;
  ctx.beginPath();
  ctx.moveTo(0, 8 * dpr * zoom);
  ctx.lineTo(-5.5 * dpr * zoom, -6 * dpr * zoom);
  ctx.lineTo(0, -2.5 * dpr * zoom);
  ctx.lineTo(5.5 * dpr * zoom, -6 * dpr * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (mode === 'full') {
    ctx.fillStyle = 'rgba(214, 224, 214, 0.8)';
    ctx.font = `600 ${11 * dpr}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('EMPTY WORLD · NOTHING PLACED', width / 2, height - 14 * dpr);
  }
}
