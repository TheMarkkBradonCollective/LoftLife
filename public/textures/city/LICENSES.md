# City PBR and lighting assets

These files are the runtime copies used by `src/game/cityPbr.ts` and
`src/game/cityEnvironment.ts`. They are served from `public/` in development
and from the same path under `VITE_ASSET_BASE_URL` when the R2 bucket mirrors
`public/` (see `src/game/assets/assetUrl.ts`).

| Path | Source | License |
| --- | --- | --- |
| `pbr/asphalt/` | [ambientCG Asphalt 033](https://ambientcg.com/view?id=Asphalt033) 1K JPG (color, normal GL, roughness, ambient occlusion) | **CC0 1.0** |
| `pbr/concrete/` | [ambientCG Concrete 034](https://ambientcg.com/view?id=Concrete034) 1K JPG | **CC0 1.0** |
| `pbr/grass/` | [ambientCG Grass 004](https://ambientcg.com/view?id=Grass004) 1K JPG | **CC0 1.0** |
| `pbr/carpet/` | [ambientCG Carpet 001](https://ambientcg.com/view?id=Carpet001) 1K JPG, tinted burgundy in-engine | **CC0 1.0** |
| `pbr/plaster/` | [ambientCG Plaster 001](https://ambientcg.com/view?id=Plaster001) 1K JPG | **CC0 1.0** |
| `pbr/wood/` | [ambientCG Wood 094](https://ambientcg.com/view?id=Wood094) 1K JPG | **CC0 1.0** |
| `hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr` | [Poly Haven — Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) 1K HDR | **CC0 1.0** |

ambientCG: https://ambientcg.com/about (CC0). Poly Haven: https://polyhaven.com/license (CC0).

The airfield south of 30th Street reuses the CC0 asphalt and concrete above for the runway, taxiway, apron and drop-off. Runway markings, the security fence, the terminal shell, the tower and the parked airliners are original procedural geometry, not a third-party model kit.

Lobby seating, the reception desks, the grandfather clock, the airport check-in counters and the gate chairs are original procedural geometry (legs, cushions, bevels). They are not a Kenney or Quaternius mesh.

JPEGs were recompressed from the official 1K JPG zips (quality 78–88) so the
repo stays small. Normals are OpenGL-style (`NormalGL`). The low graphics tier
samples color only; medium adds roughness; high adds normals. HDRI lighting is
used on medium and high (and on `?dev=capture-city`, which forces high).

KTX2 siblings are not shipped: this environment has no BasisU / `toktx`
encoder. `assetUrl()` already points at R2 when `VITE_ASSET_BASE_URL` is set,
so a later upload can swap in `.ktx2` without changing scene code once a
transcoder path is added beside these JPEGs.
