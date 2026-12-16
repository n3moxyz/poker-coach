# Poker Coach

Learn Texas Hold’em through short drills and practice hands against computer opponents. Chips have no cash value.

## First run

Use a non-root macOS or Linux shell with Node 22.13+ and PostgreSQL tools on PATH. The verified setup used Node 26 and PostgreSQL 16. Run these commands from the repository root.

```sh
npm ci --prefix packages/backend
npm ci --prefix packages/frontend
node tests/demo.mjs
```

Open the loopback address printed by the launcher. Use **Skip (I'm a beginner)**, **Start Hand Rankings**, then **Start Practice**. Pick a hand or press its number. Press H for a hint, S to skip, and Enter after feedback. Try **Play** for a coached hand. On phones, **More** opens History, Achievements and Leaderboard.

- **Learn** opens the modules. Review your placement answers or retake the test at the bottom of the list.
- **Ranges** keeps a selected hand while you compare positions. Tap the same seat again to clear the filter. Use arrow keys or swipe across the chart.
- **Play** starts with a three-player practice setup. Select a preset or adjust the blinds before dealing. F folds, C checks or calls, and R opens sizing.
- **History** keeps saved hands. Open a row and use the arrows or slider to replay it. Use **Older** and **Newer** to browse pages.

The launcher creates a private temporary PostgreSQL cluster, runs the checked-in migrations, and seeds 395 questions. It builds both packages and serves a single synthetic player on port 5187. The demo uses a separate sign-in fixture, local fonts and rule-based coaching. It needs no account, keys, running database service or paid provider. Do not expose this single-player fixture on a network.

**Save & Exit** keeps a drill for 24 hours in this browser, per player and module. Submitted answers, placement and completed hands live in the database. Reloading an active AI hand cancels it. Stop the demo with Ctrl+C. The launcher stops and removes its temporary database. Each launch starts a new player.

## Checks

```sh
npm run build --prefix packages/backend
npm run build --prefix packages/frontend
npm run lint --prefix packages/frontend
node --import ./packages/backend/node_modules/tsx/dist/loader.mjs --test tests/*.test.ts
node tests/demo.mjs --test
```

The final check uses a fresh cluster and port 5186. Install Google Chrome first. For Playwright Chromium, install that browser through the frontend Playwright CLI and set `CHROME_CHANNEL=chromium`. The Python entry point `tests/test_app.py` runs the same journey. Tests simulate connection loss after a write and check database counts. They never require live accounts.

## Recovery

- If `initdb` or `pg_ctl` is missing, add the PostgreSQL bin directory to PATH. Run under your own user. The cluster needs local shared memory.
- If the demo port is busy, run `node tests/demo.mjs 5191`. Leave existing services alone.
- If an answer or hand fails to save, choose **Retry** or **Retry save**. The server recognizes that submission. **Start a fresh drill** discards the local draft and keeps committed XP.
- If storage is disabled, the app can save answers to the server. It cannot resume the draft after you leave.
- If the placement response disappears, the app checks for a saved result. After a reload, look under the module list before retaking.
- If the app cannot sync, restore connectivity and use **Retry**. If the normal frontend shows a setup message, use the demo or configure a development Clerk instance.
- A partial database stops the seeder. Use a new empty local database or restore a verified backup. The seed does not patch existing questions. The API corrects the legacy straight flush in Hand Rankings question 23 when it reads the question. Historical scores stay unchanged. Never reset a shared database to refresh content.

See [Clerk migration and recovery](docs/solutions/clerk-player-identity.md) before changing the sign-in instance.

## Optional development services

Use this path only for a persistent local database and a dedicated development Clerk instance. Use package-specific `.env.local` files based on each package’s `.env.example`. Keep secrets in the backend. Use the matching publishable key in the frontend. Leave `ANTHROPIC_API_KEY` empty for free local coaching. Normal sign-in uses Clerk and the standard UI loads Google Fonts.

Set `DATABASE_URL` to a new **local** PostgreSQL database. Ensure the shell has no conflicting database variables. From the backend directory, run:

```sh
node --env-file=.env.local node_modules/prisma/build/index.js migrate deploy
node --env-file=.env.local --import tsx prisma/seed.ts
npm run dev
```

Run `npm run dev --prefix packages/frontend` in a second shell from the repository root. Vite uses port 5000 and proxies `/api` to port 5001. Test a new development account, sign out, and sign back in to check persisted progress. Check a second account for isolation before any release.

## Scoring

Correct practice answers earn 10, 15 or 20 XP before streak bonuses. The first correct practice answer of the day earns 25 extra XP. Achievements pay separately. Skips do not count toward accuracy. Completion requires at least 10 answers at 70% accuracy. Mastery requires 20 at 80%. Each milestone persists. A retake replaces the placement result and preserves earned progress. Placement raises XP to the new starting minimum only if needed.
