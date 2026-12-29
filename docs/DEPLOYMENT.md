# Virtual Indore — Free Deployment Guide

## Target

- Source: GitHub repository
- Host: Embarko free plan
- Runtime: one Node.js dynamic app
- Database: SQLite under `DATA_DIR`
- Paid services required: none

## Why the project is shaped this way

Embarko's free plan is suitable for a small number of dynamic apps, but memory and package size are constrained. Virtual Indore therefore uses:

- One root `package.json`
- One Node.js process
- Fastify serving the API, Socket.IO, and built React frontend
- SQLite instead of paid PostgreSQL
- In-memory presence instead of Redis
- Procedural 3D geometry instead of large model downloads
- No paid auth, storage, email, analytics, or realtime provider

## Build and start commands

```bash
npm install
npm run build
npm start
```

The server reads:

| Variable | Required | Purpose |
|---|---:|---|
| `PORT` | Provided by host | HTTP and WebSocket port |
| `HOST` | No | Defaults to `0.0.0.0` |
| `NODE_ENV` | Recommended | Set to `production` |
| `DATA_DIR` | Recommended | Persistent folder for `virtual-indore.db` |
| `SESSION_COOKIE_NAME` | No | Overrides the session cookie name |
| `ADMIN_EMAILS` | No | Comma-separated admin emails for report/job moderation |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | For email flows | Your own SMTP server for verification, reset and company OTP |
| `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | For email flows | SMTP credentials and sender identity |
| `TRUSTED_PROXY_IPS` or `TRUST_PROXY_HOPS` | Embarko = 1 hop (production default); set explicitly elsewhere | Prevents arbitrary `X-Forwarded-For` rate-limit bypass |
| `EXPOSE_DEV_CODES` | Never in production | Local/test-only auth-code exposure |

Do not commit `.env` files, database files, `node_modules`, or `dist`.

## Pre-deploy checks

```bash
npm run typecheck
npm run build
npm test
npm run test:e2e
du -sh . --exclude=node_modules --exclude=dist
```

Confirm that the deployable source package remains comfortably below the host's upload limit. The 3D city is procedural, so the repository should stay small.

## GitHub flow

1. Create a public repository named `virtual-indore`.
2. Push the project source and `package-lock.json`.
3. Confirm the README renders correctly.
4. Confirm no secrets or database files are present in Git history.
5. Deploy the repository contents to Embarko as one dynamic Node.js app.
6. Keep the Embarko app in the signed-in workspace so the live link is retained.

GitHub is the source of truth even if Embarko deployment is performed by uploading the project folder.

## Post-deploy smoke test

After deployment, verify in an incognito window:

1. Landing page loads over HTTPS.
2. `GET /api/health` returns `ok: true`.
3. Guest demo creates a session.
4. The 3D city loads and the avatar can move.
5. Demo professionals are visible and moving.
6. People, Jobs, Messages, Referrals, and Alerts panels open.
7. A connection request can be sent.
8. A demo professional can be messaged.
9. A referral request can be submitted.
10. Refreshing the page keeps the session.
11. Redeploying keeps registered users and messages because SQLite is under `DATA_DIR`.
12. A second browser can join and see the first user's avatar move.

## Operational notes

- Free hosting may sleep after inactivity; the first visit can be slower.
- Socket.IO clients reconnect automatically after sleep or redeploy.
- Presence is intentionally ephemeral and is rebuilt after restart.
- Back up the SQLite database before major schema changes.
- If traffic grows, migrate to PostgreSQL and Redis rather than adding more free services with incompatible limits.
