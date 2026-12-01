# Avatar creator source integration

LoftLife keeps its existing CharacterCreator runtime as the default avatar path. These four projects are being brought into the production pipeline as compatible sources and authoring tools, not copied wholesale into the game.

## Sources

| Source | What it contributes | Integration path | Rights / constraints |
|---|---|---|---|
| [HumanForge](https://github.com/abdulrehman043/humanforge) | MakeHuman/MPFB-based 3D human system, morphs, hair and clothing catalog | Build the documented 3D package; normalize GLB assets and test against LoftLife rigs | SDK is MIT; its documented base assets and listed community packs are CC0. Preserve per-item source/license metadata. |
| [MakeHuman Web Studio](https://github.com/jontechlabs/makehuman-web) | Browser-based character authoring, layered clothing, grooming, rigging and export | Use as a separate authoring tool; bring in validated GLB/glTF exports and separately licensed CC0 assets | App is AGPL-3.0 and alpha. Do not bundle its app code into LoftLife. The project says its separately published MakeHuman core asset bundle is CC0; verify the actual bundle manifest. |
| [Lurax Character Creator](https://github.com/Lurax14/character-creator) | Assemble body, hair, clothes, shoes and accessories from GLB parts; export one GLB | Use as an external GLB assembly tool; import original or licensed exports | Repository README says it ships with no sample parts. Verify its code license before copying any code. |
| [Capybara 3D](https://github.com/GamesRedone/Capybara3D) | Browser creator with GLB/VRM export and mesh optimization | External export source only; normalize and validate permitted exports | Repo says it uses a separate Games Redone Character Asset Library and states Games Redone copyright/all rights reserved. Do not copy its app or library without permission. |

## Import contract

Every external model must pass through the same LoftLife intake checks before it can appear in the live wardrobe:

1. Confirm the model and every embedded texture/material have a documented license and source.
2. Accept GLB as the normalized runtime format. Convert glTF/VRM only in a controlled build step.
3. Validate scale, forward axis, origin, skeleton, bone names, skin indices, material count and texture sizes.
4. Retarget or rebind to the LoftLife avatar skeleton; reject assets with missing required bones.
5. Test both supported body presets and the existing idle, walk, run and emote animations.
6. Check clipping, transparency, draw calls, mobile memory and LOD.
7. Store approved model files in Cloudflare R2 and catalog metadata in the existing asset catalog. Do not put user-local creator saves into the game.

## Current implementation boundary

- Existing CharacterCreator remains the live fallback and baseline.
- HumanForge is the first candidate for importing additional actual 3D assets because its documented MakeHuman/MPFB source assets are CC0.
- MakeHuman Web Studio, Lurax Character Creator and Capybara 3D are authoring/export sources; their repositories are not four ready-to-use compatible wardrobe packs.
- No new external garment is considered production-ready until it has passed the rig and animation checks above.
