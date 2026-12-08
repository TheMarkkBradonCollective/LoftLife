import React from 'react';
import { Cloud, HardDrive, ShieldCheck } from 'lucide-react';
import { sfx } from '../game/audio';
import { Dialog, HudButton } from '../hud/primitives';

export interface SyncSnapshotSummary {
  roomName: string;
  itemCount: number;
  avatarName: string;
  /** Lighting mood, so a difference in finishes is visible at a glance. */
  moodLabel: string;
}

interface SyncConflictModalProps {
  open: boolean;
  device: SyncSnapshotSummary;
  account: SyncSnapshotSummary;
  onKeepDevice: () => void;
  onUseAccount: () => void;
  onDecideLater: () => void;
}

const Card: React.FC<{
  icon: React.ReactNode;
  title: string;
  snapshot: SyncSnapshotSummary;
  accent: string;
}> = ({ icon, title, snapshot, accent }) => (
  <div className="rounded-xl border border-white/10 bg-black/20 px-3.5 py-3">
    <div className="flex items-center gap-2">
      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${accent}`}>
        {icon}
      </span>
      <span className="text-xs font-bold uppercase tracking-widest text-white/65">{title}</span>
    </div>
    <p className="mt-2 text-sm font-semibold text-white truncate">{snapshot.roomName}</p>
    <p className="text-xs text-white/65">
      {snapshot.itemCount} {snapshot.itemCount === 1 ? 'item' : 'items'} · {snapshot.avatarName}
    </p>
    <p className="text-xs text-white/55 capitalize">{snapshot.moodLabel} lighting</p>
  </div>
);

/**
 * Shown when an explicit sign-in finds a suite on this device that differs from
 * the account's. Nothing is uploaded or replaced until the player picks a side.
 */
export const SyncConflictModal: React.FC<SyncConflictModalProps> = ({
  open,
  device,
  account,
  onKeepDevice,
  onUseAccount,
  onDecideLater,
}) => {
  const decideLater = () => {
    sfx.playClick();
    onDecideLater();
  };

  return (
    <Dialog
      open={open}
      onClose={decideLater}
      variant="glass"
      size="sm"
      title="Two suites, one account"
      eyebrow="This device and your account both have progress saved."
      icon={<ShieldCheck className="h-5 w-5" />}
      closeLabel="Decide later"
      className="!border-[var(--ll-warn)]/45"
      testId="sync-conflict"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Card
            icon={<HardDrive className="w-3.5 h-3.5" />}
            title="On this device"
            snapshot={device}
            accent="bg-[var(--ll-lamp)]/12 text-[var(--ll-lamp)]"
          />
          <Card
            icon={<Cloud className="w-3.5 h-3.5" />}
            title="In your account"
            snapshot={account}
            accent="bg-sky-400/12 text-sky-300"
          />
        </div>

        <p className="text-sm leading-relaxed text-white/70">
          Nothing is uploaded or replaced until you choose. The copy you do not pick stays on this
          device as a backup.
        </p>

        <div className="space-y-2 pt-1">
          <HudButton
            block
            size="sm"
            variant="primary"
            theme="light"
            icon={<HardDrive className="h-4 w-4" />}
            onClick={() => {
              sfx.playClick();
              onKeepDevice();
            }}
          >
            Keep this device&apos;s suite
          </HudButton>
          <p className="text-center text-xs text-white/55">
            Uploads the device suite and outfit to your account.
          </p>

          <HudButton
            block
            size="sm"
            variant="secondary"
            icon={<Cloud className="h-4 w-4" />}
            onClick={() => {
              sfx.playClick();
              onUseAccount();
            }}
          >
            Use my account suite
          </HudButton>
          <p className="text-center text-xs text-white/55">
            Loads the account suite and saves this device&apos;s copy first.
          </p>
        </div>
      </div>
    </Dialog>
  );
};
