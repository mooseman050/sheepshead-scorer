# sheepshead-scorer

Scoring app for our Sheepshead card nights.

It's a web app built with [React](https://react.dev), [TypeScript](https://www.typescriptlang.org)
and [Vite](https://vite.dev), tested with [Vitest](https://vitest.dev), and published to
GitHub Pages at <https://mooseman050.github.io/sheepshead-scorer/>.

**Status:** Phase 5 done – money (Points / $ toggle), payments, a tappable multiplier for
"nobody picked", scheduled doublers, and leaving/rejoining, on top of the score grid, hand scoring, setup and Players
screens. It installs to the home screen, works offline, and has backup export/import (Phase 6a).
Since Phase 6b-1 the games live in a shared online database (Firebase Firestore), so every phone in
the group sees the same game live; phones join with an invite link or code. See
[FIREBASE.md](FIREBASE.md) for the database setup and security rules. Since then: the scorer role,
player profiles, past games (with payments after the game, a Trash and "Who owes what"), the
bump celebration, invite links with a member list (Phase 6d-2), Venmo payouts with a QR code (Phase 7a)
and lifetime stats (Phase 6e).

## Making your own copy (forks)

This repository is public, but the database it talks to is ours: the security rules only let in
phones that joined one of our groups, and creating new groups is turned off. If you copy (fork)
this app, **set up your own Firebase project**: follow [FIREBASE.md](FIREBASE.md), put your
project's web settings in `src/group/firebaseBackend.ts`, publish `firestore.rules` there, and
turn group creation on long enough to make your group. Please don't point your copy at ours.

## Running it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install        # download the libraries (first time only)
npm run dev        # start the app; open the address it prints
```

Other commands:

| Command              | What it does                                         |
| -------------------- | ---------------------------------------------------- |
| `npm test`           | Run the tests once                                   |
| `npm run test:watch` | Re-run the tests every time you save a file          |
| `npm run build`      | Make the finished site in the `dist` folder          |
| `npm run preview`    | Serve the built `dist` folder to check it locally    |

While developing, add `?fake` to the address (e.g. `http://localhost:5173/sheepshead-scorer/?fake`)
to use a pretend database that lives in memory, or `?emulator` to use
Firebase's local test database (`npx firebase emulators:start --only firestore,auth`,
Firestore on port 8085). Neither works in the published app.

## Deploying

Every push to `main` runs the tests, builds the app and publishes it to GitHub Pages
(see `.github/workflows/deploy.yml`). One-time setup in the GitHub repo:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.
