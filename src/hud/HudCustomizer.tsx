import React from 'react';
import { Check, GripVertical, Move, RotateCcw, Save, X } from 'lucide-react';
import { HUD_ACCENTS, HUD_ANCHORS, HUD_ANCHOR_INFO, HUD_ELEMENT_INFO, HUD_ELEMENTS, HUD_PRESETS } from '../../shared/hud-layout.mjs';
import type { HudLayoutPreferences } from '../net/api';
import type { HudElementId, HudElementPatch } from './hudLayoutTypes';
import { cx } from './primitives';

interface HudCustomizerProps {
  open: boolean;
  layout: HudLayoutPreferences;
  syncing: boolean;
  syncError: string | null;
  online: boolean;
  /** Arrange mode: HUD elements become draggable. */
  arrange: boolean;
  onArrange: (value: boolean) => void;
  onClose: () => void;
  onPreset: (id: string) => void;
  onElement: (id: HudElementId, patch: HudElementPatch) => void;
  onGlobals: (patch: { accent?: string; scale?: number; opacity?: number }) => void;
  onReset: () => void;
  onSave: () => void;
}

const ELEMENT_LABEL: Record<string, string> = {
  vitals: HUD_ELEMENT_INFO.vitals.label,
  voice: HUD_ELEMENT_INFO.voice.label,
  minimap: HUD_ELEMENT_INFO.minimap.label,
  vehicle: HUD_ELEMENT_INFO.vehicle.label,
  location: HUD_ELEMENT_INFO.location.label,
};

const ELEMENT_DETAIL: Record<string, string> = {
  vitals: HUD_ELEMENT_INFO.vitals.detail,
  voice: HUD_ELEMENT_INFO.voice.detail,
  minimap: HUD_ELEMENT_INFO.minimap.detail,
  vehicle: HUD_ELEMENT_INFO.vehicle.detail,
  location: HUD_ELEMENT_INFO.location.detail,
};

const MOVABLE: Record<string, boolean> = Object.fromEntries(
  HUD_ELEMENTS.map((id: string) => [id, Boolean((HUD_ELEMENT_INFO as Record<string, { movable: boolean }>)[id]?.movable)])
);

const ANCHOR_LABEL: Record<string, string> = Object.fromEntries(
  HUD_ANCHORS.map((anchor: string) => [
    anchor,
    (HUD_ANCHOR_INFO as Record<string, { label: string }>)[anchor].label
      .replace('Bottom centre', 'Centre')
      .replace('Top ', 'T·')
      .replace('Bottom ', 'B·'),
  ])
);

/**
 * Player-facing HUD customization.
 *
 * The panel sits beside the live HUD rather than over it: every preset, toggle,
 * slider, colour and drag applies to the real HUD immediately. Changes are
 * cached locally and synced to the player's account, so a layout set on the
 * desktop shows up on their phone after signing in.
 */
export const HudCustomizer: React.FC<HudCustomizerProps> = ({
  open,
  layout,
  syncing,
  syncError,
  online,
  arrange,
  onArrange,
  onClose,
  onPreset,
  onElement,
  onGlobals,
  onReset,
  onSave,
}) => {
  if (!open) return null;

  const status = syncError
    ? syncError
    : !online
      ? 'Saved on this device. Sign in to sync your HUD.'
      : syncing
        ? 'Saving to your account…'
        : 'Saved to your account';

  return (
    <aside
      className="ll-customizer"
      role="dialog"
      aria-modal="false"
      aria-label="HUD customization"
      data-hud="customizer"
    >
      <header className="ll-customizer__head">
        <div className="min-w-0">
          <p className="ll-customizer__title">HUD layout</p>
          <p className={cx('ll-customizer__status', syncError && 'll-customizer__status--error')}>
            {status}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close HUD customization"
          className="ll-focus ll-customizer__close"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div className="ll-customizer__body">
        <section className="ll-customizer__section">
          <h3 className="ll-customizer__section-title">Presets</h3>
          <div className="ll-customizer__presets" role="group" aria-label="HUD presets">
            {HUD_PRESETS.map((preset) => {
              const active = layout.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onPreset(preset.id)}
                  className={cx('ll-focus ll-customizer__preset', active && 'll-customizer__preset--on')}
                >
                  <span className="ll-customizer__preset-label">
                    {preset.label}
                    {active ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                  </span>
                  <span className="ll-customizer__preset-detail">{preset.detail}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="ll-customizer__section">
          <h3 className="ll-customizer__section-title">Arrange</h3>
          <button
            type="button"
            role="switch"
            aria-checked={arrange}
            onClick={() => onArrange(!arrange)}
            className={cx('ll-focus ll-customizer__arrange', arrange && 'll-customizer__arrange--on')}
          >
            <Move className="h-4 w-4" aria-hidden="true" />
            <span>
              <strong>Move HUD elements</strong>
              <small>Drag the vitals, minimap or vehicle HUD to reposition it.</small>
            </span>
            <span className="ll-customizer__switch" aria-hidden="true" />
          </button>
        </section>

        <section className="ll-customizer__section">
          <h3 className="ll-customizer__section-title">Elements</h3>
          {HUD_ELEMENTS.map((id) => {
            const element = layout.elements[id as HudElementId];
            const movable = MOVABLE[id];
            return (
              <div className="ll-customizer__element" data-enabled={element.enabled} key={id}>
                <div className="ll-customizer__element-head">
                  <span className="ll-customizer__element-name">
                    {ELEMENT_LABEL[id]}
                    <small>{ELEMENT_DETAIL[id]}</small>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={element.enabled}
                    aria-label={`Show ${ELEMENT_LABEL[id]}`}
                    onClick={() => onElement(id as HudElementId, { enabled: !element.enabled })}
                    className={cx('ll-focus ll-customizer__toggle', element.enabled && 'll-customizer__toggle--on')}
                  >
                    <span aria-hidden="true" />
                  </button>
                </div>

                {element.enabled ? (
                  <div className="ll-customizer__element-body">
                    {movable ? (
                      <div className="ll-customizer__anchors" role="group" aria-label={`${ELEMENT_LABEL[id]} position`}>
                        <button
                          type="button"
                          aria-pressed={element.anchor === 'auto'}
                          onClick={() => onElement(id as HudElementId, { anchor: 'auto', offset: { x: 0, y: 0 } })}
                          className={cx('ll-focus ll-customizer__anchor', element.anchor === 'auto' && 'll-customizer__anchor--on')}
                        >
                          Auto
                        </button>
                        {HUD_ANCHORS.map((anchor: string) => (
                          <button
                            key={anchor}
                            type="button"
                            aria-pressed={element.anchor === anchor}
                            onClick={() =>
                              onElement(id as HudElementId, {
                                anchor: anchor as HudElementPatch['anchor'],
                                offset: { x: 0, y: 0 },
                              })
                            }
                            className={cx(
                              'll-focus ll-customizer__anchor',
                              element.anchor === anchor && 'll-customizer__anchor--on'
                            )}
                            title={ANCHOR_LABEL[anchor]}
                          >
                            {ANCHOR_LABEL[anchor]}
                          </button>
                        ))}
                        {(element.offset.x !== 0 || element.offset.y !== 0) && (
                          <button
                            type="button"
                            onClick={() => onElement(id as HudElementId, { offset: { x: 0, y: 0 } })}
                            className="ll-focus ll-customizer__anchor ll-customizer__anchor--reset"
                          >
                            <GripVertical className="h-3 w-3" aria-hidden="true" />
                            Reset spot
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="ll-customizer__note">Stays in the top bar; adjust size and opacity here.</p>
                    )}

                    <label className="ll-customizer__slider">
                      <span>
                        Size
                        <em>{element.scale}%</em>
                      </span>
                      <input
                        type="range"
                        min={70}
                        max={140}
                        step={1}
                        value={element.scale}
                        aria-label={`${ELEMENT_LABEL[id]} size`}
                        onChange={(event) => onElement(id as HudElementId, { scale: Number(event.target.value) })}
                      />
                    </label>
                    <label className="ll-customizer__slider">
                      <span>
                        Opacity
                        <em>{element.opacity}%</em>
                      </span>
                      <input
                        type="range"
                        min={35}
                        max={100}
                        step={1}
                        value={element.opacity}
                        aria-label={`${ELEMENT_LABEL[id]} opacity`}
                        onChange={(event) => onElement(id as HudElementId, { opacity: Number(event.target.value) })}
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>

        <section className="ll-customizer__section">
          <h3 className="ll-customizer__section-title">Appearance</h3>
          <div className="ll-customizer__accents" role="group" aria-label="HUD accent colour">
            {HUD_ACCENTS.map((accent) => (
              <button
                key={accent.id}
                type="button"
                aria-pressed={layout.accent === accent.id}
                aria-label={accent.label}
                title={accent.label}
                onClick={() => onGlobals({ accent: accent.id })}
                className={cx('ll-focus ll-customizer__accent', layout.accent === accent.id && 'll-customizer__accent--on')}
                style={{ ['--swatch' as string]: accent.hex } as React.CSSProperties}
              >
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
          <label className="ll-customizer__slider">
            <span>
              Overall size
              <em>{layout.scale}%</em>
            </span>
            <input
              type="range"
              min={70}
              max={140}
              step={1}
              value={layout.scale}
              aria-label="Overall HUD size"
              onChange={(event) => onGlobals({ scale: Number(event.target.value) })}
            />
          </label>
          <label className="ll-customizer__slider">
            <span>
              Overall opacity
              <em>{layout.opacity}%</em>
            </span>
            <input
              type="range"
              min={35}
              max={100}
              step={1}
              value={layout.opacity}
              aria-label="Overall HUD opacity"
              onChange={(event) => onGlobals({ opacity: Number(event.target.value) })}
            />
          </label>
        </section>
      </div>

      <footer className="ll-customizer__foot">
        <button type="button" onClick={onReset} className="ll-focus ll-customizer__action">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Restore defaults
        </button>
        <button
          type="button"
          onClick={onSave}
          className="ll-focus ll-customizer__action ll-customizer__action--primary"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          Save layout
        </button>
      </footer>
    </aside>
  );
};
