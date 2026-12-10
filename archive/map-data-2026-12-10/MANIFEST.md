# Map data archive — 2026-12-10

Snapshot taken before the LoftLife city map was deleted. The world surface is
now empty, ready to be rebuilt from scratch.

## What was deleted from the active tree

All outdoor map content and the modules that built it:

- `src/game/worldBuilder.ts` — the whole city builder (terrain, road network,
  markings, sidewalks, buildings, venue shells, hotel exterior, airport campus,
  clothing store, salon, props, planting, NPCs, seats and placements).
  Replaced with an empty-surface builder that keeps the sky, the ground plate
  and the suite entrance transition.
- `src/game/venueBuilder.ts` — the eleven walk-up destinations and interiors'
  exterior shells/placements.
- `src/game/cityAssets.ts` — procedural street furniture, planting, planters
  and city massing.
- `src/game/cityKenneyBuildings.ts` — city block massing placements.
- `src/game/cityStreetProps.ts` — street furniture placements.
- `src/game/cityNatureTrees.ts` — street tree placements.
- `src/game/cityFoliage.ts` — shrub and foliage placements.
- `src/game/cityHotelProps.ts` — hotel forecourt props.
- `src/game/cityHotelEntrance.ts` — hotel entrance dressing.
- `src/game/meridianExterior.ts` — the Meridian exterior on its parcel.
- `src/game/airportCampusMesh.ts` — the airport campus exterior.
- `src/dev/exteriorPreview.ts` and `exterior-preview.html` — the hotel
  exterior preview harness.
- `src/hud/cityMapDraw.ts` — the street/block/landmark map renderer. Replaced
  with an empty-surface map.
- `src/components/CityMapModal.tsx` — the landmark, district, transit and
  destination lists. Replaced with the empty map plus the hotel directory.
- `src/game/cityCrowd.ts`, `shared/city-crowd.mjs` and
  `server/test/city-crowd.test.mjs` — the unwired sidewalk crowd and its test.
- `src/game/cityTraffic.ts` — the unwired ambient traffic system.
- `src/game/cityCaptureSpawns.ts` — the development capture positions.

## Snapshot kept for reference (not deleted)

These files describe coordinates and interiors that live systems still use.
They are copied here so the old layout can be restored or compared:

- `src/game/cityLayout.ts` — street grid, blocks, districts, landmark
  coordinates (kept for the suite entrance and walking bounds).
- `src/game/venues.ts` — destination interiors (kept; their outdoor shells are
  deleted).
- `shared/city-landmarks.mjs`, `shared/airport-campus.mjs`,
  `shared/airport-layout.mjs`, `shared/meridian-parcel.mjs`,
  `shared/transit-lines.mjs`, `shared/city-street-lines.mjs` — generated
  coordinates and layouts.

## Second pass — remaining map data

The rest of the city map data was deleted after the first merge:

- `src/game/cityLayout.ts` — street grid, blocks, districts and landmark
  coordinates. Replaced with neutral coordinate helpers and empty bounds.
- `src/game/venues.ts` — destination data. The types stay; the lists are empty.
- `src/game/venueInterior.ts` — venue lookup. It now always misses.
- `src/game/cityArtDirection.ts` — district and facade direction. Only the
  shared exposure and fill-light values stay.
- `shared/city-landmarks.mjs`, `shared/city-street-lines.mjs`,
  `shared/transit-lines.mjs`, `shared/transit-curb.mjs`,
  `shared/transit-hubs.mjs`, `shared/taxi-destinations.mjs`,
  `shared/safe-spawn.mjs` — emptied. No landmark, street, route, stop, taxi
  destination or door collision remains.
- `shared/airport-campus.mjs`, `shared/meridian-parcel.mjs` — deleted.
- `scripts/check-city-venues.mjs`, `scripts/check-transit-network.mjs`,
  `scripts/sync-city-landmarks.mjs`, `scripts/check-meridian.mjs`,
  `scripts/meridian-parcel-study.mjs` — deleted with their npm scripts.
- `server/test/city-landmarks.test.mjs`, `server/test/airport-campus.test.mjs`,
  `server/test/transit-curb.test.mjs` — deleted.

Transit, taxi and intercity travel now run with no routes or stations. They
reconnect as the map is rebuilt.

## What still works

Accounts, characters, suites, the Meridian interiors (lobby, hallway, suites,
amenities, boutique, rooftop), the airport terminal interior, the clothing
store interior, multiplayer, economy, social systems, the backend and all
unrelated assets are unchanged.

## Restore

Copy a file from `files/` back to the same relative path. To restore the whole
map, copy every file back, then remove the empty-world replacement of
`src/game/worldBuilder.ts`, `src/hud/cityMapDraw.ts` and
`src/components/CityMapModal.tsx` in favour of the archived versions.
