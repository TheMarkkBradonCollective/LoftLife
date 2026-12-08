import React, { useEffect, useState } from 'react';
import {
  Check,
  Pencil,
  Save,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  api,
  ApiError,
  type WorldAccess,
  type WorldRole,
  type WorldSummary,
} from '../net/api';
import type { LightingMood, WorldLocation } from '../game/types';
import {
  Field,
  HudBadge,
  HudButton,
  HudIconButton,
  MenuCard,
  SectionHeading,
  Segmented,
} from './primitives';

interface WorldManagePanelProps {
  world: WorldSummary;
  mood: LightingMood;
  onSetMood: (mood: LightingMood) => void;
  canManage: boolean;
  canEdit: boolean;
  isOwner: boolean;
  location: WorldLocation;
  onWorldUpdated: (world: WorldSummary) => void;
  onEditRoom: () => void;
  onClose: () => void;
}

/**
 * World management, extracted from the retired WorldMenu.
 *
 * Every request still goes through the same API and the same server-enforced
 * permissions: status, build mode, invites, collaborator roles and removal.
 * The only change is the surface — a light GameMenu card instead of a second
 * dark menu.
 */
export const WorldManagePanel: React.FC<WorldManagePanelProps> = ({
  world,
  mood,
  onSetMood,
  canManage,
  canEdit,
  isOwner,
  location,
  onWorldUpdated,
  onEditRoom,
  onClose,
}) => {
  const [form, setForm] = useState({
    name: world.name,
    description: world.description,
    access: world.access,
    maxVisitors: world.maxVisitors,
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);
  const [inviteHandle, setInviteHandle] = useState('');
  const [editorHandle, setEditorHandle] = useState('');
  const [editorRole, setEditorRole] = useState<Exclude<WorldRole, 'owner'>>('builder');
  const [memberBusy, setMemberBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ userId: string; handle: string } | null>(null);

  useEffect(() => {
    setForm({
      name: world.name,
      description: world.description,
      access: world.access,
      maxVisitors: world.maxVisitors,
    });
  }, [world.id, world.updatedAt]);

  // Refresh the snapshot while the panel is open so a collaborator added on
  // another device appears here without reopening the menu.
  useEffect(() => {
    let cancelled = false;
    api
      .world(world.id)
      .then((fresh) => {
        if (!cancelled) onWorldUpdated(fresh);
      })
      .catch(() => {
        // Keep the snapshot; the panel still works from local state.
      });
    return () => {
      cancelled = true;
    };
  }, [world.id, onWorldUpdated]);

  const saveWorld = async () => {
    if (!canEdit) return;
    setSaving(true);
    setManageError(null);
    setSaveMessage(null);
    try {
      const updated = await api.updateWorld(world.id, {
        name: form.name,
        description: form.description,
        access: form.access,
        maxVisitors: form.maxVisitors,
      });
      onWorldUpdated(updated);
      setSaveMessage('World settings saved');
    } catch (error) {
      setManageError(error instanceof ApiError ? error.message : 'Could not save world settings');
    } finally {
      setSaving(false);
    }
  };

  const changeWorldStatus = async (status: 'live' | 'available' | 'offline') => {
    if (!canManage) return;
    setMemberBusy(true);
    setManageError(null);
    try {
      await api.setWorldStatus(world.id, status);
      onWorldUpdated(await api.world(world.id));
      setSaveMessage(`City status set to ${status.replace('_', ' ')}`);
    } catch (error) {
      setManageError(error instanceof ApiError ? error.message : 'Could not change city status');
    } finally {
      setMemberBusy(false);
    }
  };

  const requestBuildMode = async () => {
    if (!world.canBuild || world.status !== 'offline') return;
    setMemberBusy(true);
    setManageError(null);
    try {
      const result = await api.requestWorldBuildMode(world.id);
      onWorldUpdated(await api.world(world.id));
      setSaveMessage(result.pending ? 'Build Mode is queued until everyone leaves.' : 'Build Mode is ready.');
    } catch (error) {
      setManageError(error instanceof ApiError ? error.message : 'Could not enter Build Mode');
    } finally {
      setMemberBusy(false);
    }
  };

  const invite = async () => {
    if (!inviteHandle.trim()) return;
    setMemberBusy(true);
    setManageError(null);
    try {
      await api.inviteToWorld(world.id, inviteHandle.trim());
      setInviteHandle('');
      setSaveMessage('Invitation sent');
    } catch (error) {
      setManageError(error instanceof ApiError ? error.message : 'Could not send invitation');
    } finally {
      setMemberBusy(false);
    }
  };

  const addEditor = async () => {
    if (!editorHandle.trim()) return;
    setMemberBusy(true);
    setManageError(null);
    try {
      const updated = await api.addCollaborator(world.id, editorHandle.trim(), editorRole);
      onWorldUpdated(updated);
      setEditorHandle('');
      setSaveMessage(`${editorRole.replace('_', ' ')} assigned`);
    } catch (error) {
      setManageError(error instanceof ApiError ? error.message : 'Could not add editor');
    } finally {
      setMemberBusy(false);
    }
  };

  const removeEditor = async () => {
    if (!removeTarget) return;
    setMemberBusy(true);
    setManageError(null);
    try {
      const updated = await api.removeCollaborator(world.id, removeTarget.userId);
      onWorldUpdated(updated);
      setRemoveTarget(null);
      setSaveMessage('Editor removed');
    } catch (error) {
      setManageError(error instanceof ApiError ? error.message : 'Could not remove editor');
    } finally {
      setMemberBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <MenuCard className="space-y-3">
        <SectionHeading hint={world.status.replace('_', ' ')}>City environment</SectionHeading>
        <p className="text-xs leading-relaxed text-black/55">
          Lighting is a staff control. Only the city owner and authorized co-owners can change the
          shared environment.
        </p>
        <Segmented
          label="City lighting"
          value={mood}
          onChange={(id) => onSetMood(id as LightingMood)}
          options={[
            { id: 'morning', label: 'Morning' },
            { id: 'golden', label: 'Golden' },
            { id: 'night', label: 'Night' },
          ]}
        />
        <div className="flex flex-wrap gap-1.5 border-t border-black/8 pt-2">
          {canManage && !['live', 'build_mode', 'build_pending', 'maintenance'].includes(world.status) && (
            <HudButton theme="light" variant="primary" size="sm" disabled={memberBusy} onClick={() => void changeWorldStatus('live')}>
              Go live
            </HudButton>
          )}
          {canManage && world.status !== 'available' && (
            <HudButton theme="light" size="sm" disabled={memberBusy} onClick={() => void changeWorldStatus('available')}>
              Set available
            </HudButton>
          )}
          {canManage && !['offline', 'build_mode', 'build_pending', 'maintenance'].includes(world.status) && (
            <HudButton theme="light" size="sm" disabled={memberBusy} onClick={() => void changeWorldStatus('offline')}>
              Set offline
            </HudButton>
          )}
          {world.canBuild && world.status === 'offline' && (
            <HudButton theme="light" size="sm" disabled={memberBusy} onClick={() => void requestBuildMode()}>
              Build mode
            </HudButton>
          )}
        </div>
        {world.status === 'build_pending' && (
          <p className="text-xs text-amber-700">Waiting for everyone to leave before Build Mode starts.</p>
        )}
      </MenuCard>

      <div className="grid gap-3 lg:grid-cols-2">
        <MenuCard className="space-y-3">
          <SectionHeading>General</SectionHeading>
          <Field label="World name">
            <input
              className="ll-field"
              maxLength={48}
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </Field>
          <Field label="Description" hint="Up to 280 characters.">
            <textarea
              className="ll-field min-h-[76px] resize-y"
              maxLength={280}
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            />
          </Field>
        </MenuCard>

        <MenuCard className="space-y-3">
          <SectionHeading>Privacy &amp; access</SectionHeading>
          <Field label="Who can enter">
            <select
              className="ll-field"
              value={form.access}
              onChange={(event) => setForm((prev) => ({ ...prev, access: event.target.value as WorldAccess }))}
            >
              <option value="public">Public — anyone can enter when Live</option>
              <option value="private">Private — owner and authorized staff</option>
              <option value="friends">Friends</option>
              <option value="invite">Invited players</option>
              <option value="collab">Invited + editors</option>
            </select>
          </Field>
          <Field label="Capacity" hint="2–60 visitors. The server enforces this on entry.">
            <input
              type="number"
              min={2}
              max={60}
              className="ll-field"
              value={form.maxVisitors}
              onChange={(event) => setForm((prev) => ({ ...prev, maxVisitors: Number(event.target.value) }))}
            />
          </Field>
        </MenuCard>

        <MenuCard className="space-y-3">
          <SectionHeading hint={`@${world.ownerHandle}`}>Members &amp; permissions</SectionHeading>
          <p className="text-xs leading-relaxed text-black/55">
            Co-Owners manage city settings and staff; Moderators help maintain Live status; Builders
            can edit only in Build Mode. Permissions are enforced by the server.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(world.collaborators ?? []).map((entry) => (
              <span
                key={entry.userId}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-black/[0.05] px-2 py-1 text-xs font-semibold text-black/65"
              >
                <Shield className="h-3 w-3 text-[var(--ll-lamp-deep)]" aria-hidden="true" /> @{entry.handle} ·{' '}
                {entry.role.replace('_', ' ')}
                {canManage && (
                  <HudIconButton
                    label={`Remove editor ${entry.handle}`}
                    theme="light"
                    size="sm"
                    icon={<Trash2 className="h-3 w-3" />}
                    onClick={() => setRemoveTarget(entry)}
                  />
                )}
              </span>
            ))}
            {(world.collaborators ?? []).length === 0 && (
              <span className="text-xs text-black/45">No editors yet.</span>
            )}
          </div>
          {canManage && (
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <input
                className="ll-field"
                placeholder="Player handle"
                aria-label="Player handle for editor role"
                value={editorHandle}
                onChange={(event) => setEditorHandle(event.target.value)}
              />
              <select
                className="ll-field"
                aria-label="Editor role"
                value={editorRole}
                onChange={(event) => setEditorRole(event.target.value as Exclude<WorldRole, 'owner'>)}
              >
                <option value="co_owner" disabled={!isOwner}>Co-Owner (owner appoints)</option>
                <option value="moderator">Moderator</option>
                <option value="builder">Builder</option>
                <option value="member">Member</option>
              </select>
              <HudButton
                theme="light"
                size="sm"
                disabled={memberBusy || !editorHandle.trim()}
                icon={<UserPlus className="h-4 w-4" />}
                onClick={() => void addEditor()}
              >
                Assign
              </HudButton>
            </div>
          )}
          {removeTarget && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
              Remove @{removeTarget.handle} as an editor?
              <div className="mt-2 flex gap-2">
                <HudButton theme="light" size="sm" onClick={() => setRemoveTarget(null)}>
                  Cancel
                </HudButton>
                <HudButton theme="light" size="sm" variant="danger" onClick={() => void removeEditor()}>
                  Remove
                </HudButton>
              </div>
            </div>
          )}
        </MenuCard>

        <MenuCard className="space-y-3">
          <SectionHeading>Invitations &amp; editing</SectionHeading>
          <div className="flex gap-2">
            <input
              className="ll-field"
              placeholder="Player handle"
              aria-label="Player handle to invite"
              value={inviteHandle}
              onChange={(event) => setInviteHandle(event.target.value)}
            />
            <HudButton
              theme="light"
              size="sm"
              disabled={memberBusy || !inviteHandle.trim()}
              onClick={() => void invite()}
            >
              Invite
            </HudButton>
          </div>
          <p className="text-xs leading-relaxed text-black/50">
            Invitations matter for invite-only and collaborator worlds. The server checks the target
            account and the sender&apos;s edit permission.
          </p>
          <div className="border-t border-black/8 pt-2">
            <p className="text-xs leading-relaxed text-black/55">
              {canEdit
                ? 'You can edit and save this world. Editing access follows the owner/editor role above.'
                : 'Visitors cannot build here. Ask the owner for editor access.'}
            </p>
            <HudButton
              theme="light"
              size="sm"
              className="mt-2"
              disabled={!canEdit || location !== 'room'}
              icon={<Pencil className="h-4 w-4" />}
              onClick={() => {
                onEditRoom();
                onClose();
              }}
            >
              Open build mode
            </HudButton>
          </div>
        </MenuCard>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <HudButton
          theme="light"
          variant="primary"
          disabled={!canEdit || saving}
          loading={saving}
          icon={saving ? undefined : <Save className="h-4 w-4" />}
          onClick={() => void saveWorld()}
        >
          Save world settings
        </HudButton>
        {!canManage && <span className="text-xs text-black/45">Only the owner or co-owner can change city settings.</span>}
        {saveMessage && (
          <HudBadge tone="live">
            <Check className="h-3.5 w-3.5" /> {saveMessage}
          </HudBadge>
        )}
        {manageError && <span className="text-xs font-semibold text-red-700">{manageError}</span>}
      </div>
    </div>
  );
};
