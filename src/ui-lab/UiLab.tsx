import React, { useState } from 'react';
import {
  ArrowUpDown,
  Bell,
  Check,
  DoorOpen,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import {
  Dialog,
  Field,
  HudBadge,
  HudButton,
  HudIconButton,
  Segmented,
  Toggle,
} from '../hud/primitives';
import { ElevatorPanelModal } from '../components/ElevatorPanelModal';
import { DoorActionsModal } from '../components/DoorActionsModal';
import { HotelDoorTerminalModal } from '../components/HotelDoorTerminalModal';
import { HotelDoorbellModal } from '../components/HotelDoorbellModal';
import type { DoorbellRequest } from '../components/HotelDoorbellModal';

/**
 * Dev-only review surface (`?dev=ui-lab`).
 *
 * It mounts the real primitives and the migrated overlays with mock data, so a
 * browser can exercise the same dialog chrome the game uses at every viewport
 * without signing in or waiting for a 3D scene. This is replaced by in-world
 * screens as each area migrates; it is never linked from product navigation.
 */
export const UiLab: React.FC = () => {
  const [elevator, setElevator] = useState(false);
  const [doors, setDoors] = useState(false);
  const [keycard, setKeycard] = useState(false);
  const [bell, setBell] = useState(false);
  const [paper, setPaper] = useState(false);
  const [glass, setGlass] = useState(false);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [dark, setDark] = useState(true);
  const [tab, setTab] = useState('stay');
  const [name, setName] = useState('');
  const [note, setNote] = useState('Doors, lift and lobby use the same panel now.');

  const openAnchored = () => {
    setAnchor({ x: Math.round(window.innerWidth * 0.58), y: Math.round(window.innerHeight * 0.22) });
    setDoors(true);
  };

  const bellRequest: DoorbellRequest = {
    requestId: 'lab-1',
    roomNumber: '608',
    from: { userId: 'visitor-1', handle: 'marco', name: 'Marco Reyes' },
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--ll-night)] px-3 py-4 text-white sm:px-6 sm:py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-70"
        style={{
          backgroundImage:
            'radial-gradient(60% 50% at 12% 0%, color-mix(in srgb, var(--pink) 22%, transparent), transparent 70%), radial-gradient(50% 45% at 100% 100%, color-mix(in srgb, var(--blue) 20%, transparent), transparent 70%)',
        }}
      />
      <div className="relative mx-auto max-w-5xl space-y-5">
        <header className="space-y-1">
          <p className="ll-t-caption uppercase tracking-[0.16em] text-white/60">
            Phase 2A · real components, mock data
          </p>
          <h1 className="ll-t-h1 text-white">LoftLife design foundation</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/70">
            The same <code>Dialog</code>, buttons and fields the game ships. Resize the browser to
            check the mobile sheet, landscape and desktop panel; the overlays keep their logic,
            only their shell changed.
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          <HudButton variant="primary" theme="light" icon={<ArrowUpDown className="h-4 w-4" />} onClick={() => setElevator(true)}>
            Lift panel
          </HudButton>
          <HudButton icon={<DoorOpen className="h-4 w-4" />} onClick={openAnchored}>
            Door popover
          </HudButton>
          <HudButton icon={<KeyRound className="h-4 w-4" />} onClick={() => setKeycard(true)}>
            Keycard terminal
          </HudButton>
          <HudButton icon={<Bell className="h-4 w-4" />} onClick={() => setBell(true)}>
            Doorbell
          </HudButton>
          <HudButton variant="ghost" onClick={() => setGlass(true)}>
            Glass dialog
          </HudButton>
          <HudButton variant="ghost" onClick={() => setPaper(true)}>
            Paper dialog
          </HudButton>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="ll-menu-card space-y-4 rounded-3xl p-4 text-[var(--ll-ink)]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold">Controls</h2>
              <HudBadge tone="live">
                <Check className="h-3.5 w-3.5" /> 44px targets
              </HudBadge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <HudButton variant="primary" theme="light" size="sm">
                Primary
              </HudButton>
              <HudButton variant="secondary" theme="light" size="sm">
                Secondary
              </HudButton>
              <HudButton variant="ghost" theme="light" size="sm">
                Ghost
              </HudButton>
              <HudIconButton label="Sparkle" theme="light" icon={<Sparkles className="h-4 w-4" />} />
            </div>
            <Field label="Display name" hint="Visible to friends and visitors.">
              <input
                className="ll-field"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ava"
              />
            </Field>
            <div className="divide-y divide-black/5">
              <Toggle label="Private suite" detail="Only you can edit the room." checked={dark} onChange={setDark} />
              <Toggle label="Ambient sound" detail="Music and lobby chatter." checked={!dark} onChange={(next) => setDark(!next)} />
            </div>
            <div className="space-y-1.5">
              <p className="ll-t-caption text-black/55">Segmented</p>
              <Segmented
                label="Suite tab"
                value={tab}
                onChange={setTab}
                options={[
                  { id: 'stay', label: 'Stay' },
                  { id: 'edit', label: 'Edit' },
                  { id: 'guests', label: 'Guests' },
                ]}
              />
            </div>
          </section>

          <section className="space-y-4 rounded-3xl border border-white/12 bg-white/[0.05] p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold">Type roles</h2>
              <HudBadge tone="warn">12px floor</HudBadge>
            </div>
            <p className="ll-t-display">Display</p>
            <p className="ll-t-h1">Heading one</p>
            <p className="ll-t-h2">Heading two</p>
            <p className="ll-t-title">Title / control</p>
            <p className="ll-t-body text-white/80">Body copy sits at 16px on every device.</p>
            <p className="ll-t-body-s text-white/70">Small body is 14px.</p>
            <p className="ll-t-caption text-white/60">Caption is 12px — the smallest text in the UI.</p>
            <p className="ll-t-mono text-white/70">SUITE 608 · FLOOR 6</p>
          </section>
        </div>

        <section className="rounded-3xl border border-white/12 bg-white/[0.05] p-4">
          <h2 className="mb-2 text-base font-bold">Live status</h2>
          <p className="text-sm text-white/70" data-testid="lab-status">
            {note}
          </p>
          <p className="mt-1 text-xs text-white/50">
            Dev route only — product navigation never links here. Large text follows the OS setting.
          </p>
        </section>
      </div>

      <ElevatorPanelModal
        open={elevator}
        currentLocation="hallway"
        currentFloor={6}
        playerSuiteFloor={6}
        playerSuiteNumber="608"
        playerName="Ava"
        guestMode={false}
        targetVisitResident={null}
        onArriveFloor={(floor) => {
          setNote(`Lift arrived at ${String(floor)}.`);
          setElevator(false);
        }}
        onClose={() => setElevator(false)}
      />

      <DoorActionsModal
        door={
          doors
            ? {
                id: 'suite-entry:608',
                label: 'Suite 608',
                kind: 'suite',
                ownerId: 'player-1',
                ownerName: 'Ava',
                locked: true,
                open: false,
                lockable: true,
                revision: 2,
              }
            : null
        }
        position={anchor}
        userId="player-1"
        role="player"
        onAction={(id, action) => {
          setNote(`${action} on ${id}.`);
          setDoors(false);
        }}
        onClose={() => setDoors(false)}
      />

      <HotelDoorTerminalModal
        open={keycard}
        playerName="Ava"
        playerSuiteNumber="608"
        playerSuiteFloor={6}
        mainDoorUnlocked={false}
        onUnlockWithKeycard={() => {
          setNote('Keycard accepted — lobby unlocked.');
          setKeycard(false);
        }}
        onClose={() => setKeycard(false)}
      />

      <HotelDoorbellModal
        request={bell ? bellRequest : null}
        onAnswer={(accept) => {
          setNote(accept ? 'Visit accepted.' : 'Visit declined.');
          setBell(false);
        }}
      />

      <Dialog
        open={glass}
        onClose={() => setGlass(false)}
        variant="glass"
        title="Suite settings"
        eyebrow="Glass · in-world panel"
        icon={<Sparkles className="h-5 w-5" />}
        footer={
          <>
            <HudButton variant="ghost" size="sm" onClick={() => setGlass(false)}>
              Cancel
            </HudButton>
            <HudButton variant="primary" theme="light" size="sm" onClick={() => setGlass(false)}>
              Save
            </HudButton>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-white/75">
            The glass panel is for controls used over the world. It never covers the whole screen
            on desktop and becomes a bottom sheet on a phone.
          </p>
          <Toggle label="Doorbell" detail="Let visitors ring from the corridor." checked={dark} onChange={setDark} />
        </div>
      </Dialog>

      <Dialog
        open={paper}
        onClose={() => setPaper(false)}
        variant="paper"
        size="md"
        title="Your stay"
        eyebrow="Paper · reading surface"
        footer={
          <HudButton variant="primary" theme="light" size="sm" onClick={() => setPaper(false)}>
            Done
          </HudButton>
        }
      >
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-[var(--ll-ink)]/75">
            Paper is for menus and anything read up close: white with the existing pink and blue
            aurora. Body text stays at 16px and captions never drop below 12px.
          </p>
          <Field label="Suite note" hint="Saved on this device.">
            <input className="ll-field" defaultValue="Late check-out, please" />
          </Field>
        </div>
      </Dialog>
    </div>
  );
};
