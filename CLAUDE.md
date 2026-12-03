# CLAUDE.md — instructions for Claude Code

## The project
Sheepshead Scorer: a **scoring-only** phone web app (PWA) for one group of friends who play Sheepshead with real cards. One scorekeeper enters each hand; the app keeps the running score.

**`SPEC.md` is the source of truth.** Read it before starting any task. If a request conflicts with the spec or the spec is unclear, ask before building. If we change a rule or feature, update `SPEC.md` in the same pull request.

## About me
I'm a beginner and not a programmer. Please:
- Explain what you did in short, plain English. Define any technical word you have to use.
- Tell me exactly how to check your work on my phone.
- If something needs a decision from me, ask a clear question with your recommendation.

## Tech
- React + TypeScript, built with Vite. Tests with Vitest.
- Deployed to GitHub Pages by GitHub Actions on every merge to `main`. Vite base path: `/sheepshead-scorer/`.
- Don't add new libraries without saying what they're for and why.

## How the code is organized
- **All scoring and game rules live in `src/engine/`** as plain TypeScript functions with no React. Screens never do scoring math themselves; they call the engine.
- **Scores are never stored.** A game is a list of entries (hands, payments, leave/rejoin markers); totals are always calculated from that list (SPEC section 4).
- Mobile-first, portrait, large tap targets, readable in a dim room.

## Before you finish any task
1. Every rule or calculation you add or change has tests. Use the worked examples in SPEC section 6.
2. Run `npm test` and `npm run build`. Both must pass.
3. Keep each pull request to one phase or one feature.
4. In the pull request description, write: what changed (plain English), and how to test it on a phone.
