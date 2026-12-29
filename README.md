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
- Searchable professional directory with intent and district filters
- Connection requests
- One-to-one professional messaging
- Job board and job posting
- Structured referral requests with status tracking
- In-app notifications
- Block and report controls
- Golden-hour sky, bloom/vignette/SMAA post-processing, animated clouds and fountain
- Detailed Rajwada and Apollo Tower landmarks, café street, corporate landscaping, vehicles, auto-rickshaws, traffic lights, benches, planters and string lights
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
```

## Deployment

The deployment target is Embarko's free tier with GitHub as the source repository. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the exact constraints, environment variables, package-size checks, and post-deploy smoke tests.

## Product and architecture notes

- [Product brief](docs/PRODUCT.md)
- [System architecture](docs/ARCHITECTURE.md)
- [Deployment guide](docs/DEPLOYMENT.md)

## Roadmap

1. Google sign-in and email verification
2. Company pages and verified employee badges
3. Scheduled referral hours and networking events
4. Voice conversations in professional lounges
5. Building interiors for company and café spaces
6. Recommendation and matching improvements
7. PostgreSQL and Redis migration when traffic justifies paid infrastructure
8. Additional Indian cities after Indore proves the networking loop
