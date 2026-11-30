import * as THREE from 'three';
import { resolveInteriorZone } from '../../shared/interior-zones.mjs';
import {
  acousticZoneAt,
  audibleGain,
  deckMix,
  livePosition,
  youtubeThumbnailUrl,
} from '../../shared/media.mjs';
import { listMediaRigs, type MediaRigSnapshot } from './mediaRigs';

export interface MediaDeckView {
  videoId: string | null;
  status: 'playing' | 'paused' | 'stopped' | string;
  position?: number;
  offsetSec?: number;
}

export interface MediaDeviceView {
  deviceId: string;
  spaceId: string;
  kind?: string;
  presentation?: string;
  masterVolume?: number;
  crossfade?: number;
  deckA?: MediaDeckView | null;
  deckB?: MediaDeckView | null;
  receivedAt?: number;
}

interface ZoneBox {
  id: string;
  parent?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface Frame {
  camera: THREE.Camera;
  scene: THREE.Scene;
  listener: { x: number; z: number };
  /** Path id from the nested-zone system, e.g. city/hotel/suite/bath. */
  listenerZone?: string;
  zones?: ZoneBox[];
  spaceId: string;
  devices: Record<string, MediaDeviceView>;
  personalVolume: number;
  personalMuted: boolean;
  /** A tap in the panel counts as the user gesture that unlocks sound. */
  forceUnmuted?: boolean;
  onUnmute?: () => void;
  lowPower: boolean;
  delta: number;
  now: number;
}

interface Slot {
  key: string;
  host: HTMLDivElement;
  mount: HTMLDivElement;
  player: YtPlayer | null;
  videoId: string | null;
  ready: boolean;
  failed: boolean;
  mode: 'screen' | 'dock';
  volume: number;
  applied: number;
  lastSeek: number;
  idle: number;
}

interface YtPlayer {
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  setVolume(volume: number): void;
  getCurrentTime(): number;
  destroy(): void;
}

declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, opts: unknown) => YtPlayer };
    onYouTubeIframeAPIReady?: () => void;
  }
}

const _corner = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _screenPos = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

function parentRoom(zone: string) {
  const parts = zone.split('/').filter(Boolean);
  while (parts.length && (parts.at(-1) === 'bath' || parts.at(-1) === 'closet')) parts.pop();
  return parts.join('/') || zone;
}

function zoneAt(frame: Frame, spaceId: string, x: number, z: number) {
  if (frame.zones && frame.zones.length > 0 && frame.listenerZone) {
    return resolveInteriorZone(frame.listenerZone, x, z, frame.zones, parentRoom(frame.listenerZone));
  }
  return acousticZoneAt(spaceId, x, z);
}

function listenerAt(frame: Frame) {
  return frame.listenerZone || acousticZoneAt(frame.spaceId, frame.listener.x, frame.listener.z);
}

let apiPromise: Promise<boolean> | null = null;

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(true);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const previous = window.onYouTubeIframeAPIReady;
      const finish = () => {
        previous?.();
        resolve(Boolean(window.YT?.Player));
      };
      window.onYouTubeIframeAPIReady = finish;
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
      window.setTimeout(() => resolve(Boolean(window.YT?.Player)), 12000);
    });
  }
  return apiPromise;
}

/**
 * Nearest screens get a real YouTube iframe aligned to the mesh. Everyone else
 * gets a thumbnail. Audio devices use a minimized official player. Volume is
 * pushed with setVolume because iframe audio cannot enter WebAudio.
 */
export class MediaStage {
  private root: HTMLDivElement;
  private dock: HTMLDivElement;
  private slots = new Map<string, Slot>();
  private thumbs = new Map<string, THREE.Texture>();
  private loader = new THREE.TextureLoader();
  private raycaster = new THREE.Raycaster();
  private unmuted = false;
  private unmute!: HTMLButtonElement;
  private onUnmute: (() => void) | null = null;
  private occlusionTick = 0;
  private blocked = new Set<string>();

  constructor(mount: HTMLElement) {
    this.root = document.createElement('div');
    this.root.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:4;';
    this.dock = document.createElement('div');
    this.dock.style.cssText =
      'position:absolute;left:50%;bottom:max(12px, env(safe-area-inset-bottom));transform:translateX(-50%);display:none;gap:8px;align-items:flex-end;pointer-events:auto;z-index:5;';
    this.unmute = document.createElement('button');
    this.unmute.type = 'button';
    this.unmute.textContent = 'Tap to unmute';
    this.unmute.style.cssText =
      'position:absolute;left:50%;bottom:max(88px, calc(env(safe-area-inset-bottom) + 76px));transform:translateX(-50%);display:none;border:0;border-radius:14px;background:linear-gradient(135deg,#f472b6,#a78bfa 50%,#38bdf8);color:#ffffff;font:600 14px/1 "Plus Jakarta Sans", sans-serif;padding:12px 16px;pointer-events:auto;z-index:6;';
    this.unmute.addEventListener('click', () => {
      this.unmuted = true;
      this.unmute.style.display = 'none';
      this.onUnmute?.();
    });
    this.root.appendChild(this.unmute);
    this.root.appendChild(this.dock);
    mount.appendChild(this.root);
    this.loader.setCrossOrigin('anonymous');
  }

  /** A tap from the player. Mobile autoplay starts muted until this. */
  setUnmuted(value: boolean) {
    this.unmuted = value;
  }

  get unmutedByUser() {
    return this.unmuted;
  }

  update(frame: Frame) {
    if (frame.forceUnmuted) this.unmuted = true;
    this.onUnmute = frame.onUnmute ?? null;
    const rigs = listMediaRigs(frame.spaceId);
    const listenerZone = listenerAt(frame);
    const wanted = new Set<string>();
    const tvCandidates: { rig: MediaRigSnapshot; gain: number; dist: number; device: MediaDeviceView }[] = [];

    for (const rig of rigs) {
      const device = frame.devices[rig.deviceId];
      if (!device?.deckA?.videoId && !device?.deckB?.videoId) {
        this.paint(rig, null, false);
        rig.group.userData.loftPlaying = false;
        continue;
      }
      const dist = Math.hypot(frame.listener.x - rig.x, frame.listener.z - rig.z);
      const sourceZone = zoneAt(frame, rig.spaceId, rig.x, rig.z);
      // Picture stays up when this listener is muted. Range and walls decide
      // whether a player exists; personal volume only changes setVolume.
      const gain = audibleGain({
        distance: dist,
        listenerZone,
        sourceZone,
        master: device.masterVolume,
        personal: 100,
        muted: false,
      });
      if (rig.kind === 'tv') {
        tvCandidates.push({ rig, gain, dist, device });
      }
    }

    tvCandidates.sort((a, b) => a.dist - b.dist);
    const liveTvs = tvCandidates.filter((entry) => entry.gain > 0).slice(0, frame.lowPower ? 1 : 2);
    const liveIds = new Set(liveTvs.map((entry) => entry.rig.deviceId));

    this.occlusionTick += frame.delta;
    if (this.occlusionTick > 0.3) {
      this.occlusionTick = 0;
      this.blocked.clear();
      if (!frame.lowPower) {
        for (const entry of liveTvs) {
          if (entry.rig.screen && this.visuallyBlocked(frame, entry.rig)) this.blocked.add(entry.rig.deviceId);
        }
      }
    }

    let docked = false;
    for (const entry of tvCandidates) {
      const playing = entry.device.deckA?.status === 'playing';
      const eligible = liveIds.has(entry.rig.deviceId);
      entry.rig.group.userData.loftPlaying = Boolean(playing && entry.gain > 0);
      const key = `tv:${entry.rig.deviceId}`;
      const blocked = this.blocked.has(entry.rig.deviceId);
      // A wall in front of the screen hides the iframe. The official player
      // stays in the dock so the muffled audio keeps playing.
      const placed = eligible && !blocked && entry.rig.screen ? this.placeOnScreen(frame, entry.rig, key) : false;
      const nearest = liveTvs[0]?.rig.deviceId === entry.rig.deviceId;
      if (placed) {
        this.syncSlot(frame, key, entry.device, 'a', 1);
        wanted.add(key);
      } else if (eligible && (nearest || blocked)) {
        this.placeDock(key, 220, 124);
        this.syncSlot(frame, key, entry.device, 'a', 1);
        wanted.add(key);
        docked = true;
      }
      this.paint(entry.rig, entry.device.deckA?.videoId ?? null, placed);
    }

    const audio = frame.devices[`audio:${frame.spaceId}`];
    if (audio) {
      const speakers = rigs.filter((rig) => rig.deviceId === audio.deviceId);
      let nearest = Infinity;
      let source = listenerAt(frame);
      for (const rig of speakers) {
        const dist = Math.hypot(frame.listener.x - rig.x, frame.listener.z - rig.z);
        if (dist < nearest) {
          nearest = dist;
          source = zoneAt(frame, rig.spaceId, rig.x, rig.z);
        }
      }
      const hear = (mix: number) =>
        audibleGain({
          distance: nearest,
          listenerZone,
          sourceZone: source,
          master: audio.masterVolume,
          personal: 100,
          muted: false,
          mix,
        });
      if (audio.deckA?.videoId && hear(deckMix(audio, 'a')) > 0) {
        this.placeDock(`audio:${audio.deviceId}:a`, 168, 94);
        this.syncSlot(frame, `audio:${audio.deviceId}:a`, audio, 'a', deckMix(audio, 'a'));
        wanted.add(`audio:${audio.deviceId}:a`);
        docked = true;
      }
      if (audio.presentation === 'dj' && audio.deckB?.videoId && hear(deckMix(audio, 'b')) > 0) {
        this.placeDock(`audio:${audio.deviceId}:b`, 168, 94);
        this.syncSlot(frame, `audio:${audio.deviceId}:b`, audio, 'b', deckMix(audio, 'b'));
        wanted.add(`audio:${audio.deviceId}:b`);
        docked = true;
      }
    }

    for (const [key, slot] of this.slots) {
      if (wanted.has(key)) {
        slot.idle = 0;
        continue;
      }
      slot.idle += frame.delta;
      slot.host.style.display = 'none';
      if (slot.ready && slot.player) {
        try { slot.player.pauseVideo(); } catch { /* player may already be gone */ }
      }
      if (slot.idle > 8) this.destroySlot(key);
    }
    this.dock.style.display = docked ? 'flex' : 'none';
    this.unmute.style.display = wanted.size > 0 && !this.unmuted ? 'block' : 'none';
  }

  dispose() {
    for (const key of [...this.slots.keys()]) this.destroySlot(key);
    this.root.remove();
    for (const texture of this.thumbs.values()) texture.dispose();
  }

  private placeOnScreen(frame: Frame, rig: MediaRigSnapshot, key: string) {
    const screen = rig.screen;
    if (!screen) return false;
    const slot = this.slot(key, 'screen');
    const width = this.root.clientWidth || 1;
    const height = this.root.clientHeight || 1;
    screen.updateWorldMatrix(true, false);
    const hw = rig.screenWidth / 2;
    const hh = rig.screenHeight / 2;
    const local = [
      [-hw, -hh, 0.03],
      [hw, -hh, 0.03],
      [hw, hh, 0.03],
      [-hw, hh, 0.03],
    ];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let behind = 0;
    for (const [x, y, z] of local) {
      _corner.set(x, y, z).applyMatrix4(screen.matrixWorld).project(frame.camera);
      if (_corner.z < -1 || _corner.z > 1) behind += 1;
      const px = (_corner.x * 0.5 + 0.5) * width;
      const py = (-_corner.y * 0.5 + 0.5) * height;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
    _normal.set(0, 0, 1).transformDirection(screen.matrixWorld);
    screen.getWorldPosition(_screenPos);
    _toCam.copy(frame.camera.position).sub(_screenPos).normalize();
    const facing = _normal.dot(_toCam);
    const rectW = maxX - minX;
    const rectH = maxY - minY;
    if (behind > 0 || facing < 0.25 || rectW < 36 || rectH < 24 || rectW > width * 1.3) {
      slot.host.style.display = 'none';
      return false;
    }
    slot.host.style.display = 'block';
    slot.host.style.left = `${minX}px`;
    slot.host.style.top = `${minY}px`;
    slot.host.style.width = `${rectW}px`;
    slot.host.style.height = `${rectH}px`;
    if (slot.host.parentElement !== this.root) this.root.appendChild(slot.host);
    return true;
  }

  private placeDock(key: string, width: number, height: number) {
    const slot = this.slot(key, 'dock');
    slot.host.style.display = 'block';
    slot.host.style.position = 'relative';
    slot.host.style.left = 'auto';
    slot.host.style.top = 'auto';
    slot.host.style.width = `${width}px`;
    slot.host.style.height = `${height}px`;
    if (slot.host.parentElement !== this.dock) this.dock.appendChild(slot.host);
  }

  private slot(key: string, mode: 'screen' | 'dock') {
    let slot = this.slots.get(key);
    if (!slot) {
      const host = document.createElement('div');
      host.style.cssText = 'position:absolute;overflow:hidden;border-radius:4px;background:#07090c;pointer-events:none;';
      const mount = document.createElement('div');
      mount.style.cssText = 'width:100%;height:100%;';
      host.appendChild(mount);
      slot = {
        key,
        host,
        mount,
        player: null,
        videoId: null,
        ready: false,
        failed: false,
        mode,
        volume: 0,
        applied: -1,
        lastSeek: -1,
        idle: 0,
      };
      this.slots.set(key, slot);
    }
    slot.mode = mode;
    return slot;
  }

  private syncSlot(frame: Frame, key: string, device: MediaDeviceView, deck: 'a' | 'b', mix: number) {
    const slot = this.slots.get(key);
    const source = deck === 'b' ? device.deckB : device.deckA;
    if (!slot || !source?.videoId) return;
    const rigs = listMediaRigs(frame.spaceId).filter((rig) => rig.deviceId === device.deviceId);
    let nearest = Infinity;
    let zone = listenerAt(frame);
    if (rigs.length === 0) nearest = 1;
    for (const rig of rigs) {
      const dist = Math.hypot(frame.listener.x - rig.x, frame.listener.z - rig.z);
      if (dist < nearest) {
        nearest = dist;
        zone = zoneAt(frame, rig.spaceId, rig.x, rig.z);
      }
    }
    const target = audibleGain({
      distance: nearest,
      listenerZone: listenerAt(frame),
      sourceZone: zone,
      master: device.masterVolume,
      personal: frame.personalVolume,
      muted: frame.personalMuted || !this.unmuted,
      mix,
    });
    const position = livePosition(source, device.receivedAt, frame.now);
    if (slot.videoId !== source.videoId) {
      slot.videoId = source.videoId;
      slot.ready = false;
      slot.failed = false;
      slot.lastSeek = position;
      void this.attach(slot, source.videoId, position);
    }
    slot.volume += (target - slot.volume) * (1 - Math.exp(-6 * Math.max(0.016, frame.delta)));
    if (!slot.ready || !slot.player) return;
    const player = slot.player;
    try {
      if (Math.abs(slot.volume - slot.applied) >= 1) {
        player.setVolume(Math.round(slot.volume));
        slot.applied = slot.volume;
      }
      if (this.unmuted && !frame.personalMuted && slot.volume > 0) player.unMute();
      else player.mute();
      if (source.status === 'playing') player.playVideo();
      else player.pauseVideo();
      const current = player.getCurrentTime?.() ?? position;
      if (Math.abs(current - position) > 1.6 && Math.abs(slot.lastSeek - position) > 0.4) {
        player.seekTo(position, true);
        slot.lastSeek = position;
      }
    } catch {
      slot.failed = true;
    }
  }

  private async attach(slot: Slot, videoId: string, start: number) {
    const ok = await loadYouTubeApi();
    if (!ok || !window.YT?.Player || slot.videoId !== videoId) {
      slot.failed = !ok;
      return;
    }
    if (!slot.player) {
      const mount = document.createElement('div');
      mount.style.cssText = 'width:100%;height:100%;';
      slot.host.replaceChildren(mount);
      slot.mount = mount;
      slot.player = new window.YT.Player(mount, {
        videoId,
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          origin: window.location.origin,
          start: Math.max(0, Math.floor(start)),
        },
        events: {
          onReady: () => {
            slot.ready = true;
          },
          onError: () => {
            slot.failed = true;
          },
        },
      });
      return;
    }
    slot.player.loadVideoById({ videoId, startSeconds: Math.max(0, Math.floor(start)) });
    slot.ready = true;
    slot.lastSeek = start;
  }

  private visuallyBlocked(frame: Frame, rig: MediaRigSnapshot) {
    const screen = rig.screen;
    if (!screen) return false;
    screen.getWorldPosition(_screenPos);
    _rayDir.copy(_screenPos).sub(frame.camera.position);
    const distance = _rayDir.length();
    if (distance < 0.4) return false;
    _rayDir.multiplyScalar(1 / distance);
    this.raycaster.set(frame.camera.position, _rayDir);
    this.raycaster.far = distance - 0.25;
    const hits = this.raycaster.intersectObjects(frame.scene.children, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      if (hit.object === screen || rig.group.getObjectById(hit.object.id)) return false;
      const material = (hit.object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      const mat = Array.isArray(material) ? material[0] : material;
      if (mat && 'opacity' in mat && mat.transparent && (mat.opacity ?? 1) < 0.2) continue;
      return true;
    }
    return false;
  }

  private paint(rig: MediaRigSnapshot, videoId: string | null, covered: boolean) {
    const screen = rig.screen as THREE.Mesh | null;
    const material = screen?.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | undefined;
    if (!screen || !material || Array.isArray(screen.material)) return;
    if (covered || !videoId) {
      if (screen.userData.loftOriginalMap && 'map' in material) {
        material.map = screen.userData.loftOriginalMap as THREE.Texture;
        material.needsUpdate = true;
      }
      return;
    }
    const url = youtubeThumbnailUrl(videoId) as string | null;
    if (!url) return;
    if (!screen.userData.loftOriginalMap && 'map' in material && material.map) {
      screen.userData.loftOriginalMap = material.map;
    }
    let texture = this.thumbs.get(videoId);
    if (!texture) {
      texture = this.loader.load(url);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.thumbs.set(videoId, texture);
    }
    if ('map' in material && material.map !== texture) {
      material.map = texture;
      if ('emissiveMap' in material) {
        material.emissiveMap = texture;
        material.emissive?.set?.('#ffffff');
        material.emissiveIntensity = 0.65;
      }
      material.needsUpdate = true;
    }
  }

  private destroySlot(key: string) {
    const slot = this.slots.get(key);
    if (!slot) return;
    try { slot.player?.destroy(); } catch { /* already detached */ }
    slot.host.remove();
    this.slots.delete(key);
  }
}
