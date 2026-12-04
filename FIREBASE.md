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

> **Changed again in Phase 6d-2 (part 1).** Publish the new rules right after the update
> is live. Until you do, the old rules refuse two new things: the **Bump celebration
> on/off switch** in Group settings (it flips back), and **guests** (adding a new player
> as "Guest (this game only)" fails with "The group database refused…").
>
> (Phase 6d-1 changed them for the bump celebration list, and Phase 6c for the roster
> and ending games.)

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
  real. Only its **name** and its **Bump celebration on/off switch** can change.
- **Inside a group you know the code of**, you can read the game in progress and the
  past games, and add, update (to link old games to player profiles) and delete past games.
  (Anyone with the link is trusted: only text it to the group.)
- **The roster** (player profiles): any phone in the group can add, edit and delete
  profiles. Each one may only hold a name (1–24 characters), a nickname (1–4), a Venmo
  username (up to 30), archived yes/no, guest yes/no, and the time it was saved, which
  must be the database's own clock. (The app only offers Delete for someone who never played.)
- **The bump celebration list** (SPEC 5.8): any phone in the group can add, edit and
  delete phrases and clips. A phrase may only hold its text (1–200 characters); a clip
  only a name (1–40 characters), its sound stored as text (at most 160,000 characters,
  about 10 seconds) and its length (at most 10.5 seconds). Both also keep when they were
  added and when they were saved (the database's own clock).
- **Nothing can be overwritten.** The game in progress has a **version number**.
  Every change must say "I'm the next version" (one more than what the database has
  *right now*). If anything changed in between, the change is refused. So a phone
  that was offline can't send in an old copy of the game and replace newer hands.
- **Only the scorer's phone can change the game in progress** (hands, payments,
  players, doublers, multiplier, dealer, Discard, New Game). The database checks the
  scorer **it has stored**, not what the incoming change claims. So once someone has
  taken over, changes from the old scorer's phone are refused, even ones that were
  waiting to be sent while it was offline.
- **Any phone in the group can take over scoring.** That change may only touch the
  "who's scoring" details (and the version number), only to make *that* phone the
  scorer, with a name of 1–24 characters. Nobody can make a different phone the scorer.
  Because it must also be the next version, a take-over that was made on an old copy
  is refused. The app does it as a **transaction**: it always goes straight to the
  database and never waits on the phone to be sent later.
- **"Last seen":** only the phone that is the scorer can write the "last seen" record,
  and the time in it must be the database's own clock (no faking it).
- **With no game in progress**, any phone can start one, and it becomes the scorer.
- **Ending a game:** the scorer's phone can end it any time (End game). **Any** phone
  in the group may end it only if it hasn't changed for **24 hours by the database's own
  clock** (auto-end, e.g. the scorer's phone died). That change may only clear the game
  and bump the version number: it can't change the scorer or the last players. A phone
  with a wrong clock can't end a game early, because the database uses its own time.
- A game from before the scorer role (no scorer recorded) can't be changed until
  someone taps **Take over scoring**.
- **Everything else in the database is closed.**

If the invite link ever reaches the wrong person, make a new group, text the new
link, and copy your games over with Export backup / Import backup.

## Costs

The free plan ("Spark") allows 50,000 reads and 20,000 writes a day, far more than a
card night uses (each scored hand is one write, plus one read per phone watching).
The scorer's "last seen" check-in adds about 2 writes a minute, plus a read per
watching phone: a 5-hour night with 6 phones is roughly 600 writes and 3,600 reads.
