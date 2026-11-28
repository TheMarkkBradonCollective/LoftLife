# LoftLife wearable and character-asset source intake

## HumanForge — pinned CC0 collection

- Repository: https://github.com/abdulrehman043/humanforge
- Pinned release: `v0.5.0`
- Verified manifest: 43 clothing, 19 hair, 12 eyebrow and 4 eyelash GLB proxies (78 total).
- Additional CC0 community source pack: `hair01`, containing nine individually catalogued community hair styles in `tools/extra-assets.json`.
- Import: `npm run assets:humanforge`
- Dry run: `npm run assets:humanforge:dry`

The importer stages clothes, hair, eyebrows, eyelashes, referenced textures, preview thumbnails, the community hair source archive, and license/provenance records. It excludes bodies, face meshes, teeth, tongues, eyes, creator UI/code and the separate 2D wardrobe.

### Runtime compatibility gate

These assets are staged only. HumanForge proxy placement/material conventions differ from LoftLife's CharacterCreator avatar. Do not expose them as live player wearables until they have been fitted to both supported body types, correctly attached/weighted to the game_engine skeleton where required, and tested for clipping during idle, walking, running and emotes.

Assets are stored under `public/models/humanforge-wearables/`; previews remain under `public/catalog-previews/`. The R2 uploader publishes them under `catalog/v1/models/humanforge-wearables/`.

## MakeHuman Web Studio

- Repository: https://github.com/jontechlabs/makehuman-web
- This is a clothing authoring/fitting tool, not a separate verified ready-to-use collection.
- Use it as a source-format/fitting workflow. Each imported third-party package must retain its own license and provenance.

## Capybara3D

- Repository: https://github.com/GamesRedone/Capybara3D
- Public repository is a browser-based VRM creator; no bundled 3D clothing collection or per-item redistribution license was verified.
- No unverified external library assets are imported.

## Lurax source

The exact source still needs verification. Do not import until the exact URL and redistribution license are confirmed.

## Accessories

HumanForge's pinned manifest has no dedicated jewelry, watches, glasses, bags or handheld accessory category. LoftLife's existing accessory options remain in place; additional third-party accessory models require a source collection with clear per-item redistribution terms.

## Import and publish

The GitHub Actions workflow imports the pinned assets and uploads models, textures, previews and provenance to the existing `loftlife-assets` R2 bucket. It requires the existing Cloudflare R2 secrets. Staged assets are not automatically enabled in the player wardrobe.


## Source transform preservation policy

Imported models must render from their original GLB setup by default. Preserve the source node hierarchy, transforms, pivot/origin, scale, rotation, mesh geometry, materials, textures and bind matrices. The import pipeline must not normalize bounds, recenter pivots, auto-scale, rotate, recolor or otherwise rewrite a model.

If a particular asset needs fitting for a specific avatar, store that as an explicit per-asset override separate from the original model. Keep the original source file immutable and allow the override to be disabled. Rig retargeting is a separate, validated operation; it must not silently rewrite the asset's authored transforms.
