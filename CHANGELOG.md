# Changelog

## 1.2.1 · 16 December 2026

- Remind players who use Apple private relay to verify a backup email without blocking lessons.
- Explain leaderboard visibility and link to the public privacy policy before and after sign-in.

## 1.2.0 · 16 December 2026

- Simplify sign-in, onboarding, lesson navigation, table setup and hand reviews.
- Recover saved placement tests after a lost response. Include cards and context in saved answers.
- Keep practice and game shortcuts inside their active screens. Support arrow keys and pinned hands on the range chart.
- Restore retries, two-way history navigation and shared ranks for tied players.
- Correct table turns, minimum raises, pot payouts, tournament endings and replay cards.

## 1.1.2 · 16 December 2026

- Keep saved progress and local drills under the original player ID across the Clerk migration.
- Check the production session issuer and site before looking up a player.

## 1.1.1 · 15 December 2026

- Upgrade Vite and its React plugin to remove the remaining development dependency advisories.
- Preserve vendor bundles and load the demo's JSX runtime from the frontend package.

## 1.1.0 · 15 December 2026

- Add a disposable local demo with a synthetic player and free coaching.
- Upgrade React Router to v7 and test deep links, browser history and fallback navigation.
- Fix placement, hand comparisons, straight flush scoring, XP and progress display.
- Require 10 answers at 70% for completion and 20 at 80% for mastery. Keep earned milestones on retakes.
- Restore saved drills for 24 hours. Protect answer and hand retries from duplicate rewards.
- Improve narrow-screen tables, controls, hand history and replay.
- Preserve existing question IDs when seeding. Correct legacy Hand Rankings question 23 on read.
- Report the package version in page metadata and API health. No new database migration is required.
