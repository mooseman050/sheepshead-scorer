# sheepshead-scorer

Scoring app for our Sheepshead card nights.

It's a web app built with [React](https://react.dev), [TypeScript](https://www.typescriptlang.org)
and [Vite](https://vite.dev), tested with [Vitest](https://vitest.dev), and published to
GitHub Pages at <https://mooseman050.github.io/sheepshead-scorer/>.

**Status:** Phase 3 – scoring hands (roles, result, bump, multiplier, live preview), on top of
the start screen, new game setup and Players screen. The game is saved on the phone
automatically. The full score grid comes in Phase 4.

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

## Deploying

Every push to `main` runs the tests, builds the app and publishes it to GitHub Pages
(see `.github/workflows/deploy.yml`). One-time setup in the GitHub repo:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.
