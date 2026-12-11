import React, { useRef, useState } from 'react';
import { Clapperboard, Music2, Sofa, Sparkles, MapPinned, Users } from 'lucide-react';
import { FriendrMark, FriendrSlogan, FriendrWordmark } from './Mark';
import {
  CTA_LOFTERS,
  FEATURE_LOFTERS,
  HERO_LOFTERS,
  LOFTER_ROWS,
  lofterSrc,
  type Lofter,
} from './lofters';

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('loftlife-reduce-motion')
  );
}

function captureShot() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const dev = params.get('dev');
  if (dev === 'lofters-entrance' || (dev === 'capture-ui' && params.get('shot') === 'entrance')) {
    return 'entrance';
  }
  return null;
}

const LofterFig: React.FC<{
  lofter: Lofter;
  className?: string;
  enter?: 'left' | 'right';
  delay?: string;
  tilt?: string;
  eager?: boolean;
  caption?: boolean;
  decorative?: boolean;
}> = ({ lofter, className, enter, delay, tilt, eager, caption, decorative }) => (
  <figure
    className={`ll-lofter ${enter ? `ll-lofter--${enter}` : ''} ${className ?? ''}`}
    style={{ '--ll-lofter-delay': delay ?? '0s', '--ll-lofter-tilt': tilt ?? '0deg' } as React.CSSProperties}
  >
    <div className="ll-lofter__bob">
      <img
        src={lofterSrc(lofter.id)}
        alt={decorative || caption ? '' : lofter.name}
        width={200}
        height={600}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
      />
    </div>
    {caption ? <figcaption>{lofter.name}</figcaption> : null}
  </figure>
);

export const LandingPage: React.FC<{
  onSignIn: () => void;
  onGuest: () => void;
  guestForm: React.ReactNode;
  children?: React.ReactNode;
}> = ({ onSignIn, onGuest, guestForm, children }) => {
  const barRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const shot = captureShot();
  const guest = () => {
    mainRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    onGuest();
  };

  return (
    <main
      ref={mainRef}
      className={`ll-landing ll-aurora${shot === 'entrance' ? ' ll-landing--mid-enter' : ''}`}
      data-landing-scroll
      onScroll={(event) => setScrolled((event.currentTarget as HTMLElement).scrollTop > 8)}
    >
      <header ref={barRef} className={`ll-landing__bar ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="flex items-center gap-2.5">
          <FriendrMark size={38} />
          <FriendrWordmark className="!text-[1.6rem]" />
        </div>
        <button type="button" onClick={onSignIn} className="ll-btn ll-btn--soft min-h-[44px] px-4 py-2 text-sm">
          Sign in
        </button>
      </header>

      <section className="ll-hero">
        <div className="ll-hero__copy">
          <p className="ll-hero__kicker">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> A living social world
          </p>
          <h1>
            Check in to the <span className="ll-gradient-text">FRIENDR Meridian</span>
          </h1>
          <FriendrSlogan className="ll-hero__slogan" />
          <p className="ll-hero__lede">
            A ten-level city resort built for hanging out: a double-height arrival hall, the gaming
            floor, the cafeteria, the rooftop pool, your own suite, and friends down the gallery.
          </p>
          <p className="ll-hero__badge" role="note">
            <span>TheCity</span> is under development and returns in a future FRIENDR release.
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

        <div className="ll-hero__stage" role="img" aria-label="The FRIENDR crew slides in from the sides">
          {HERO_LOFTERS.map((lofter, index) => {
            const fromLeft = index < HERO_LOFTERS.length / 2;
            const mid = Math.abs(index - (HERO_LOFTERS.length - 1) / 2);
            const tilt = fromLeft ? `${-2.2 + index * 0.6}deg` : `${1.2 + (index - 3) * 0.5}deg`;
            return (
              <LofterFig
                key={lofter.id}
                lofter={lofter}
                className={`ll-hero__lofter ll-hero__lofter--${index + 1}`}
                enter={fromLeft ? 'left' : 'right'}
                delay={`${0.08 + mid * 0.1}s`}
                tilt={tilt}
                eager
                decorative
              />
            );
          })}
        </div>
        <div className="ll-hero__floor" aria-hidden="true" />
      </section>

      <section className="ll-features" aria-label="What you can do">
        <h2>
          Your crew. Your loft. <span className="ll-gradient-text">Your vibe.</span>
        </h2>
        <FeatureCard
          lofter={FEATURE_LOFTERS[0]}
          enter="left"
          icon={<Sofa className="h-5 w-5" />}
          title="Build a loft that's so you"
          body="Drag in sofas, lamps, TVs and DJ decks. Rearrange live while friends watch it happen."
        />
        <FeatureCard
          lofter={FEATURE_LOFTERS[1]}
          enter="right"
          icon={<Clapperboard className="h-5 w-5" />}
          title="Watch and DJ together"
          body="Paste a YouTube link on any TV and the whole room watches in sync. Grab the decks and crossfade."
          flip
          extra={<Music2 className="h-4 w-4" />}
        />
        <FeatureCard
          lofter={FEATURE_LOFTERS[2]}
          enter="left"
          icon={<MapPinned className="h-5 w-5" />}
          title="Explore the FRIENDR Meridian"
          body="Check in at the arrival hall, play the gaming floor, grab a table in the cafeteria, take the lift to the rooftop pool and ride back down to your suite."
        />
      </section>

      <section className="ll-lofters" aria-labelledby="ll-lofters-title">
        <h2 id="ll-lofters-title">
          Meet the <span className="ll-gradient-text">crew</span>
        </h2>
        <p className="ll-lofters__lede">The whole crew, in the merch, ready to hang out.</p>
        <div className="ll-lofters__rows">
          {LOFTER_ROWS.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className="ll-lofters__row"
              role="list"
              aria-label={`Row ${rowIndex + 1} of the FRIENDR crew`}
            >
              {row.map((lofter, index) => (
                <LofterFig
                  key={lofter.id}
                  lofter={lofter}
                  className="ll-lofters__card"
                  enter={index < 5 ? 'left' : 'right'}
                  delay={`${0.04 * (index < 5 ? index : 9 - index)}s`}
                  caption
                />
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="ll-cta">
        <LofterFig
          lofter={CTA_LOFTERS[0]}
          className="ll-cta__lofter ll-cta__lofter--left"
          enter="left"
          delay="0.05s"
          decorative
        />
        <LofterFig
          lofter={CTA_LOFTERS[1]}
          className="ll-cta__lofter ll-cta__lofter--right"
          enter="right"
          delay="0.12s"
          decorative
        />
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
        <FriendrMark size={24} />
        <span>FRIENDR · TheCity</span>
        <FriendrSlogan className="ll-footer-slogan" />
      </footer>
      {children}
    </main>
  );
};

const FeatureCard: React.FC<{
  lofter: Lofter;
  enter: 'left' | 'right';
  icon: React.ReactNode;
  title: string;
  body: string;
  flip?: boolean;
  extra?: React.ReactNode;
}> = ({ lofter, enter, icon, title, body, flip, extra }) => (
  <article className={`ll-feature ${flip ? 'll-feature--flip' : ''}`}>
    <LofterFig
      lofter={lofter}
      className="ll-feature__lofter"
      enter={enter}
      caption
    />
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
