# Virtual Indore

Virtual Indore is a browser-based 3D professional networking platform set in Indore, Madhya Pradesh. People create a professional profile and avatar, explore recognizable districts, meet other professionals in realtime, connect, message, discover jobs, and send structured referral requests.

The product is intentionally designed as a professional networking world—not a game. The core loop is:

**Discover the right person → understand their intent → build trust → start a conversation → discuss an opportunity or referral.**

## Current MVP

- Premium landing page and guest demo
- Email/password accounts with secure server-side sessions
- Professional onboarding and profile editing
- Modular avatar customization
- Stylized 3D city with Rajwada Plaza, Vijay Nagar, New Palasia, and Apollo Tower
- WASD/arrow movement, camera orbit, zoom, collision, fast travel, and mobile movement controls
- Realtime multiplayer presence and avatar movement with Socket.IO
- Clearly labelled demo professionals so the city never feels empty
- Proximity prompts and clickable avatars
- Server-side searchable/paginated professional directory with intent and district filters
- Connection requests
- One-to-one professional messaging with latest-message loading and load-older pagination
- Job board and job posting
- Structured referral requests with forward-only status transitions
- Verified employee badge through company-email OTP; only verified employees can accept/submit referrals for that company
- Proximity wave: wave nearby, they accept, and a first chat opens without a connection
- Weekly Saturday 11 AM IST Referral Hour in Vijay Nagar with RSVP
- In-app notifications
- Block and report controls, plus admin report/job moderation
- Email verification and password reset through self-configured SMTP
- 2D list mode with the full networking feature set for slow phones
- Low/high graphics quality setting and camera wall-collision handling
- Golden-hour sky, bloom/vignette/SMAA post-processing, animated clouds and fountain
- Hand-modelled seven-storey Rajwada gateway with stone lower floors, timber balconies/jharokhas, statue, palms and elephants
- Apollo Tower modelled as the real white/maroon MG Road commercial complex, plus café street, corporate landscaping, vehicles, auto-rickshaws, traffic lights, benches, planters and string lights
- Live minimap with districts, professionals and local-player direction

## Free-first architecture

Virtual Indore is designed to run as **one Node.js process** so it can fit a free Embarko dynamic app without paid database, Redis, storage, or realtime services.

| Layer | Technology | Why |
|---|---|---|
| Web UI | React, TypeScript, Vite | Fast product UI and a small production bundle |
| 3D world | Three.js, React Three Fiber, Drei | Modular browser-native 3D without a game-engine download |
| API | Fastify, TypeScript, Zod | Lightweight, validated REST APIs |
| Realtime | Socket.IO | Presence, movement, messages, and notifications in the same process |
| Database | SQLite with WAL mode | Persistent relational data without a paid database service |
| Auth | Scrypt password hashing, hashed session tokens, HttpOnly cookies | No paid auth provider required |
| Deployment | One process serving API, WebSockets, and built frontend | Fits constrained free hosting and avoids CORS complexity |

The frontend and backend share TypeScript contracts from `src/shared`. Domain modules are separated inside the server so the project can later move to PostgreSQL, Redis-backed presence, and independently scaled realtime services without rewriting the product.

## Repository structure

```text
src/
  client/
    components/       Landing, auth, profile editor, networking panels
    lib/              Browser API helpers
    world/            3D city, avatars, camera and movement
  server/
    db/               SQLite schema, seed data and profile mapping
    modules/          Auth, REST API and notifications
    realtime/         Socket.IO presence and domain events
  shared/             Shared product types and district logic
docs/
  ARCHITECTURE.md
  PRODUCT.md
  DEPLOYMENT.md
tests/
  core.test.mjs
  e2e/virtual-indore.spec.ts
playwright.config.ts
```

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The API and realtime server run on port `3001`, and Vite proxies `/api` and `/socket.io` during development.

## Production build

```bash
npm run build
npm start
```

The production server listens on `PORT` and `HOST`. Persistent SQLite data is stored under `DATA_DIR` when provided, otherwise `./data`.

## Verification

```bash
npm run typecheck
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Playwright covers guest entry, camera-relative W movement and stopping, two browsers seeing each other, connect/message/block, 2D list mode, Referral Hour, Rajwada screenshots and renderer draw-call stats.

## Deployment

The deployment target is Embarko's free tier with GitHub as the source repository. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the exact constraints, environment variables, package-size checks, and post-deploy smoke tests.

## Product and architecture notes

- [Product brief](docs/PRODUCT.md)
- [System architecture](docs/ARCHITECTURE.md)
- [Deployment guide](docs/DEPLOYMENT.md)

## Roadmap

1. Google sign-in
2. Company pages and richer verified-employee trust signals
3. Voice conversations in professional lounges
4. Building interiors for company and café spaces
5. Recommendation and matching improvements
6. PostgreSQL and Redis migration when traffic justifies paid infrastructure
7. Additional Indian cities after Indore proves the networking loop


## Data and asset licences

- Map layout reference data: © OpenStreetMap contributors, available under the Open Database License (ODbL). Attribution is shown in the product footer/docs; derivative layout data must remain available under ODbL where required.
- City geometry, signs and textures in this repository are procedural/project-generated unless a file states otherwise.
- Avatar models with embedded idle/walk/run animations in `public/models/` are from Kayque Rotondo's Low Poly Characters pack, dedicated to the public domain under CC0 1.0; see `public/models/LICENSE-kayquer.txt`. No credit is legally required, but it is given here.
- No paid map tiles, photogrammetry tiles, avatar service or asset pack is required for the current build.
