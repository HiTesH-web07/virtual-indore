# Virtual Indore: prompts for Muse

Kaise use karein:
- Ek time par ek hi prompt do, isi order mein. Agla tabhi do jab pichhla screenshots ke saath sahi ho.
- Har prompt ke saath `indore-landmarks.geojson` attach karo.
- Prompt 3, 4 aur 5 ke saath us area ki apni photos bhi attach karo (list sabse neeche hai).

---

## Prompt 1: Security and broken features

```text
Fix only these issues. No new features, no visual changes.

SECURITY
1. isAdmin must require a verified email. An unverified signup with an ADMIN_EMAILS address must not get admin access.
2. Return dev codes and reset tokens only when EXPOSE_DEV_CODES=1, never based on NODE_ENV. Password reset must give the same response for existing and unknown emails, even when SMTP is missing or fails.
3. Company verification must check that the email domain belongs to that company, using an approved company-to-domain list. Unknown companies go to admin approval.
4. Require a verified email to post jobs. New jobs start as "pending" until an admin approves them.
5. Set TRUST_PROXY_HOPS correctly for the real host and document it. Otherwise all visitors share one rate limit and guest login stops after 20 per 15 minutes. Confirm the session cookie is Secure on HTTPS.
6. Demo people must show "Demo professional", never "Verified".

BROKEN FEATURES
7. public/models/avatar-man.glb and avatar-woman.glb are missing from git. Commit them. Missing files under /models and /assets must return 404, not index.html.
8. App.tsx: the Referral Hour, Admin, 2D list and quality buttons are only in the 2D header. Add them to the 3D header (hud-top) and remove the duplicates from 2D.
9. At 1280px and below, ".hud-btn span" hides labels and unread badges. Keep badges visible and add an aria-label and tooltip to every icon button.

PERFORMANCE
10. socket.ts runs a database query for every viewer on every movement. Cache block lists in memory, batch movement into one update per viewer 10 times a second, and send only nearby users. With 100 moving users, median API response must stay under 50 ms.
11. The draw-call test reads only the last post-processing pass. Set info.autoReset=false and measure a full frame.

PROOF
Make a fresh git clone in a new folder, then install, build and run every test there. Show me the full output. Do not say done if any test fails.
```

---

## Prompt 2: Real map layout for the whole app

```text
The current city is invented. Replace it with real Indore geography. Do layout only in this step: grey blocks, no facades, no decoration.

Real positions (metres from Rajwada Palace) are in the attached indore-landmarks.geojson. It proves the current map is wrong: Vijay Nagar is about 4.2 km EAST and 3.6 km NORTH of Rajwada, not west. Apollo Tower is only about 45 m from Palasia Square, so New Palasia and Apollo Tower are ONE district.

Build 3 districts. Each is a separate scene at true scale, loaded only when the user travels there:
  A. Rajwada:      centre 22.7180, 75.8548, radius 300 m
  B. Palasia:      centre 22.7232, 75.8845, radius 300 m (includes Apollo Tower)
  C. Vijay Nagar:  centre 22.7513, 75.8945, radius 400 m, plus
                   the malls: centre 22.7444, 75.8943, radius 200 m (C21 Mall, Malhar Mega Mall)

1. For each centre download the data from https://overpass-turbo.eu (replace RADIUS, LAT, LON):
   [out:json][timeout:60];
   (way["building"](around:RADIUS,LAT,LON);
    relation["building"](around:RADIUS,LAT,LON);
    way["highway"](around:RADIUS,LAT,LON);
    way["leisure"](around:RADIUS,LAT,LON);
    node["shop"](around:RADIUS,LAT,LON);
    node["amenity"](around:RADIUS,LAT,LON););
   out geom;
   Save the results in the repo as data files. If you cannot reach the site, stop and ask me to download them. Never invent replacement data.
2. Convert latitude/longitude to metres: 1 unit = 1 metre, east = +X, north = -Z. Do not move, resize, straighten or invent roads and buildings.
3. OpenStreetMap may be missing buildings. Count the buildings per district and tell me. Fill gaps only from Google Open Buildings footprints.
4. Take heights from OSM building:levels, then Google Open Buildings 2.5D Temporal. If both are missing, use a guess and list every guessed building.
5. Road width by type: main road, street, lane. Add footpaths and real junction shapes. Keep the narrow lanes around Rajwada and Sarafa narrow.
6. Update everything that assumes the old small map: WORLD_BOUND, server speed limits, districtCenters, districtSpawns, districtForPosition, colliders (use real building outlines, not circles or boxes), camera collision, demo people paths, shadows, fog and minimap. Replace apollo-tower with palasia in the database too, with a migration for existing users and jobs.
7. Draw the minimap from the same real data, north up. The travel screen shows the true directions and distances between districts.
8. Everyone who arrives in a district spawns near one meeting point on open ground, so people meet instead of scattering over 600 m.
9. Credit "© OpenStreetMap contributors" and Google Open Buildings in the app.

PROOF: for each district show a top-down screenshot of your layout beside the OpenStreetMap map of the same area, plus building and road counts. Then STOP and wait for my approval.
```

---

## Prompt 3: Rajwada district

```text
Build the real look of the Rajwada district on the approved layout. My photos are attached. Work only from my photos and the map data. If a photo is missing for something, list it and ask me. Do not guess.

LANDMARKS
- Rajwada Palace: match the photos for the number of floors, the central gateway, wooden balconies, jharokhas, columns, stone and wood colours. If /public/models/rajwada.glb exists, use it and do not make your own version.
- Gopal Mandir, right next to the palace.
- Sarafa Bazaar lane, about 300 m west: narrow, dense, small shops.

STREETS
- At least 10 different old-market facades based on the photos: ground-floor shops with shutters, 2-4 floors above, balconies, faded paint, AC units, water tanks.
- Hindi and English shop signboards. Use invented shop names, not real brands.
- Overhead wires, poles, parked scooters, autos, food carts, uneven footpaths.
- No repeated window-grid boxes, no cube trees, no purple or neon buildings.

PROOF: for each of my photos, show a screenshot from the same camera position beside it. List every visible difference, fix the 5 biggest, and show them again.
```

---

## Prompt 4: Palasia district (with Apollo Tower)

```text
Build the real look of the Palasia district on the approved layout, using my attached photos. Follow the same rules as Rajwada: only photos and map data, no guessing, ask for missing photos.

LANDMARKS
- Apollo Tower on MG Road: footprint about 47 x 28 m. Match the photos for floors, window pattern, colours, ground-floor shops and entrance.
- Palasia Square: real junction shape, signals, dividers, and any metro construction visible in the photos.

STREETS
- Busy MG Road commercial frontage: showrooms, offices, clinics, banks, large signboards, glass mixed with older concrete buildings.
- Inner lanes: cafes, small offices, bungalows, trees.
- At least 8 different facades from the photos. Invented shop names, no real brands.

NETWORKING
- One cafe terrace as the meeting point for founders and freelancers, on open ground near the spawn point.

PROOF: the same photo-by-photo comparison as Rajwada.
```

---

## Prompt 5: Vijay Nagar district

```text
Build the real look of the Vijay Nagar district on the approved layout, using my attached photos. Same rules: only photos and map data, no guessing, ask for missing photos.

LANDMARKS
- Vijay Nagar Square: the real wide junction with its dividers, signals and service roads.
- Mangal City Mall: footprint about 75 x 158 m, north of the square.
- Meghdoot Garden: large park west of the square, about 290 x 225 m, with real tree cover.
- C21 Mall (about 122 x 78 m) and Malhar Mega Mall (about 116 x 163 m), about 750 m south on AB Road.

STREETS
- Wide AB Road with dividers, service lanes, trees and street lights.
- Modern commercial buildings: glass and panel fronts, IT offices, coaching centres, gyms, restaurants, hoardings.
- At least 8 different facades from the photos. Invented names for ordinary shops.

NETWORKING
- Referral Hour happens at one visible outdoor spot near the spawn point, with a live countdown and the people who RSVPed.

PROOF: the same photo-by-photo comparison as Rajwada.
```

---

## Prompt 6: People and street life

```text
Make the city feel alive in all three districts. No game mechanics.
1. Avatars: realistic proportions, 6 or more body and clothing options including kurta, salwar, formal and casual wear, with idle, walk, run, wave and talk animations. Profile choices for skin, hair and clothes must really change the avatar. Free licences only, and list them.
2. Autos, two-wheelers, cars and city buses moving on the real roads, on the left side.
3. A few background walkers who are clearly not users and have no name tag.
4. Morning, evening and night lighting based on Indore time. Shop signs and street lights glow at night.
5. Soft ambient sound per district, off by default, with a mute button.
```

---

## Prompt 7: Performance and final check

```text
Make all three districts fast without changing how they look up close.
1. Load only the current district. First load under 15 MB, each other district under 10 MB. Compress models (Draco or Meshopt) and textures (KTX2).
2. Merge and instance geometry, use simpler versions far away, and hide what the camera cannot see. Under 300 draw calls for a full frame, including shadows.
3. 60 fps on an ordinary laptop, 30 fps on a mid-range Android phone. Low quality mode switches on automatically on slow devices.
4. The camera never enters a building at any spawn point.
5. Mobile: joystick instead of arrow buttons, and all panels usable at 390 px width.

PROOF, from a fresh git clone in a new folder: full output of every test; draw calls, download size and fps for each district; one desktop and one mobile screenshot of each district; two browsers seeing each other walk, wave and chat. Do not say done if anything fails.
```

---

## Photo list (khud khinchni hai)

Din ki roshni mein, phone seedha pakad kar. Kisi ka chehra paas se mat lo.

**Rajwada (60-80 photos)**
- Palace: poora saamne se, dono kone se, gate, har manzil, balcony, khambe, deewar ka texture
- Gopal Mandir: saamne aur side se
- Chowk ke beech mein khade hokar 8 dishaon mein
- Kam se kam 15 dukaanein, seedha saamne se
- Sarafa lane: 10 photos
- Taar, khambe, thele, auto, footpath

**Palasia (40-50 photos)**
- Apollo Tower: saamne, dono side, entrance, neeche ki dukaanein
- Palasia Square: 8 dishaon mein
- MG Road ki 12 buildings, seedha saamne se
- Andar ki gali: 8 photos

**Vijay Nagar (50-60 photos)**
- Vijay Nagar Square: 8 dishaon mein
- Mangal City, C21, Malhar Mega Mall: har ek ki 5 photos
- Meghdoot Garden: gate aur andar
- AB Road ki 12 buildings, seedha saamne se

---

Map data in indore-landmarks.geojson: © OpenStreetMap contributors, ODbL 1.0
