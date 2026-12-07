-- Account-synced player HUD layout: elements, anchors, scale, opacity, accent.
--
-- Stored as JSON on the profile next to the keybinding/touch preferences, so a
-- player's HUD follows them between the desktop browser, the Windows app and
-- their phone. The client normalizes through shared/hud-layout.mjs before every
-- write, so only implemented elements and ranges can be stored.
ALTER TABLE ll_profiles ADD COLUMN IF NOT EXISTS hud_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE ll_profiles ADD COLUMN IF NOT EXISTS hud_updated_at BIGINT NOT NULL DEFAULT 0;
INSERT INTO ll_schema_migrations(version) VALUES ('0015_hud_layout') ON CONFLICT (version) DO NOTHING;
