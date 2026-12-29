# Virtual Indore — Architecture

## Design goals

1. Run on free infrastructure as one process.
2. Keep the code modular enough to explain and evolve.
3. Make realtime movement responsive without trusting the client blindly.
4. Keep professional data relational and durable.
5. Avoid paid services until product usage justifies them.

## Runtime topology

```text
Browser
  ├─ React product UI
  ├─ React Three Fiber city
  ├─ REST requests ───────────────┐
  └─ Socket.IO connection ────────┤
                                  ▼
                         One Node.js process
                         ├─ Fastify REST API
                         ├─ Socket.IO realtime
                         ├─ Static frontend
                         └─ SQLite database file
```

One origin simplifies cookies, CORS, deployment, and WebSocket routing. It also fits free hosting plans that provide a small number of dynamic apps and limited memory.

## Frontend

The client is a React and TypeScript application built with Vite.

- `App.tsx` owns session state, panel state, data refresh, and socket lifecycle.
- `components/Onboarding.tsx` owns the landing page, authentication, and profile/avatar editor.
- `components/Panels.tsx` owns people, profile, jobs, messages, referrals, and notifications.
- `world/WorldCanvas.tsx` owns camera, keyboard/touch movement, collision checks, and local movement emission.
- `world/City.tsx` procedurally builds districts, landmarks, roads, signs, trees, lamps, and colliders.
- `world/Avatar.tsx` renders modular professional avatars and name labels.

React state is not updated for every animation frame. The render loop owns camera and movement; React receives throttled local movement for HUD and proximity calculations.

## Backend

The backend is a modular monolith:

- `modules/auth.ts` — password hashing, sessions, cookies
- `modules/api.ts` — validated REST endpoints
- `modules/notifications.ts` — durable in-app notifications
- `db/database.ts` — SQLite schema, seed professionals/jobs, row mapping
- `realtime/socket.ts` — authenticated presence, movement validation, teleport, typing, and domain-event delivery
- `realtime/events.ts` — internal event bus between API and realtime layers

REST is used for durable operations. Socket.IO is used for ephemeral presence and live delivery. Messages, connections, referrals, and notifications are always persisted before live events are emitted.

## Data model

Core tables:

- `users`
- `sessions`
- `connections`
- `conversations`
- `messages`
- `jobs`
- `referrals`
- `notifications`
- `blocks`
- `reports`

SQLite runs in WAL mode. The database file belongs under `DATA_DIR` in production so it survives redeploys on Embarko.

## Authentication and security

- Passwords are hashed with Node's `scrypt` and unique salts.
- Session tokens are random; only SHA-256 hashes are stored.
- Session cookies are HttpOnly and SameSite=Lax.
- Secure cookies are enabled when the request arrives over HTTPS.
- API inputs are validated with Zod.
- Auth and demo endpoints are rate-limited in memory.
- Referral creation has a daily limit.
- Blocked users are removed from directory and presence views.
- Socket connections require the same session cookie as REST requests.

## Realtime movement

The local avatar moves immediately for responsiveness. The client sends throttled movement updates. The server:

- Clamps positions to world bounds
- Limits movement based on elapsed time and maximum speed
- Derives the current district from position
- Broadcasts presence updates to other users
- Removes presence after the final socket disconnects
- Supports reconnect and district teleport

Remote avatars interpolate toward their latest authoritative positions. Demo professionals follow deterministic paths on the server so every visitor sees the same living city.

The current implementation broadcasts presence to the whole small world. At larger scale, the next step is spatial interest management: divide the city into cells and send only nearby users plus district-level summaries.

## 3D city

The city uses a hybrid approach: OpenStreetMap-derived road and building-footprint layout for geographic recognition, with hand-modelled landmark façades and procedural detail for the premium semi-realistic stylised look. Whole-city photogrammetry and paid map-tile services are deliberately avoided because the project must remain free to deploy and performant on Embarko.

OpenStreetMap data is © OpenStreetMap contributors and available under the Open Database License (ODbL). Any shipped OSM-derived layout must retain that attribution and make the derivative layout data available under ODbL where required. TerraPrinter/Blosm-style exports may be used as layout references, but their generic extruded buildings are not a substitute for hand-modelled Rajwada, Apollo Tower, Vijay Nagar, or New Palasia façades.

Recognizable elements include:

- Rajwada's seven-storey central gateway, stone lower floors, wooden upper floors, balconies, and jharokhas
- Vijay Nagar corporate buildings, shopfronts, and referral signage
- New Palasia startup/café street
- Apollo Tower modelled from its real MG Road commercial-complex form
- Roads, plaza, fountain, trees, lamps, and district signs

Buildings use generated canvas textures for windows and signage. Instancing, merged geometry, quality settings, and a capped device-pixel ratio help performance on laptops and mid-range phones.

## Scaling path

When usage grows beyond the free tier:

1. Move SQLite to PostgreSQL.
2. Move presence and rate limits to Redis.
3. Split realtime into its own service.
4. Add spatial cells and district instances.
5. Move uploads to object storage with private signed URLs.
6. Add email/push notification workers.
7. Add search indexing and recommendation services only when data volume requires them.

The module boundaries are designed so these are infrastructure changes, not a product rewrite.
