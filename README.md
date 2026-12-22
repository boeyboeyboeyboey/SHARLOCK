# Sharlock Hub 

Demo Site here: https://boeyboeyboeyboey.github.io/SHARLOCK/

A gamified cybersecurity learning site. You play Sharlock, a capybara detective in 1880s London, walking a 3D harbour town and entering buildings that each hold a short game about one security topic. Instructors run classes and see their students' results; administrators set up schools, classes and staff.

Built in seven weeks (September to November 2026) by a team of six for IS216 Web Application Development 2.

[![Presentation video](https://img.youtube.com/vi/G7RfdOOov54/maxresdefault.jpg)](https://youtu.be/G7RfdOOov54)

[Watch the presentation and demo](https://youtu.be/G7RfdOOov54)

## Stack

| Layer         | Tools                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| Client        | Vue 3 (`<script setup>`), Vite, Pinia, Vue Router, Axios, Bootstrap 5.3     |
| 3D            | Babylon.js 9 with Havok physics; `@panzoom/panzoom` for the 2D fallback map |
| Server        | Node 24, Express 5, Mongoose 9, MongoDB                                     |
| Real-time     | `ws` WebSockets for live classmates on the map and the multiplayer game     |
| External APIs | Guardian Open Platform (news), Google Gemini (AI caller in one game)        |
| Testing       | Vitest, Vue Test Utils, Supertest, Playwright, throwaway MongoDB per run    |
| Repo          | pnpm workspace (`client`, `server`) with one lockfile                       |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    Vue[Vue 3 SPA] --> Hub[Babylon.js 3D wharf]
    Vue --> Town[2D Panzoom town]
    Vue --> Games[Game UIs]
  end
  Vue -- "REST /api (cookie + CSRF header)" --> API[Express 5]
  Vue -- WebSocket --> WS[Presence + Botnet Tag]
  API --> Attempts[Attempts contract]
  Attempts --> Rules[Per-game rules and scoring]
  API --> Mongo[(MongoDB)]
  WS --> Mongo
  API --> Guardian[Guardian API]
  API --> Gemini[Gemini]
```

Each feature owns a folder on both sides: `client/src/features/<id>/` or `client/src/games/<id>/` for the UI, and `server/src/modules/<id>/` or `server/src/modules/games/<id>/` for routes, services and rules. Most modules have a README explaining their design and security choices. [docs/CODEBASE-GUIDE.md](docs/CODEBASE-GUIDE.md) maps the whole codebase.

## Engineering notes

### The server decides every score

All five scored games save through one shared [attempts module](server/src/modules/attempts/README.md). The server creates the attempt, picks the player, class and ruleset, checks each action against private game state and calculates the score. The browser never sends totals, and answers never reach the client bundle. Each game registers its rules with the module, so a new game adds rules without writing its own saving code. A cybersecurity app that trusted browser scores would teach the wrong lesson.

### Accounts and sessions

- Passwords are hashed with Argon2id.
- Sessions live in MongoDB behind an HttpOnly, SameSite cookie, with idle and absolute timeouts. The course exercises stored a Bearer token in localStorage; we chose the cookie to keep tokens out of reach of XSS.
- Every state-changing request, login and logout included, needs a CSRF token and an expected origin.
- One account holds one session. A new login ends the old one, and the signed-out tab says why. The newest login wins, so a stolen session can't lock the owner out.
- Login, recovery and class-join endpoints are rate-limited. Failures are generic, so they can't be used to find out which accounts exist.

### Permissions by class

Schools contain classes, and students join a class with an invitation code that an instructor approves. Every query is scoped to the signed-in user: instructors see only their assigned classes, and leaderboards show only usernames, avatars and scores for the viewer's own class. Integration tests ask for other classes', students' and attempts' IDs directly to check they are refused.

### Password recovery without email

The app sends no email, so staff confirm a student's identity through school channels and issue a recovery link. The link is random, expires, works once and is stored only as a hash. Using it revokes every session. New administrators get an audited one-time activation link; existing accounts are never promoted.

### 3D in a Vue app

The home page is a Babylon.js scene with a follow camera, physics, NPC dialogue, a voiced intro and ambient sound. Phones, browsers without WebGL2 and slower laptops get the 2D pixel map instead, with a notice and a **Try 3D anyway** button. Only one is mounted at a time, and the scene is fully disposed when you leave the page. Every 3D destination has a matching DOM button for keyboard users, screen readers and tests. Reduced-motion settings are respected.

Game rooms started as live 3D scenes and were replaced with still images: load time on student laptops mattered more than a second 3D scene per game.

### Multiplayer

Classmates see each other walking around the map over one WebSocket per tab. The server places each student in their own class and sends only username, avatar, outfit and position under a per-connection ID, never emails or user IDs. It rechecks the session and class membership while connected and disconnects on sign-out or removal.

Botnet Tag is a live tag game for 3 to 8 players (bots fill empty slots). Positions, tags and the patch-station puzzles are all decided on the server, and each player's snapshot carries only their own puzzle.

### An LLM in a security game

In the Social Engineering Simulator, Gemini plays a caller trying to talk you out of a training code. The prompts stay on the server, transcripts are length-limited, and the model has no tools or account access. The server decides whether you leaked the code; the model's reply is never trusted for the outcome. If Gemini fails or is unavailable, human-written scripted lines take over.

### Testing

| Suite                   | Covers                                                                | Last run (5 November 2026) |
| ----------------------- | --------------------------------------------------------------------- | -------------------------- |
| `pnpm test:unit`        | Vue components, game rules, server logic                              | 2,802 passed               |
| `pnpm test:integration` | API routes, permissions, saving                                       | 400 passed                 |
| `pnpm test:e2e`         | 35 Playwright specs covering user journeys at phone and desktop sizes | 448 passed, 48 skipped     |

Integration and E2E runs start their own MongoDB with a `_test` name and refuse to clean any other database. E2E runs its own copy of the app on ports 3001 and 5174. The skipped tests apply to only one screen size.

## The games

| Game                             | What it teaches                                                                                       | Built by |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| CLI Cyber Defender               | Incident triage in a fictional terminal: logs, firewall blocks, isolating hosts                       | Xin Lei  |
| The Phishing Post-Mortem         | Lookalike domains, spoofed senders, link mismatch; rounds generated on the server from a private seed | Athithya |
| SQL Injection Arcade             | SQL injection and bound parameters, using a teaching parser that never runs a real query              | Keane    |
| LLM Social Engineering Simulator | Impersonation under pressure and verifying requests                                                   | Eric     |
| Clearance Tower                  | Access control models: DAC, Bell-LaPadula, RBAC                                                       | Russell  |
| Botnet Tag                       | How worms spread and why patching stops them (multiplayer)                                            | Boey     |
| The Sharlock Times               | Current threat news from the Guardian, plus the OWASP Top 10                                          | Boey     |

## Team

- Boey: platform (accounts, sessions, classes, recovery, admin, audit log, attempts contract, leaderboards, progress), the 3D wharf and 2D town, live presence, The Sharlock Times, Botnet Tag, and integrating every game into the shared contracts. 406 of the 524 commits.
- Keane, Xin Lei, Athithya, Eric and Russell: one game each, as listed above.

### How we used AI

We used Codex and Claude Code mainly as planners and tutors. The team brought the ideas and concept art, argued the technical plans through with the AI, wrote the first versions by hand and turned to AI for debugging when stuck. AI wrote most of the tests, the 3D models (from our Photoshop references), the NPC dialogue and lore script, and the final security and code reviews. Six people with AI agents in one repo risked agents overwriting each other's work, so [agents.md](agents.md) sets the rules every agent followed: read the project context first, plan before coding, edit only agreed files, never touch another contributor's module.

The process records are kept in [docs/process/](docs/process/): the task board with every approval and verification result ([TASKS.md](docs/process/TASKS.md)), plus design specs, implementation plans and bug logs. [DESIGN.md](DESIGN.md) and [CODE_STYLE.md](CODE_STYLE.md) hold the shared design and readability rules.

## Run it locally

The app runs on localhost only. A hosted copy would share one free-tier Gemini key among every visitor, and the WebSocket server needs a long-running process that free serverless hosting doesn't provide.

Requirements: Node.js 24.12 or later 24.x, and Chrome.

```sh
npm install --global pnpm@12.3.4
pnpm install --frozen-lockfile
pnpm setup:env      # creates .env files from the templates
pnpm db:local       # in a second terminal: local MongoDB on port 27018
pnpm dev            # client on :5173, API on :3000
```

Set `MONGO_URI=mongodb://127.0.0.1:27018/sharlock_dev` in the root `.env`, then open http://localhost:5173 (use `localhost`, not `127.0.0.1`). Two keys are optional:

- `GUARDIAN_API_KEY` ([free from the Guardian](https://open-platform.theguardian.com/access/)): without it, the Times shows a labelled sample edition.
- `LLM_API_KEY` (Gemini): without it, the Social Engineering caller uses scripted lines.

No email is sent: the six-digit verification code for a new account is printed in the `pnpm dev` terminal. One account holds one session, so use an incognito window to sign in as a second user.

To run the tests:

```sh
pnpm exec playwright install chromium   # once
pnpm test:unit
pnpm test:integration
pnpm test:e2e --workers=1               # about 80 minutes; heavy 3D tests can time out in parallel
```

The first test run downloads a MongoDB server (about 141 MB) into `.cache/mongodb`. If the page goes blank with `504 Outdated Optimize Dep`, stop `pnpm dev`, delete `client/node_modules/.vite` and start again.

## Credits

Libraries, fonts, images, audio and data sources, with versions and licences, are listed in [CREDITS.md](CREDITS.md). AI-generated assets: avatars and skyline (ChatGPT ImageGen), game room backgrounds (Gemini), music and some sound effects (Gemini Lyria). News articles come from the Guardian Open Platform; the OWASP Top 10:2025 reference adapts the OWASP Top 10 Team's work under CC BY 3.0.
