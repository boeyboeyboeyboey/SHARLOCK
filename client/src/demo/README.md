# Static demo build

`pnpm build:demo` builds the client for GitHub Pages at `/SHARLOCK/`. The build has no server. A visitor lands in the wharf as a guest student in a demo class, and the games and the news run in the browser.

The normal `pnpm dev` and `pnpm build` do not include any of this code. The demo modules are loaded only when `import.meta.env.MODE === 'demo'`.

## What the build changes

- `client/vite.config.js` sets `base: '/SHARLOCK/'`, aliases `node:crypto`, `crypto` and `mongoose` to the shims in `shims/`, rewrites absolute `/audio`, `/images`, `/hub` and `/interiors` paths in client and server source to the base, and writes `404.html` and `.nojekyll` into `dist`.
- `client/src/main.js` installs the demo adapter before the app mounts.
- `client/src/router/index.js` passes `import.meta.env.BASE_URL` to the router history.

## How requests are answered

- `install.js` points the shared axios instance at `adapter.js`, and wraps `WebSocket` so the botnet tag and presence sockets go to fakes.
- `adapter.js` merges the `routes` arrays from `routes/*.js`. A route handler returns `{ status, data }` or throws `demoError(status, code, message)`. A path with no route answers 503 `DEMO_UNAVAILABLE`, which is the intended behaviour for profile, leaderboard, classes and admin.
- `routes/session.js` answers the session, CSRF, memberships and enrollment endpoints for one guest.
- `routes/news.js` runs the real news service with no store and no news connection, so it returns the labelled sample edition.
- `routes/attempts.js` and `attempts/service.js` keep attempts in memory and run the server rulesets for Clearance Tower, SQL Injection Arcade and Phishing Post-Mortem.
- `routes/cli.js` runs the server's CLI Cyber Defender service with a stub attempts object.
- `routes/social.js` runs the server's shift service with no LLM configured, so every shift is scripted.
- `sockets/botnetTag.js` runs the server's Botnet Tag round code in the browser: the guest plus bots. `sockets/presence.js` reports the guest alone.
- Nothing is saved. Results show as not saved, and a reload forgets runs in progress.
- `notice.js` shows a one-time note about what is switched off. `townMode.js` opens phones in the 3D wharf unless a 2D or 3D choice is already saved.
- `shims/` holds a pure-JS SHA-256 and random helpers in place of `node:crypto`, a `Buffer` subset in `globals.js`, and schema-only `mongoose` stand-ins. Attempt state and rulesets read these at import time.

## Running it locally

Run `pnpm build:demo`, then `pnpm exec vite preview --mode demo` from the `client` folder and open `/SHARLOCK/`.

## Publishing

`.github/workflows/pages.yml` builds the demo and deploys `client/dist` to GitHub Pages. It runs only when started by hand from the Actions tab (Run workflow).
