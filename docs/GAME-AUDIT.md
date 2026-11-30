# LoftLife game audit

Audit of the playable city, map, transit, auth, bathrooms, and interactions against `plan.md`, `CITY-MASTERPLAN.md`, and the world-cohesion notes. Street geometry was not redesigned. Lighting and post-processing files owned by the open daylight and realism changes were left alone.

## Map

The HUD minimap was a decorative gradient. It did not draw the generated A–Z / 1st–30th grid, did not shear avenues the way the world does (`x = u + 0.42·z`), and the player marker did not follow heading between React renders. The menu minimap plotted `u` as if it were world `x`, so the diagonal city was drawn as a rectangle. The full-screen map drew the real grid, but its bus dots were a decorative list, not the stops you can board, and the player arrow was rotated the wrong way (`-yaw`). The canvas was a fixed 900×620 bitmap, so phone screens scaled a desktop drawing.

Location text used a tight “on the street” test. Standing on the sidewalk beside M Street could read as “Near …” instead of the street you were on, and the hotel, airport, clothing shop, and plaza were unnamed.

**Fixed here.** The minimap, the full-screen map, and the menu map share one world-space drawing. They show district blocks, the real road classes (M Street and 15th Street read as the main avenues), the 16th Street viaduct, rideable bus and rail stops, hotel / airport / Threads / salon, and a heading arrow (yaw 0 points down the map, which is +Z). Labels stay on a phone-sized canvas. “M St & 15th St” is the origin. A position inside the hotel block is prefixed “Grand Hotel”.

## Transit stops

Stops were built on street centrelines. A bus you boarded was standing in the middle of the intersection, and the same coordinates were used for the vehicle, so moving only the pad would have put the bus on the sidewalk.

**Fixed here.** Each stop now has a sidewalk boarding pad and a separate lane dwell. Pads sit about 1.45 m past the curb and 7.5 m past the cross street, so they clear the crossing. Buses dwell in the outer lane. Routes that turn insert a grid corner so the vehicle stays on the road. The Node server and the Cloudflare Worker both use that shared timetable. Rail platforms sit on the 16th Street sidewalk, past the crossing avenue; the train dwells on the viaduct beside the platform. Green and blue platforms use opposite sidewalks. Shelters stand on the pad, nudged back toward the buildings. `npm run check:city` now fails if a pad is in the roadway, inside a building footprint, or far from its lane.

## Objects that were in the wrong place

The rail platforms above were the concrete case: they sat on the avenue centreline, inside the intersection. Shelters used to be offset from a centreline stop, which put them in the road; they now follow the sidewalk pad.

Corner lamps and trees are generated from the curb (`block.uMin` is the curb, not the building face) and land on the sidewalk. This pass did not move them. Viaduct piers stay in the middle of 16th Street because they hold the track up.

## Interactions

Doors, elevators, ATMs, the shop, the closet, sit/lie, hotel check-in, and transit boarding all have prompts in the viewport. The bathroom mirror prompt still aims at the sink. Boarding uses the sidewalk pad and a 10 m radius, so you board from the curb rather than from the lane. No interaction in this pass was found to be wired to a missing handler. Feedback that only appears as a prompt with no result is called out under bathrooms: “RESTROOMS” signs do not open a room.

## Sign in and sign up

The form works for a happy-path login, but it is awkward on a phone and it can destroy a guest visit:

- Inputs are 14 px, so iOS zooms the page when the keyboard opens.
- There is no way to show the password.
- Sign-in requires 3 characters even when the field is an email, and the browser is told it is a username.
- The client does not check the same handle, email, and password rules the server uses (`[a-z0-9_]{3,20}`, a real email, password 10–200). The server then rejects with a generic error.
- The X and “Play offline” buttons call `continueOffline()`, which sets the session to offline. If you were a guest, the app treats that as the end of the guest visit and reloads the saved offline suite, dropping the guest room.

Session persistence, the Cloudflare token path, and local registration are already covered by `server/test/edge-auth.test.mjs`. Those paths were not rewritten.

**Not fixed in the map change.** Follow-up: the auth screen.

## Bathrooms

Suites have a sink, a cabinet, and a mirror. There is no toilet, shower or tub, towel rack, tile, or bathroom door. The hotel lobby, the airport, and the concourses have RESTROOMS signs and no fixtures. The clothing shop has fitting mirrors and no restroom. Venue interiors have no restrooms. Kenney CC0 bathroom models (toilet, sink, mirror, shower, tub) are already in `public/models/kenney/furniture/` and licensed in `public/models/kenney/LICENSE.txt`.

**Not fixed in the map change.** Follow-up: real bathrooms.

## What this change does not touch

Outdoor daylight, HDRI, and post-processing stay with the open lighting changes. Interior lights and the 360 interior camera are unchanged.
