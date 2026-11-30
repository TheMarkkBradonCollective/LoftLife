# City realism pass

The city should read as the same product as the Character Creator avatars: photographed
materials, contact shadows, and a single daylight rig, with the low tier still
playable on a phone or software GL.

## What changed

- **Roads, sidewalks, plazas, curbs, grass.** Photo maps (ambientCG, CC0) sampled in
  world metres. The old asphalt canvas baked lane dashes into a tile and repeated
  it across the whole street grid; those dashes are gone. Lane paint stays real
  geometry. A second rotated sample plus a large-scale brightness break keeps the
  repeat from reading as a stamp.
- **Hotel.** Burgundy carpet with a border (the red mat was an untinted box — the
  texture lookup only matched a plane). Turned brass stanchions with a rope,
  slatted benches, stone planters with leaf cards, and a framed luggage cart
  replace the box, sphere and icosahedron props. The ground floor has a plinth,
  pilasters, recessed bays and a glass canopy with a fascia. Limestone is a
  triplanar plaster map.
- **Airport and clothing shop.** Plaster maps on the shells, a kerb canopy at the
  terminal, and sedan-shaped drop-off cars. Storefront planters use the same
  leaf cards as the median shrubs.
- **Light.** Poly Haven CC0 HDRI (`kloofendal_48d_partly_cloudy_puresky`, 1K) is
  the outdoor environment on medium and high, at a reduced intensity so it adds
  reflections without stacking on the sun. Interiors keep the neutral room probe
  and their own exposure. ACES tone mapping, a mild outdoor grade (off indoors),
  a high bloom threshold, and directional shadows. Fog sits further out so nearby
  streets are not washed to the sky colour.
- **Foliage.** Crossed alpha cards for median shrubs and planter tops. Kenney
  trees remain on medium/high, capped by tier.
- **Capture.** `?dev=capture-city` forces the high tier via `shared/city-render-tier.mjs`.
  `&tier=low` or `&tier=medium` pins a diagnostic still. Software GL still skips
  SSAO. Phones and any GPU without a half-float color buffer skip the composer,
  so ACES and the sRGB transfer run once in the forward pass. The outdoor grade
  stays in linear HDR and does not clamp before tone mapping. Bloom on medium
  only catches values already above 1.45.

## Tiers

| Tier | Maps | Shadows | HDRI | Bloom | SSAO |
| --- | --- | --- | --- | --- | --- |
| low (software GL, or the low setting) | color | off | room probe | off | off |
| medium (phones that asked for high) | color + roughness | on | HDRI | very light, or off without half-float | off |
| high / capture | color + roughness + normal | on | HDRI | on | on, except software GL |

Textures are 1K JPEG. A KTX2 encode needs BasisU / `toktx`, which this environment
does not have; paths already go through `assetUrl()` so the same files can be
mirrored to R2 with `VITE_ASSET_BASE_URL`.

## Licenses

`public/textures/city/LICENSES.md`.
