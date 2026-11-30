import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, Square, Volume2, VolumeX, X } from 'lucide-react';
import { parseYouTubeVideoId } from '../../shared/media.mjs';

export interface MediaPanelTarget {
  deviceId: string;
  spaceId: string;
  kind: 'tv' | 'speaker' | 'dj';
  prompt: string;
  label: string;
}

interface QueueItem {
  videoId: string;
  addedByName?: string;
}

interface DeckView {
  videoId: string | null;
  status: string;
  position?: number;
  queue?: QueueItem[];
}

export interface MediaPanelDevice {
  deviceId: string;
  presentation?: string;
  masterVolume?: number;
  crossfade?: number;
  controller?: { name?: string } | null;
  deckA?: DeckView | null;
  deckB?: DeckView | null;
}

export interface MediaCommand {
  action: string;
  spaceId: string;
  deviceId?: string;
  input?: string;
  seconds?: number;
  index?: number;
  volume?: number;
  deck?: 'a' | 'b';
  crossfade?: number;
  presentation?: 'dj';
  source?: 'youtube';
}

const RECENT_KEY = 'loftlife.media.recent';

function readRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

function remember(videoId: string) {
  const next = [videoId, ...readRecent().filter((id) => id !== videoId)].slice(0, 8);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
}

export const MediaPanel: React.FC<{
  target: MediaPanelTarget | null;
  device: MediaPanelDevice | null;
  error: string | null;
  personalVolume: number;
  personalMuted: boolean;
  onPersonalVolume: (volume: number) => void;
  onPersonalMuted: (muted: boolean) => void;
  onUnmutePlayback: () => void;
  onClose: () => void;
  onCommand: (command: MediaCommand) => void;
}> = ({
  target,
  device,
  error,
  personalVolume,
  personalMuted,
  onPersonalVolume,
  onPersonalMuted,
  onUnmutePlayback,
  onClose,
  onCommand,
}) => {
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>(readRecent);
  const [seek, setSeek] = useState(0);
  const [seeking, setSeeking] = useState(false);
  const [master, setMaster] = useState(80);
  const [fade, setFade] = useState(0);
  const dj = target?.kind === 'dj' || device?.presentation === 'dj';
  const deckA = device?.deckA ?? null;
  const deckB = device?.deckB ?? null;

  useEffect(() => {
    setNotice(null);
    setDraft('');
    setSeeking(false);
  }, [target?.deviceId]);

  useEffect(() => {
    if (!seeking) setSeek(deckA?.position ?? 0);
  }, [deckA?.position, seeking]);

  useEffect(() => {
    if (typeof device?.masterVolume === 'number') setMaster(device.masterVolume);
    if (typeof device?.crossfade === 'number') setFade(device.crossfade);
  }, [device?.masterVolume, device?.crossfade]);

  const title = target?.kind === 'dj' ? 'DJ' : target?.kind === 'speaker' ? 'Play music' : 'Watch TV';
  const send = (command: Omit<MediaCommand, 'spaceId' | 'deviceId'> & { deviceId?: string }) => {
    if (!target) return;
    onCommand({
      source: 'youtube',
      presentation: dj || target.kind === 'dj' ? 'dj' : undefined,
      ...command,
      spaceId: target.spaceId,
      deviceId: command.deviceId ?? target.deviceId,
    });
  };

  const submit = (raw: string, action: 'play' | 'enqueue', deck: 'a' | 'b' = 'a') => {
    const videoId = parseYouTubeVideoId(raw) as string | null;
    if (!videoId) {
      setNotice('Paste a YouTube link or an 11-character video id.');
      return;
    }
    setNotice(null);
    setRecent(remember(videoId));
    send({ action, input: videoId, deck });
    setDraft('');
  };

  const queue = useMemo(() => deckA?.queue ?? [], [deckA]);

  if (!target) return null;

  return (
    <section
      className="ll-build-sheet pointer-events-auto absolute inset-x-0 bottom-0 z-40 max-h-[78vh] overflow-y-auto rounded-t-3xl px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] text-[var(--ll-cream)] sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[min(420px,calc(100%-2rem))] sm:rounded-3xl"
      aria-label={title}
    >
      <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20 sm:hidden" />
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[var(--ll-lamp-soft)]">{title.toUpperCase()}</p>
          <h2 className="truncate text-lg font-semibold">{target.label}</h2>
          <p className="text-xs text-slate-400">
            {device?.controller?.name ? `${device.controller.name} has the controls` : 'Nobody is playing yet'}
            {deckA?.videoId ? ' · A track is on' : ''}
          </p>
        </div>
        <button type="button" onClick={onClose} className="ll-focus ll-glass grid h-11 w-11 place-items-center rounded-full" aria-label="Close">
          <X size={18} />
        </button>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit(draft, 'play', 'a');
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="YouTube link or video id"
          className="min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-4 py-3 text-base outline-none placeholder:text-white/50 focus:border-white/50"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
        />
        <button type="submit" className="ll-btn ll-btn--lamp min-h-0 px-4 py-3 text-sm">
          Play
        </button>
      </form>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => submit(draft, 'enqueue')} className="ll-focus ll-glass rounded-full px-3.5 py-2 text-sm font-bold">
          Add to queue
        </button>
        {dj && (
          <button type="button" onClick={() => submit(draft, 'play', 'b')} className="ll-focus ll-glass rounded-full px-3.5 py-2 text-sm font-bold">
            Load deck B
          </button>
        )}
      </div>

      {(notice || error) && <p className="mt-2 text-sm text-amber-200">{notice || error}</p>}

      <div className="mt-3 flex items-center gap-2">
        <button type="button" className="ll-focus ll-glass grid h-12 w-12 place-items-center rounded-full" aria-label={deckA?.status === 'playing' ? 'Pause' : 'Play'} onClick={() => send({ action: deckA?.status === 'playing' ? 'pause' : 'resume' })}>
          {deckA?.status === 'playing' ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="ll-focus ll-glass grid h-12 w-12 place-items-center rounded-full" aria-label="Stop" onClick={() => send({ action: 'stop' })}>
          <Square size={16} />
        </button>
        <button type="button" className="ll-focus ll-glass rounded-full px-3.5 py-2 text-sm font-bold" onClick={() => send({ action: 'skip' })}>
          Next
        </button>
        <button
          type="button"
          className="ll-btn ll-btn--lamp ml-auto min-h-0 px-3.5 py-2 text-sm"
          onClick={() => {
            onUnmutePlayback();
            onPersonalMuted(false);
          }}
        >
          Tap to unmute
        </button>
      </div>

      <label className="mt-3 block text-xs text-slate-400">
        Position
        <input
          type="range"
          min={0}
          max={Math.max(30, Math.ceil((deckA?.position ?? 0) + 30))}
          step={0.5}
          value={seek}
          className="mt-1 w-full accent-[var(--ll-lamp)]"
          onPointerDown={() => setSeeking(true)}
          onChange={(event) => setSeek(Number(event.target.value))}
          onPointerUp={() => {
            setSeeking(false);
            send({ action: 'seek', seconds: seek });
          }}
        />
      </label>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-xs text-slate-400">
          Room volume
          <input
            type="range"
            min={0}
            max={100}
            value={master}
            className="mt-1 w-full accent-[var(--ll-lamp)]"
            onChange={(event) => setMaster(Number(event.target.value))}
            onPointerUp={() => send({ action: 'volume', volume: master })}
          />
        </label>
        <label className="text-xs text-slate-400">
          Your volume
          <span className="float-right inline-flex items-center gap-1">
            <button type="button" aria-label={personalMuted ? 'Unmute yourself' : 'Mute yourself'} onClick={() => onPersonalMuted(!personalMuted)}>
              {personalMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={personalMuted ? 0 : personalVolume}
            className="mt-1 w-full accent-white"
            onChange={(event) => {
              onPersonalMuted(false);
              onPersonalVolume(Number(event.target.value));
            }}
          />
        </label>
      </div>

      {dj && (
        <label className="mt-3 block text-xs text-slate-400">
          Crossfade · A {Math.round((1 - fade) * 100)} / B {Math.round(fade * 100)}
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={fade}
            className="mt-1 w-full accent-[var(--ll-lamp)]"
            onChange={(event) => setFade(Number(event.target.value))}
            onPointerUp={() => send({ action: 'crossfade', crossfade: fade })}
          />
          <p className="mt-1 text-slate-500">Deck B {deckB?.videoId ? 'has a track' : 'is empty'} · {deckB?.status ?? 'stopped'}</p>
        </label>
      )}

      <div className="mt-4">
        <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400">QUEUE</p>
        {queue.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing queued.</p>
        ) : (
          <ul className="space-y-1">
            {queue.map((item, index) => (
              <li key={`${item.videoId}-${index}`} className="flex items-center gap-2 rounded-xl bg-white/5 px-2 py-2">
                <button type="button" className="min-w-0 flex-1 truncate text-left text-sm" title={item.videoId} onClick={() => send({ action: 'play', input: item.videoId })}>
                  {item.addedByName ? `${item.addedByName}'s pick` : `Queued clip ${index + 1}`}
                </button>
                <button type="button" className="rounded-lg px-2 py-2 text-xs text-slate-300" onClick={() => send({ action: 'dequeue', index })}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {recent.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400">RECENT ON THIS DEVICE</p>
          <div className="flex flex-wrap gap-2">
            {recent.map((id) => (
              <button key={id} type="button" title={id} className="rounded-full bg-white/10 px-3 py-2 text-xs" onClick={() => submit(id, 'play')}>
                Play again
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
