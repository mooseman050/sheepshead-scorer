# Firebase setup (the shared database)

The app keeps every game in one shared online database, **Firebase Firestore**,
so all phones in the group see the same games (SPEC 5.13). This page covers the
one-time setup in the Firebase console, and what the security rules do.

## Already done

- A Firebase project called `sheepshead-scorer`, with **Firestore** (production mode)
  and **Anonymous** sign-in turned on, and the GitHub Pages address
  (`mooseman050.github.io`) added as an authorized domain.
- The app's web settings are in `src/group/firebaseBackend.ts`. They aren't secret:
  every Firebase web app ships them to every visitor. The **security rules**
  are what protect the data.

## Publish the security rules (do this once, and again whenever `firestore.rules` changes)

> **Changed in Phase 6b-2 (scorer role).** Publish the new rules, or no phone will be able
> to save the game (the old rules refuse the new "who's scoring" details).

Until you do this, the database refuses everything ("production mode"), and the
app shows: *"The group database refused this phone…"*.

1. On a computer, open <https://console.firebase.google.com> and click the **sheepshead-scorer** project.
2. In the left menu: **Build → Firestore Database**.
3. Click the **Rules** tab at the top.
4. Delete everything in the editor.
5. Open [`firestore.rules`](firestore.rules) in this repository on GitHub, click the
   **Copy raw file** button (two overlapping squares), and paste it into the editor.
6. Click **Publish**. It takes effect within about a minute.

## What the rules say, in plain English

- **You must be signed in.** Every phone signs itself in automatically and
  anonymously (no account, no password). Anything not signed in gets nothing.
- **A group's code is its key.** To open a group, a phone has to ask for it by its exact
  12-character code (like `K7QM-3XWP-9TRB`). There are about 787 quadrillion possible
  codes, so guessing one is hopeless.
- **Nobody can list or search groups.** There's no way to ask "which groups exist?".
  A phone only ever sees the groups whose codes it was given.
- **New groups must use a proper random code**, and only contain a name (1–40
  characters) and a yes/no Practice flag.
- **Groups can't be deleted**, and a group can't be switched between Practice and
  real. Only its **name** can change.
- **Inside a group you know the code of**, you can read the game in progress and the
  past games, and add past games. (Anyone with the link is trusted: only text it to the group.)
- **Only the scorer's phone can change the game in progress** (hands, payments,
  players, doublers, multiplier, dealer, Discard). The game records which phone is
  scoring by that phone's sign-in ID, and the database checks it on every change.
  Changes from any other phone are refused.
- **Any phone in the group can take over scoring.** That change is only allowed to
  touch the "who's scoring" details, and only to make *that* phone the scorer, with a
  name of 1–24 characters. Nobody can make a different phone the scorer.
- **With no game in progress**, any phone can start one, and it becomes the scorer.
- A game from before the scorer role (no scorer recorded) can't be changed until
  someone taps **Take over scoring**.
- **Everything else in the database is closed.**

If the invite link ever reaches the wrong person, make a new group, text the new
link, and copy your games over with Export backup / Import backup.

## Costs

The free plan ("Spark") allows 50,000 reads and 20,000 writes a day, far more than a
card night uses (each scored hand is one write, plus one read per phone watching).
