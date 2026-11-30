import React, { useEffect, useRef, useState } from 'react';
import { Clapperboard, Music2, Sofa, Sparkles, MapPinned, Users } from 'lucide-react';
import { LoftMark, LoftWordmark } from './Mark';
import { CTA_SLOT, FEATURE_SLOTS, HERO_SLOT, type CrewSlotSpec } from './crew/crewData';
import type { CrewStage } from './crew/crewStage';

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('loftlife-reduce-motion')
  );
}

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Phones with very little memory, Save-Data, or no WebGL get the still posters. */
function liteMode() {
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get('crew') === 'lite') return true;
  if (params.get('crew') === '3d') return false;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData) return true;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return true;
  return !webglAvailable();
}

const StageContext = React.createContext<{
  register: (el: HTMLElement, spec: CrewSlotSpec, onReady: () => void) => () => void;
  lite: boolean;
} | null>(null);

/** A place on the page where a few characters stand. Shows a still until 3D is ready. */
const CrewSlot: React.FC<{ spec: CrewSlotSpec; className?: string; poster?: boolean; label: string }> = ({
  spec,
  className,
  poster = true,
  label,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const stage = React.useContext(StageContext);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !stage || stage.lite) return;
    return stage.register(el, spec, () => setReady(true));
  }, [stage, spec]);
  const showPoster = poster && (stage?.lite || !ready);
  return (
    <div ref={ref} className={`ll-crew-slot ${className ?? ''}`} role="img" aria-label={label} data-crew-slot={spec.id} data-ready={ready ? 'true' : 'false'}>
      {showPoster && (
        <img
          src={`/brand/crew/${spec.id}.webp`}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className={`ll-crew-poster ${stage?.lite ? 'll-crew-poster--lite' : ''}`}
          onError={(event) => {
            (event.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      )}
    </div>
  );
};

export const LandingPage: React.FC<{
  onSignIn: () => void;
  onGuest: () => void;
  guestForm: React.ReactNode;
  children?: React.ReactNode;
}> = ({ onSignIn, onGuest, guestForm, children }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const [lite] = useState(liteMode);
  const stageRef = useRef<CrewStage | null>(null);
  const pending = useRef<{ el: HTMLElement; spec: CrewSlotSpec; onReady: () => void; off?: () => void }[]>([]);
  const [scrolled, setScrolled] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const guest = () => {
    mainRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    onGuest();
  };

  useEffect(() => {
    if (lite || !canvasRef.current) return;
    let cancelled = false;
    // Three.js and the character rig load after the page has painted.
    const start = () =>
      import('./crew/crewStage')
        .then(({ CrewStage }) => {
          if (cancelled || !canvasRef.current) return;
          const coarse = window.matchMedia('(pointer: coarse)').matches;
          const stage = new CrewStage(canvasRef.current, {
            reducedMotion: prefersReducedMotion(),
            pixelRatioCap: coarse ? 1.5 : 1.75,
            clipTop: () => barRef.current?.getBoundingClientRect().bottom ?? 0,
          });
          stageRef.current = stage;
          for (const entry of pending.current) entry.off = stage.register(entry.el, entry.spec, entry.onReady);
          if (new URLSearchParams(window.location.search).get('dev') === 'crew-posters') {
            (window as Window & { __LOFTLIFE_CREW__?: CrewStage }).__LOFTLIFE_CREW__ = stage;
          }
        })
        .catch((error) => console.warn('[LoftLife] Landing crew unavailable:', error));
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(start, { timeout: 600 });
    else window.setTimeout(start, 120);
    return () => {
      cancelled = true;
      stageRef.current?.dispose();
      stageRef.current = null;
    };
  }, [lite]);

  const register = React.useCallback((el: HTMLElement, spec: CrewSlotSpec, onReady: () => void) => {
    const entry: { el: HTMLElement; spec: CrewSlotSpec; onReady: () => void; off?: () => void } = { el, spec, onReady };
    pending.current.push(entry);
    if (stageRef.current) entry.off = stageRef.current.register(el, spec, onReady);
    return () => {
      entry.off?.();
      pending.current = pending.current.filter((item) => item !== entry);
    };
  }, []);

  const ctx = React.useMemo(() => ({ register, lite }), [register, lite]);

  return (
    <StageContext.Provider value={ctx}>
      <main
        ref={mainRef}
        className="ll-landing ll-aurora"
        data-landing-scroll
        onScroll={(event) => setScrolled((event.currentTarget as HTMLElement).scrollTop > 8)}
      >
        {!lite && <canvas ref={canvasRef} className="ll-crew-canvas" aria-hidden="true" />}
        <header ref={barRef} className={`ll-landing__bar ${scrolled ? 'is-scrolled' : ''}`}>
          <div className="flex items-center gap-2.5">
            <LoftMark size={38} />
            <LoftWordmark className="!text-[1.6rem]" />
          </div>
          <button type="button" onClick={onSignIn} className="ll-btn ll-btn--soft min-h-[40px] px-4 py-2 text-[14px]">
            Sign in
          </button>
        </header>

        <section className="ll-hero">
          <div className="ll-hero__copy">
            <p className="ll-hero__kicker">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> A living social world
            </p>
            <h1>
              Come hang out in <span className="ll-gradient-text">TheCity</span>
            </h1>
            <p className="ll-hero__lede">
              Walk the streets, throw a party in your loft, watch videos with friends and DJ for the whole room.
            </p>
            <div className="ll-hero__actions">
              <button type="button" onClick={onSignIn} className="ll-btn ll-btn--lamp">
                Sign in or join free
              </button>
              <button type="button" onClick={guest} className="ll-btn ll-btn--soft">
                Visit as guest
              </button>
            </div>
            {guestForm}
          </div>
          <CrewSlot spec={HERO_SLOT} className="ll-hero__stage" label="Three LoftLife characters walk in, wave and give a thumbs up" />
          <div className="ll-hero__floor" aria-hidden="true" />
        </section>

        <section className="ll-features" aria-label="What you can do">
          <h2>
            Your crew. Your loft. <span className="ll-gradient-text">Your vibe.</span>
          </h2>
          <FeatureCard
            spec={FEATURE_SLOTS[0]}
            icon={<Sofa className="h-5 w-5" />}
            title="Build a loft that's so you"
            body="Drag in sofas, lamps, TVs and DJ decks. Rearrange live while friends watch it happen."
            label="A character in a pink dress, hands on hips"
          />
          <FeatureCard
            spec={FEATURE_SLOTS[1]}
            icon={<Clapperboard className="h-5 w-5" />}
            title="Watch and DJ together"
            body="Paste a YouTube link on any TV and the whole room watches in sync. Grab the decks and crossfade."
            label="A character in a blue hoodie cheering"
            flip
            extra={<Music2 className="h-4 w-4" />}
          />
          <FeatureCard
            spec={FEATURE_SLOTS[2]}
            icon={<MapPinned className="h-5 w-5" />}
            title="Explore TheCity"
            body="Hit the hotel, the shops and the airport. Hop in a taxi, meet people, find your spot."
            label="A character in a lavender coat waving"
          />
        </section>

        <section className="ll-cta">
          <CrewSlot spec={CTA_SLOT} className="ll-cta__stage" label="Two characters cheering and giving a thumbs up" />
          <div className="ll-cta__card">
            <p className="ll-hero__kicker">
              <Users className="h-3.5 w-3.5" aria-hidden="true" /> Free to play
            </p>
            <h2>Your crew is waiting</h2>
            <p>Make your character, grab a room and say hi. It takes a minute.</p>
            <div className="ll-hero__actions">
              <button type="button" onClick={onSignIn} className="ll-btn ll-btn--lamp">
                Create my character
              </button>
              <button type="button" onClick={guest} className="ll-btn ll-btn--soft">
                Just look around
              </button>
            </div>
          </div>
        </section>

        <footer className="ll-landing__footer">
          <LoftMark size={24} />
          <span>LoftLife · TheCity</span>
        </footer>
        {children}
      </main>
    </StageContext.Provider>
  );
};

const FeatureCard: React.FC<{
  spec: CrewSlotSpec;
  icon: React.ReactNode;
  title: string;
  body: string;
  label: string;
  flip?: boolean;
  extra?: React.ReactNode;
}> = ({ spec, icon, title, body, label, flip, extra }) => (
  <article className={`ll-feature ${flip ? 'll-feature--flip' : ''}`}>
    <CrewSlot spec={spec} className="ll-feature__stage" label={label} />
    <div className="ll-feature__copy">
      <span className="ll-feature__icon" aria-hidden="true">
        {icon}
        {extra}
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  </article>
);
