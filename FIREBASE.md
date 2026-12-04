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

> **Changed again in Phase 6d-2 (part 2): the member list.** Do it in this order:
>
> 1. Merge the pull request and wait for the update to be live (about 2 minutes:
>    the Actions tab on GitHub turns green).
> 2. **Open the app once on every phone in the group** (each one adds itself to the
>    group's new member list, using the old invite, in the background). A phone you
>    miss isn't stuck: it adds itself the next time it opens, as long as nobody has
>    made a new invite link yet.
> 3. **Then publish the rules** (steps below).
>
> Until you publish, the old rules refuse the new things: payments on past games,
> the Trash (Delete still hides a game but Restore and the 30-day clean-up fail) and
> "Make a new invite link". Once published, only phones on the member list can see
> the group's games, and **nobody can create a new group** (see "Making a new group" below).
>
> (Part 1 changed them for the bump celebration switch and guests; Phase 6d-1 for the
> bump celebration list; Phase 6c for the roster and ending games.)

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
- **Only phones on the group's member list get in** (since Phase 6d-2). A phone gets on
  the list by joining with a working invite code. Each phone can only add or remove
  *itself*, and can't see who else is on the list.
- **An invite code is the key.** It's 12 characters (like `K7QM-3XWP-9TRB`); there are
  about 787 quadrillion possible codes, so guessing one is hopeless. At first a group's
  invite code is its own ID (that's what the first invite links used).
- **"Make a new invite link"** (Group settings) makes a new random code. From then on the
  old link and code don't work for joining (not even the group's first one, ever again).
  Phones already on the member list stay in. Only a phone in the group can make one.
- **Nobody can list or search groups or invite codes.** A phone can only look up one
  exact code at a time (the join screen shows that group's name and Practice label).
- **Nobody can create a new group** (see "Making a new group" below).
- **Groups can't be deleted**, and a group can't be switched between Practice and
  real. Only its **name**, its **Bump celebration on/off switch**, and "a new invite link
  was made" can change.
- **Past games:** phones in the group can read them, add them, update them (to link old
  games to player profiles, and to **record payments after the game**), move them to the
  **Trash** and restore them. The database stamps the time a game went to the Trash
  with its own clock, and only lets a game be **deleted for good 30 days later**. So a
  mis-tap (or a prank) can always be undone for a month.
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

If the invite link ever reaches the wrong person: **Group settings → Make a new invite
link**, and text the new link to the group. The old link stops working for joining.
(A phone that already joined with it stays in; if that's a problem, the safest fix is
still a new group, with your games copied over by Export backup / Import backup.)

## Making a new group

Creating groups is turned off in the rules, because this app's code is public: anyone
could otherwise use your database for groups of their own. To make one (for example a
new Practice group):

1. In `firestore.rules`, find `allow create: if false;` under `match /groups/{groupId}`.
   Just above it is a commented-out block starting `//   allow create: if signedIn()`.
2. In the Firebase console's **Rules** editor (steps above), replace the line
   `allow create: if false;` with that block, without the `//` at the start of each line.
   Click **Publish**.
3. On your phone, open the app with `?create` at the end of the address:
   `https://mooseman050.github.io/sheepshead-scorer/?create`. Leave your current group
   (Group settings → Leave this group on this phone), then tap **No group yet? Create one**.
4. Put `allow create: if false;` back in the Rules editor and click **Publish** again.

## Restrict the web key to your website (recommended)

The web settings in `src/group/firebaseBackend.ts` include an "API key". It isn't a
password (every visitor's browser gets it), but you can tell Google to only accept it
from your own site, so nobody can use it from theirs:

1. Open <https://console.cloud.google.com/apis/credentials> and pick the
   **sheepshead-scorer** project at the top.
2. Under **API Keys**, click the key named **Browser key (auto created by Firebase)**.
3. Under **Application restrictions**, choose **Websites**.
4. Click **Add**, type `https://mooseman050.github.io/*`, click **Done**. (To keep using
   `npm run dev` with the real database, also add `http://localhost:5173/*`.)
5. Click **Save**. It takes up to 5 minutes. Then open the app and check it still loads
   your group's games.

## Costs

The free plan ("Spark") allows 50,000 reads and 20,000 writes a day, far more than a
card night uses (each scored hand is one write, plus one read per phone watching).
The scorer's "last seen" check-in adds about 2 writes a minute, plus a read per
watching phone: a 5-hour night with 6 phones is roughly 600 writes and 3,600 reads.
