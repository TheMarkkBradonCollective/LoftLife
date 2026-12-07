# Character module — remaining fixes and integration notes

Main already ships the character creator, the authored body, the Creator Studio,
live appearance sync and the PlayerCard (`#104`, `#109`, and the creator library
branch). This note covers only what was still missing, so Chat 12 can merge it
without re-reviewing the whole system.

## What this change adds

### 1. Saved outfits redress authored characters

An authored character's clothes live on its creator look (`hair`, `top`,
`bottom`, `shoes`, `extras`, `colors`), not on the legacy style fields. Outfits
only stored `OUTFIT_FIELDS`, so wearing a saved outfit on a creator character
changed nothing on screen.

- `shared/character.mjs` — `OUTFIT_CREATOR_FIELDS`, `creatorOutfitSlice()`,
  `outfitFromAvatar()` (now carries the creator wardrobe slice) and
  `applyOutfit()` (wears an outfit without touching foundational features).
- `server/validate.mjs` — `sanitizeOutfit()` keeps only the wardrobe slice; a
  base body, skin, slider or facial-hair value sent in an outfit is dropped.
- `src/net/api.ts` — `OutfitConfig` gains `shoeStyle` (it was already saved and
  read, but missing from the type) and the optional `creator` slice.
- `src/App.tsx` — saves the outfit with `outfitFromAvatar(avatar)`.
- `src/components/AvatarModal.tsx` — `wearOutfit()` applies the creator slice to
  the live preview.

A creator outfit is only applied to an account that already has an authored
character, so a legacy character cannot adopt a creator body through an outfit.

### 2. Creator body and face changes need the paid makeover

`FOUNDATIONAL_FIELDS` covered only the legacy fields, so an authored character
could change its base body, skin tone, sliders or facial hair for free.

- `shared/character.mjs` — `creatorFoundationalChanges()` and
  `makeoverChanges()` (legacy + creator). First adoption of a creator look stays
  free (it is character creation); dropping an authored character is
  foundational.
- `server/social.mjs` and `src/cloudflare/worker.ts` — both profile paths use
  `makeoverChanges()`, so `PATCH /api/profile` returns `403` with the offending
  `creator.*` fields and the makeover endpoint charges once for them.

### 3. A makeover is visible immediately

`session.makeover()` saved the new body but never asked the gateway to
re-broadcast, and the autosave that would have was skipped because the profile
already matched. Other players saw the change only after a reload.
`session.makeover()` now calls `realtime.sendAppearance()` after the charge is
accepted (accounts send no avatar; the gateway re-reads the saved profile).

### 4. Guest outfits are real, and the wardrobe tab stops pretending

Guest Save/Rename/Delete returned early while the studio flashed "Outfit saved to
your account". Guests now use the existing device outfit store, and the copy says
where the outfit lives. An authored character opening the legacy Wardrobe tab is
told to use the Creator tab instead of being shown controls the creator rig
ignores.

## Interfaces other modules rely on

- `AvatarConfig.creator` (optional) selects the authored rig; without it the
  legacy rig is used.
- Outfit config = `OUTFIT_FIELDS` + optional `creator` slice limited to
  `OUTFIT_CREATOR_FIELDS`. Foundational fields are never stored in an outfit.
- Presence/`appearance` protocol is unchanged: accounts send `{t:'appearance'}`
  with no avatar and the gateway re-reads the profile; guests send their
  validated local avatar.
- No schema change: `outfits.config_json` / `ll_outfits.config_json` simply may
  now contain a `creator` key. Older outfits without it load exactly as before.

## Tests

`server/test/character-outfits.test.mjs` covers the creator wardrobe slice,
`applyOutfit()` keeping the body, the paid rule for creator fields, the outfit
round trip through `POST/GET /api/outfits`, and the `403` on a free creator body
edit and on removing the authored character.

## Known limitations

- Creator body changes are checked on the Node API and the Worker profile routes;
  the realtime `appearance` message never accepts an account avatar, so it needs
  no separate check.
- The Creator Studio remains the place to dress an authored character; the
  legacy Wardrobe tab only explains that.
- No physical device test was run for these changes.
