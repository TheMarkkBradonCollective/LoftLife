# LoftLife clothing source intake

## Scope

This intake is for **3D clothing only**. It does not add or replace LoftLife's avatar creator, body, face, hair system, or character customization flow.

## HumanForge — imported source collection

- Repository: https://github.com/abdulrehman043/humanforge
- Pinned asset release: `v0.5.0`
- Verified 3D clothing catalog: 43 proxies
- Includes suits, casual outfits, sportswear, dresses, shoes, hats, and generated modest-wear garments.
- Asset license: CC0-1.0; keep `LICENSE.ASSETS.md` and per-item provenance with the imported files.
- Import command: `npm run assets:humanforge`
- Dry run: `npm run assets:humanforge:dry`

The importer downloads only `kind: clothes` GLB proxies, their referenced PBR textures, and clothing preview thumbnails. It excludes body, face, hair, creator code/UI, and the separate 2D Forge2D wardrobe.

### Runtime compatibility gate

HumanForge garments are authored for a Mixamo skeleton (`mixamorig:` bone names). LoftLife's existing CharacterCreator avatar uses the `game_engine` skeleton (for example `pelvis`, `spine_01`, `upperarm_l`). The imported garments are therefore staged as source assets and are **not** added to the live player wardrobe by this change. They must be retargeted and checked against the existing body, both supported body types, and the game's animations before being enabled.

Imported source models are stored under `public/models/humanforge-clothing/source/`, textures under `public/models/humanforge-clothing/textures/`, and previews under `public/catalog-previews/`. The R2 uploader publishes them under `catalog/v1/models/humanforge-clothing/` and the existing preview prefix.

## MakeHuman Web Studio

- Repository: https://github.com/jontechlabs/makehuman-web
- This is a clothing authoring/fitting tool and MakeHuman package importer, not a separately verified collection of unique, ready-to-use 3D garments.
- Its core MakeHuman assets are CC0, but third-party community garments retain their own license.
- We will use it as a source-format/fitting workflow, not import its AGPL application code into LoftLife. Any new garment package must be individually licensed and exported/validated before intake.

## Capybara3D

- Repository: https://github.com/GamesRedone/Capybara3D
- The public repository is a browser-based VRM creator and contains no bundled 3D clothing model collection.
- It references an external Games Redone Character Asset Library, but the repository does not provide the clothing binaries or per-item redistribution licenses needed for a safe import.
- No Capybara3D creator code or unverified external assets are imported.

## Lurax source

The previously mentioned Lurax clothing source could not be matched to a verifiable public repository or asset pack. It is not included until its exact source URL and per-item license can be verified.

## Existing CharacterCreator wardrobe

LoftLife's existing CharacterCreator assets remain the live wardrobe foundation. Its current adapter expects garments compatible with the CharacterCreator `game_engine` rig. Do not bypass that compatibility gate or replace the avatar system to make an external clothing pack appear to work.

## Import and publish

After this change is merged, run the GitHub Actions workflow **Import HumanForge clothing assets**. It imports the pinned collection and uploads models, textures, previews, and license evidence to the existing `loftlife-assets` R2 bucket. The workflow requires the existing Cloudflare R2 secrets.
