# Sheepshead Scorer — Spec Sheet

**Version:** 0.20 · Dec 5, 2026
**Status:** Phases 0–5, 6a, 6b-1, 6b-2, 6c, 6d-1, 6d-2 (parts 1 and 2), 6e and 7a done (v0.9 and v0.10 = changes after testing Phase 5; v0.14 = a bug fix after 6b-2). This file is the source of truth for the app.

**Changes in v0.20 (Phase 6e: lifetime stats):** a **Stats** tab on Past Games (next to Games and Who owes what) and a **Stats** button on the start screen, with **All time** and **This year** (5.16). Records: the **5 biggest winning and losing single hands** (who, date, hand number, role, result, multiplier), the **5 biggest winning and losing nights**, and each player's **best and worst night**. Leaderboards: **total score**, **hands played**, **most times picked**, **partner** and **bumped** (as picker and as partner, and the total), **picking win rate**, **partner win rate**, **going alone**, and **Trickless** and **No Schneider** dealt and suffered. Every percentage shows its count, e.g. "62% (8 of 13)". Tapping a name opens that **player's own page** with all their numbers. Stats count **hands only** (payments are settling up, not playing), multiplier included; only past games not in the Trash; only roster players (guests left out). Points are shown with dollars next to them. Each game's stats summary is worked out **once on the phone** from the past games it already has and kept until that game changes, so Stats costs **no extra database reads** and the security rules don't change (decisions log).

**Changes in v0.19 (Phase 7a: Venmo payouts with a QR code):** once the payment form has the payer, the person being paid and an amount, and the person being paid has a Venmo username, it shows **Pay with Venmo**: a large **QR code** the payer scans with their own phone's camera, which opens their own Venmo ready to pay (person, amount and a note like "Sheepshead Dec 4" filled in), and **Open Venmo on this phone** for when the payer is holding the scorer's phone. The app can't know whether the Venmo payment went through, so nothing is recorded by itself: the form's button is now **Record payment** (5.6). Without a Venmo username it says "Add Nacho's Venmo username in the roster to use Venmo", and tapping that opens their profile right on the payment form. Works the same on the current game, past games and from "Who owes what" (5.7, 5.15). The roster's Venmo box shows the **@** in front (typed without it), and players without a username get a **+ Venmo** button (5.11). QR codes are drawn by the small `qrcode.react` library (section 2).

**Changes in v0.18 (Phase 6d-2 part 2: payments on past games, "Who owes what", security):** past games stay locked except for **payments**: any phone in the group can record one (**Payment** on the past game), shown as its own dated row, e.g. "BP → CO $2.00 · paid Dec 6", and tappable to change or remove; it needs a connection (5.7). The Past Games list says **Settled** or **"$12.50 still owed"** for each game (5.7). A new **"Who owes what"** tab (and start-screen button) adds up each player's unpaid balances across past games with the breakdown by game, e.g. "Big P owes $7.50 total: $5.00 from Dec 4, $2.50 from Dec 11", plus who is owed; tapping a game opens its payment form, filled in (5.15). **Delete** now moves a past game to the **Trash** for 30 days, with **Restore**; trashed games are left out of history, stats, backups and "Who owes what" (5.7). **Invites:** the group keeps a **member list**; **Make a new invite link** (with a confirmation) makes the old link and code stop working for joining; **Text me my invite link** in Group settings; a reminder to save the link the first time a phone joins (also in the home-screen app); a phone locked out by a new link is asked for it (5.13). **Security:** the database only lets in phones on the member list, refuses **new groups** (turned back on by a short rules change, FIREBASE.md), and deletes trashed games for good only after 30 days; README tells people who copy the app to set up their own Firebase project (5.13).

**Changes in v0.17 (Phase 6d-2 part 1: celebration changes, small fixes, guests):** the bump celebration now plays only **after a bumped hand is saved with Score** (not when the Bump box is tapped, and never when an old hand is edited to bumped), on **every phone in the group that has the game open**, scorer and viewers alike, each picking its own random phrase or clip and using its own volume, boost and mute; only for a newly scored hand arriving live, never when opening a game or scrolling history (5.8). Viewers' phones show a **"Tap to turn on sounds 🔊"** banner until the page is tapped, because phones block sound until then. A group-wide **Bump celebration on/off** switch in Group settings (any phone; separate from each phone's mute) (5.13). The 5-second "not again" rule is gone (no longer needed). Small fixes: the dealer's cell has a **small gold triangle** in its bottom-right corner instead of a superscript `d` (5.3); payment form player buttons show **name and score in dollars**, with players ahead grayed in "Who pays?" and players behind grayed in "Who gets paid?" (still tappable) (5.6); "Who's scoring on this phone?" lists the **current game's players first**, with **Other players…** for the rest (5.14); a group with no games shows **No games yet** after a moment instead of "Loading…" (5.1, 5.7); the join box types **capitals and dashes by itself** (5.13). **Guests:** every brand-new player gets the **full profile form** (name, nickname, optional Venmo) with **Save to roster** (default) or **Guest (this game only)**; guests play and score normally but aren't offered for future games and are left out of lifetime stats; a guest can be **added to the roster** later from the Roster screen or from the past game, keeping their history (5.2, 5.5, 5.11). Security rules allow the switch and the guest mark (5.13).

**Changes in v0.16 (Phase 6d-1, bump celebration; moved ahead of lifetime stats):** checking Bump on the scorer's phone shows a full-screen red-and-gold **flash with a shaking "BUMPED!"** and plays a **random item from the group's celebration list** (5.8). The list is **shared by the group** (in the database) and mixes **spoken phrases** (the phone's voice; `{picker}` and `{partner}` become that hand's names) and **recorded clips** (recorded in the app, up to 10 seconds, squeezed small enough to keep right in the database, no Cloud Storage). It starts with four phrases, including "Damn {picker}! You suck at this game!". New **Settings** screen from the start screen (5.12): add, edit, delete and test-play phrases; record, name, test-play and delete clips (any phone in the group); a **volume slider**, an **Obnoxious boost** switch for clips and a **mute** switch, remembered on each phone, with a note that the app can't go louder than the phone's own volume and tips for iPhone and Android. Only the scorer's phone plays it; checking Bump again within **5 seconds** doesn't replay it. The microphone is only asked for when someone taps Record, after a plain-English explanation. Backups include the list (backup version 3, 5.9). The security rules allow the list (5.13). The mute switch and phrase list planned for "Settings (Phase 6e)" are now done here; the mute switch is per phone, not in backups.

**Changes in v0.15 (Phase 6c, profiles and ending games):** a shared **roster** of player profiles (name, nickname unique in the roster, optional Venmo username) with a Roster screen to add, edit and archive (5.11); games are started by **picking from the roster** with **Same as last game** and **+ New player**, and players added mid-game come from the roster too (5.2, 5.5); games refer to profiles, so renaming someone renames them everywhere, past games included; **"Who's scoring on this phone?"** is a pick from the roster (5.14); each group's existing games are **converted** to profiles, matched by name, with a note saying what was converted (5.11). **End game** with final totals in points and dollars (5.1). **Auto-end** after 24 hours with no activity, on the scorer's phone even offline, and by **any** phone in the group when the game has gone stale (e.g. the scorer's phone died) (5.1). A game **started with no connection** stays on that phone until it's back online, never replaces another phone's game, and is labeled **Started offline** (5.7). **Past Games** screen: list newest first with the biggest winner and loser, read-only score grid with Points/$, delete with confirmation (5.7). New app **icon**: a fluffy white sheep with a tilted gold crown (5.10); the manifest and iPhone icon are now linked from the page (they weren't, so installed apps had no proper icon). Backups include the roster (backup version 2, 5.9).

**Changes in v0.14 (bug fix: no overwrites):** a phone that was offline could keep scoring (or take over) while another phone took over online, and when it reconnected its changes **overwrote** the other phone's scores. Fixed (5.14): every change to the game in progress carries a **version number** and is refused unless it's exactly the next version of what the database has, so an out-of-date copy can never replace newer data; the security rules check the scorer **stored in the database**; **taking over needs a live connection** and is confirmed by the database (a transaction) before this phone becomes the scorer, otherwise the button is disabled with "You need a connection to take over scoring."; the scorer's phone checks in ("last seen") about every 30 seconds while online, and a scorer not seen for over a minute counts as **offline**, so taking over from them first shows a warning and asks a second time. The scorer can still score offline when nobody takes over.

**Changes in v0.13 (Phase 6b-2, one scorer at a time):** the game in progress records who is scoring it (that phone's ID, a name, when they became scorer and when they were last active). Only that phone can change the game; every other phone is **view-only** with a "Viewing · Mike is scoring" banner, and tapping a hand shows its details. **Take over scoring** (with a confirmation) makes another phone the scorer; the old scorer's phone switches to view-only at once and says so. Changes an offline scorer made after someone took over are listed so they can be re-entered, never lost silently. "Who's scoring on this phone?" is asked once and can be changed in Group settings. The security rules enforce all of this (5.14). Settled: view-only phones can't record payments; only the scorer can start a new game or discard while one is in progress.

**Changes in v0.12 (Phase 6b-1, shared group):** all game data moves from the phone to one shared online database (Firebase Firestore) for our group: every phone in the group can view and score, and history and stats are shared (1, 2, 4). Phones join with a private invite link or code, with no accounts or passwords (5.13). One game in progress at a time for the group. A separate **Practice** group for testing. **Discard game** (5.1). **Group settings** screen (5.13). Import now adds a backup's games to the group instead of replacing everything, and never adds a game twice (5.9). One scorer at a time with "Take over scoring" planned for 6b-2. New build plan (7): 6b-1 … 6e, then 7.

**Changes in v0.11 (planning Phase 6):** Phase 6 is split into 6a–6d (section 7); install to home screen, offline and update message (5.10); backup and restore from the start screen with a versioned file (5.9); new decisions for later phases: auto-end after 24 hours of no activity (5.1, 5.7), bump phrases spoken by the phone's voice with an editable list in Settings (5.8, 5.12), a saved player roster that new games pick from (5.11); Venmo payouts with a QR code added to ideas for later (8).

**Changes in v0.10 (more changes after testing):** tap "Dealer: …" in the command box to choose who deals the next hand (default sitters and the rotation follow from that dealer); a third role button, 🪑 Sitting, next to P and ★ on the hand scoring screen; the score view always opens with the last row fully visible, its bottom edge right at the top of the command box (also after editing an older hand); full player names in the command box and in the left/rejoined rows; left/rejoined rows are thin (about half a hand row).

**Changes in v0.9 (after testing Phase 5):** "Make dealer" only moves the dealer marker and no longer recalculates who sits; the score view scrolls so the last scored row sits just above the command box; the "Nobody picked" and "Undo pass" buttons are gone: the multiplier in the command box is tapped (+1) or pressed and held (type any number); "Doublers" is renamed "Add doublers" and doublers still to come show as blank x2 rows; the leave message skips the settling-up note when the score is 0; the payment amount starts at what the payer owes, with +$1, +$0.25, Full balance and Clear (the $1/$2/$5 buttons are gone); the phone's forward swipe no longer reopens the payment form.

**Changes in v0.8:** a slim row in the grid notes when someone leaves or rejoins (e.g. `Steph left`), changed from no row; the multiplier badge names (x2 DOUBLER, x3 TRIPLER, x4 QUADRUPLER, then x5, x6 …); "Doublers left" is hidden at 0; leaving is refused if fewer than 5 active players would remain; players who left can still pay or be paid.

**Changes in v0.7:** payment rows show who paid whom and how much (e.g. `BP → CO $2.00`); score view details (sideways scrolling with frozen left columns when it doesn't fit, tap a nickname for the full name); editing details (only asks when points change, who is listed when editing an old hand).

**Changes in v0.6:** nicknames are 1 to 4 letters or numbers; hand scoring view details (Make dealer recalculates sitters, score preview shows once the hand can be scored).

**Changes in v0.5:** nickname and name details; at most 9 players at any time; the current game is saved automatically; a replaced game with scored hands is kept for Past Games.
**Changes in v0.4:** payments must be in $0.25 steps.
**Changes in v0.3:** a passed scheduled doubler goes to x3 (confirmed); P / ★ role buttons chosen, to be tried in Phase 3; leaving the game no longer includes settling up, which stays a separate manual payment.
**Changes in v0.2:** confirmed scoring for a picker who goes alone; "Nobody picked" re-deal flow; scheduled doublers with a countdown; leaving and rejoining; 2-letter nicknames; hands can be edited but never deleted; past games are view-only; one-tap role buttons replace single/double tap.

---

## 1. What this app is

A **scoring-only** phone app for our Sheepshead group. We deal and play with real cards. The app only records each hand and keeps the running score.

- **One shared group:** all games live in one shared online database for our group. Any phone in the group can view and score; history and stats are shared no matter whose phone was used (5.13).
- **One scorer at a time** per game. Anyone can **Take over scoring**, with a confirmation. Everyone else sees the score live, view-only (5.14).
- **One game in progress** at a time for the group.
- **Goals:** accurate math; fast entry with a drink in one hand; forgiving (easy to fix mistakes); clean enough to show off as a portfolio project.
- **Not in v1:** playing cards in the app, leasters, cracking/knocking/blitzing, App Store / Play Store, more than one person scoring the same game at the same moment.

---

## 2. Platform and technology

| Decision | Choice | Why |
|---|---|---|
| App type | Web app installable to the home screen (a "PWA") | Works on iPhone and Android, no app stores, free to host, works offline |
| Code | React + TypeScript, built with Vite | Mainstream, employer-recognizable, well supported by Claude Code |
| Tests | Vitest automated tests for all scoring math | Proves the math is right; good portfolio practice |
| Hosting | GitHub Pages (free) | Code and app live in one place |
| Data storage | One shared online database for the group: **Firebase Firestore** (free tier), changed from "on the scorekeeper's phone" in v0.12 | The whole group shares one set of games; history survives a lost or wiped phone |
| Sign-in | Firebase **anonymous** sign-in: each phone signs itself in, no accounts or passwords | Nothing to set up for friends; the invite link is the key (5.13) |
| Offline | Firestore keeps a copy on the phone | Scoring works with no signal and syncs when the phone is back online, unless someone took over meanwhile: then those changes are refused, never overwrite, and are listed (5.14). Taking over needs a connection |
| Security | Firestore security rules (`firestore.rules`, published in the Firebase console) | Only signed-in phones that know the group's code can read or write it; nobody can list or find groups; only the scorer's phone can change the game in progress (5.14) |
| Backup | Export / import one backup file with the group's games (5.9) | An extra copy outside Firebase |
| QR codes | `qrcode.react` (v0.19) | The most widely used QR code add-on for React; no add-ons of its own; works offline; draws a sharp SVG image (5.6) |

**Storage note:** the phone keeps only which group it's in, the time of its last backup, which roster profile scores on it (and that name), the scorer's changes not yet confirmed by the database (and any refused after a take-over, until read), a game started with no connection until it reaches the group (5.7), the date of the game in progress it last saw (to say if it was ended automatically), and the database's offline copy. On iPhones, an app added to the home screen has **separate storage from Safari**, so it joins the group separately (5.13).

---

## 3. Rules of our game

### 3.1 Players and seats
- **5 to 9 players** per game.
- Each player has a **name** and a **nickname** of 1 to 4 letters or numbers (shown in the score grid).
- Seats are numbered 1…N, left to right on screen, in the order people sit at the table.
- The deal passes **clockwise, to the next seat number** (seat N wraps back to seat 1), skipping players who have left (3.10).

### 3.2 Who plays and who sits out
Exactly **5 players** play each hand: the **5 active seats after the dealer**, wrapping around. Everyone else sits out and scores 0 for that hand.

- 5 active players: everyone plays, including the dealer.
- 6 active players: the dealer sits.
- 7+ active players: the dealer and the player(s) *behind* the dealer (lower seat numbers) sit.

Examples:
- 8 players, seat 6 deals → seats 7, 8, 1, 2, 3 play; seats 4, 5, 6 sit.
- Next hand: seat 7 deals → seats 8, 1, 2, 3, 4 play; seats 5, 6, 7 sit.

These are **defaults**. The scorekeeper can change the dealer and who sits for any hand. The dealer is tracked mainly to show who deals now and to fill in who sits out by default.

- **Choosing the next dealer:** in the score view, tap `Dealer: …` in the command box and pick any active player (5.3). That player deals the next hand, its default sitters are worked out from them, and once it's scored the rotation continues from them.

### 3.3 Picking and partner
- Partner is the **Jack of Diamonds**. There may be no partner (the picker is alone).
- **No leasters.** If everyone passes, the **same dealer re-deals** and it counts as the **same hand**, with a higher multiplier (3.6).

### 3.4 Hand outcomes
Each hand is one of six results. The scorekeeper picks them with two controls:

| Bump box | Result selector | Meaning |
|---|---|---|
| unchecked | Normal | Picker team won (61+); defenders got schneider |
| unchecked | No Schneider (NS) | Picker team won big; defenders got 30 or fewer |
| unchecked | Trickless (TL) | Defenders took no tricks |
| **checked** | Normal | Picker team bumped (60 or fewer) |
| **checked** | No Schneider (NS) | Picker team got 30 or fewer |
| **checked** | Trickless (TL) | Picker team took no tricks |

The app does **not** count card points; the scorekeeper chooses the result.

### 3.5 Scoring

**Defender amount** (`d`), before the multiplier:

| | Normal | No Schneider | Trickless |
|---|---|---|---|
| Picker team wins | 1 | 2 | 3 |
| Picker team bumped (double) | 2 | 4 | 6 |

- If the picker team **wins**, each of the defenders **loses `d`**. If the picker team is **bumped**, each defender **gains `d`**.
- The picker team pays or collects the total:
  - **With a partner** (3 defenders): picker = 2·d, partner = 1·d
  - **Alone** (4 defenders): picker = 4·d
- Sitting players: 0.
- Multiply everything by the hand's **multiplier** (M).

**Full table (M = 1):** confirmed.

| Result | Picker | Picker alone | Partner | Each defender |
|---|---|---|---|---|
| Win, Normal | +2 | +4 | +1 | −1 |
| Win, No Schneider | +4 | +8 | +2 | −2 |
| Win, Trickless | +6 | +12 | +3 | −3 |
| Bump, Normal | −4 | −8 | −2 | +2 |
| Bump, No Schneider | −8 | −16 | −4 | +4 |
| Bump, Trickless | −12 | −24 | −6 | +6 |

**Rule check:** every hand adds up to zero across all players. The app tests this.

### 3.6 Multipliers (doublers)
A hand's multiplier = **starting multiplier + number of times that hand was passed**.

- Starting multiplier is **x1**, or **x2** if scheduled doublers remain (3.7).
- **Nobody picked:** the same dealer re-deals and it stays the same hand (same hand number, same dealer, same sitters). The scorekeeper **taps the multiplier** in the score view's command box: each tap adds 1: x1 → x2 → x3 → x4 … (adding, not doubling). There is no separate "Nobody picked" button.
- To fix a mistake (or set any value), **press and hold** the multiplier and type any whole number, x1 or more.
- The multiplier applies to **that one hand only**; after the hand is scored it resets to x2 if doublers remain, otherwise x1.
- It stacks with bump and schneider (e.g., an x2 bumped hand: picker −8, partner −4, defenders +4).

### 3.7 Scheduled doublers
The group can decide "the next **Z** hands are doublers," for example a last round of doublers at the end of the night.

- Each scheduled doubler hand **starts at x2**.
- The app shows how many remain: **"Doublers left: 3"**.
- The count goes down by 1 each time a hand is **scored** while doublers remain. Passing a hand doesn't count down.
- More can be **added any time** (adds to the remaining count). The count can also be edited or set to 0 to cancel.
- If a scheduled doubler hand is passed, it goes up from x2: x3, x4 … (confirmed).
- Doublers still to come show in the grid as **blank rows** below the last scored hand, one per doubler, each with its upcoming hand number and `x2`. Each scored hand fills the next blank row.
- When the count reaches 0, play continues at x1 until more are added.
- Payments don't affect the count.

### 3.8 Money
- **$0.25 per point.**
- The scorekeeper can switch the whole score view between **Points** and **Money** at any time. Money format: `$1.75`, `−$0.50`.

### 3.9 Payments between players
At any time, record "**A pays B $X**":
- A's score goes **up** by X ÷ $0.25 points; B's score goes **down** by the same amount.
- Example: Mike pays Dan $2 → Mike +8, Dan −8.
- Amounts go in **steps of $0.25** (e.g. $1.00, $1.25), so every score stays a whole number of points. Other amounts are refused with a reason.
- A payment appears as its own row in the score view, marked `$`. It does **not** change the dealer or the doubler count.

### 3.10 Leaving and rejoining
- **Leaving doesn't settle up and doesn't change anyone's score.** Settling up is a separate, manual step using a payment (3.9), since a player may come back.
- After they leave, their column stays, grayed out, with their current score. They're skipped in the deal order and in the "who sits" calculation.
- A player who left can **rejoin** with whatever score they had; they go back into the rotation at their seat.
- At least 5 active players are needed to keep scoring, so a player **can't leave** if fewer than 5 active players would remain. The app says why.
- A player who left can still pay or be paid (to settle up).

---

## 4. How the data is stored (plain English)

- **Group** (in the shared database): name, whether it's a **Practice** group, the group's **Bump celebration on/off** switch (missing = on; 5.8), and whether a **new invite link** was ever made (then its ID no longer works as an invite; 5.13). Its ID is a random 12-character code that was also its first invite code. Under it:
  - **Members:** one record per phone in the group (its anonymous ID), with the invite code it joined with and when (v0.18; 5.13).
  - **Current invite:** the group's invite code now (missing = its ID).
  - **Current state:** the one **game in progress** (or none), **who is scoring it** (the scoring phone's ID, their name, when they became scorer, when they last changed anything; 5.14), a **version number** (one higher with every change; a change that isn't exactly the next version is refused, so nothing is ever overwritten), and the **last players** (offered when a new game starts).
  - **Last seen:** which phone checked in as the scorer, and when (the database's clock). Kept apart from the game so check-ins never change its version. The scorer is kept next to the game, not inside it, so taking over never changes the game itself, its backups or Past Games.
  - **Version number and "last changed" time:** the database's own clock when the current state last changed (used for auto-end, 5.1).
  - **Past games:** ended, auto-ended, replaced, imported and "started offline" games, each with how it got there, when it was saved, and, if it's in the **Trash**, when it was deleted (the database's clock; 5.7). Each one's ID comes from its contents when it was first saved, so the same game is never stored twice (converting a game to profiles or adding payments keeps its ID). Payments recorded after the game are added to the game's own entries.
  - **Roster:** one record per player profile: name, nickname, Venmo username (or empty), archived (yes/no), guest (yes/no) (5.11). Guests are kept here too, marked as guests.
  - **Bump celebration list:** one record per item: a **phrase** (its text) or a **clip** (its name, its sound as text, and its length), with when it was added and saved (5.8).
- **Invite codes** (in the shared database, apart from the groups): each code made by "Make a new invite link" points to its group (5.13).
- Each phone remembers only **which group it's in** (with the name, to show offline), **which roster profile scores on it** (5.14), its **celebration volume settings** (5.8), and that it's **on the group's member list** (so it doesn't check every time).

- **Game:** date, list of players in seat order, list of entries, **passes on the current hand** (how much the current multiplier was raised above its starting value), **scheduled doublers left**, the **chosen next dealer** (only when the scorekeeper picked someone other than the usual next dealer; cleared when a hand is scored), and **started offline** (yes, if it was started on a phone with no connection; 5.7).
- **Player:** name, nickname (1–4 letters or numbers), active or left, and the **roster profile** they are (5.11). The name and nickname shown always come from the profile, so a rename shows everywhere; the copy in the game is only a fallback.
- **Profile:** name (up to 24 characters), nickname (1–4 letters or numbers, unique among all the group's profiles, archived and guests included), Venmo username (optional), archived, **guest** (this game only; 5.11).
- **Entry:** a **Hand**, a **Payment**, or a **Leave/Rejoin** marker.
  - Hand: hand number, dealer, each player's role (Picker / Partner / Defender / Sitting), result (Normal / NS / TL), bump (yes/no), multiplier, number of passes before it was played.
  - Payment: who paid, who received, amount, and for a payment recorded on a past game, the **day it was recorded** ("paid on"; 5.7).
- **Scores are never stored.** They're always calculated by adding up the entries in order. Editing any earlier hand automatically corrects every row after it.
- **Hands are never deleted**, only edited.

---

## 5. Screens

### 5.1 Start screen
- **New Game**, **Continue Game** (if one is in progress), **End game** (scorer only, when a game is in progress), **Past Games**, **Who owes what** (5.15), **Stats** (5.16), **Roster**, **Settings** (5.12).
- If the group's data hasn't arrived after **2 seconds** (a brand-new group, or a slow connection), the buttons show anyway with "Still checking with the group for a game in progress…" instead of hanging on "Loading…" (v0.17).
- Starting a new game asks for confirmation if a game is in progress. If that game has any scored hands, it's kept for Past Games rather than deleted.
- The game in progress is saved to the group after every change; every phone in the group sees it within a second or two.
- **Group label** at the top: the group's name (with a purple **PRACTICE** tag for a practice group) and a live/offline line, e.g. "Live: in step with the group" or "Offline: changes are saved on this phone and will sync when you're back online". Tapping it opens Group settings (5.13).
- **Discard game** (when a game is in progress, scorer's phone only): asks for confirmation, then throws the game away for every phone in the group, **without** saving it to Past Games.
- **Continue Game** also says who is scoring: "You're scoring (as Mike)" or "Viewing · Mike is scoring".
- While a game is in progress, **New Game** only works on the scorer's phone; on other phones it's grayed out with "Only the scorer can start a new game. Open the game and tap Take over scoring." With no game in progress, any phone can start one. Starting a new game makes that phone the scorer.
- **Backup** section: **Export backup** (with "Last backup: 3 days ago" or "Never" under it) and **Import backup**. See 5.9.
- **End game** (scorer only): asks "End this game? The game (…) ends for every phone in the group and moves to Past Games. You'll see the final totals next." Then **Final totals**: every player, highest first, in points and dollars (payments included, so it's what each still collects or pays). **Done** goes to the start screen. The group has no game in progress; its players are offered as **Same as last game**.
- **Auto-end:** a game with no activity for **24 hours** (nothing added or changed, and nobody took over) ends automatically and moves to Past Games, labeled **Ended automatically**. A short note says so: "Your game from Fri, Dec 4 was ended automatically after 24 hours with no activity, and moved to Past Games."
  - **On the scorer's phone** it goes by the time of the game's last change on that phone, so it **works offline**: a game not touched for 24 hours is ended when the app opens (or while it's open), and sent to the group as a finished game when the phone is back online.
  - **Stale shared game:** if the group's game hasn't changed for 24 hours by the database's own clock (e.g. the scorer's phone died), **any** phone in the group that opens the app (online) ends it. The security rules allow this and check the 24 hours with the database's clock.
  - Every phone that saw that game in progress shows the note the next time the app opens.
  - If the database refuses the end (for example someone took over and scored meanwhile), nothing changes and the game carries on.

### 5.2 New game setup
- Everyone starts at 0.
- **Pick players from the roster** (5.11) by tapping them: seat order = the order they're tapped (tap again to take someone out). Archived profiles aren't shown.
- **Same as last game** (when there was one): picks the last game's players in their seat order (anyone since archived is left out).
- **+ New player**: the **full profile form**: name, nickname (defaults to the first two letters of the name and must be unique among the group's profiles), optional Venmo username (never required), and a choice of **Save to roster** (the default) or **Guest (this game only)** (5.11). The new player is picked.
  - Nicknames are 1 to 4 letters or numbers (e.g. `CO`, `BIGP`, `J`, `ST2`), shown in capitals. Names are up to 24 characters.
  - Seat order is changed by dragging a row's ☰ handle, or with ▲ ▼ buttons as a backup; ✕ takes someone out.
- Requires 5–9 players to start.
- The first dealer defaults to seat 1.

### 5.3 Score view (main screen, portrait)
A grid:
- **Header row:** player **nicknames**, one column per seat, seat 1 on the left. Stays visible while scrolling. Tapping a nickname shows the full name.
- **Left columns:** hand number, then a **code column**.
- **One row per entry** (hand or payment), newest at the bottom. Scroll up for history.
- **Scrolling:** every time the score view opens (from Home, after scoring a hand, after editing a hand or payment), the **last row is fully visible, with its bottom edge right at the top of the command box**, never hidden behind it or under the sticky header. The scroll happens after the rows have been drawn, and is repeated while the phone is still settling the layout, until you touch the grid. Blank rows for doublers still to come (3.7) are below it, out of view until you scroll down.
- **Leave/rejoin** gets a thin note row with no scores, using the **full name**, e.g. `Big P left` or `Big P rejoined`. It's about half the height of a hand row, with smaller text, so it doesn't push scores off the screen. From that point the player's column is gray until they rejoin.
- Each cell shows that player's **running total after that entry**.
- **Payment rows** show `$` in the code column and a short line saying who paid whom and how much, e.g. `BP → CO $2.00`, so nobody wonders later what the row was.
- Must fit **9 players with 4-character nicknames** on a narrow phone (360 pixels wide). When the columns don't fit, the grid scrolls sideways with the hand number and code columns frozen on the left.

**Command box** (always visible above the buttons), for example:
`Hand 8 · Dealer: Nicki` on the first line, then `x3 TRIPLER · Doublers left: 2`. The dealer is shown by **full name**, e.g. `Dealer: Big P`.
- **`Dealer: …` is a button:** tap it → a list of the active players. The one picked deals the next hand: when **Score next hand** is opened, its dealer and default sitters are worked out from them (3.2), and after it's scored the rotation continues from them. The hand number, multiplier and doublers don't change. Picking the usual next dealer is the same as not choosing. If the chosen dealer leaves before dealing, the choice is dropped.
- The **multiplier is a button**: tap to add one (x1 → x2 → x3, for "Nobody picked"); press and hold to type any number, x1 or more. It's the same value the hand scoring view starts with.
- When the next hand is x2 or more, the multiplier is shown as a bold, colored badge so nobody misses it: `x2 DOUBLER`, `x3 TRIPLER`, `x4 QUADRUPLER`, then just `x5`, `x6` … At x1 it's a plain `x1` button.
- "Doublers left" is hidden when it's 0.

**Cell markers and colors:**
| Marker | Meaning |
|---|---|
| small **gold triangle** filling the cell's bottom-right corner | Dealer (changed in v0.17 from a superscript `d`) |
| superscript `P` | Picker |
| superscript `*` | Partner |
| gray cell | Sitting out (or had left the game at that row) |
| green cell | Gained points this hand |
| red cell | Lost points this hand |

**Code column:**
| Code | Meaning |
|---|---|
| (blank) | x1, normal, no bump |
| `B` | Bump |
| `x2`, `x3`, … | Multiplier |
| `NS` | No Schneider |
| `TL` | Trickless |
| `$` | Payment row |

Codes combine, e.g. `x2 B NS`.

**Buttons on this screen:**
- **Score next hand** (big)
- **Add doublers**: quick buttons (**+1**, **+5**, **+1 round** = one per active player) and a number pad to set the count to any number (0 cancels).
- **Points / $** toggle, **Payment**, **Players**, **Home**. **End game** is on the start screen (Home), to keep it away from the buttons used every hand.

**View-only (phones that aren't scoring, 5.14):** a **"Viewing · Mike is scoring"** banner at the top with a **Take over scoring** button. Score next hand, Add doublers, Payment, Players, the multiplier button and the `Dealer: …` button are gone (the multiplier and dealer are still shown as plain text). Tapping a hand row shows that hand's details read-only: dealer, picker, partner, result, multiplier, who sat, and each player's +/− for the hand. Payment rows can't be tapped. Points / $ and Home work as usual (Points / $ is per phone). The grid updates live as the scorer enters hands.

**Editing:** tap any hand row → opens that hand in the hand scoring view (5.4), filled in exactly as it was entered, with each player's score before that hand. **Cancel** leaves it unchanged. If **Score** would change anyone's points, ask "Are you sure you want to change hand #N? Scores after it will be recalculated." (If no points change, e.g. only the dealer was fixed, it saves without asking.) Every later row updates. Hands keep their numbers and their recorded dealers. There is no delete for hands. After saving, the score view opens at the last row as usual (see Scrolling); the changed row flashes if it's on screen. Tapping a payment row opens the payment form to edit it or remove it (removing asks first). The payment form opens **only** from the Payment button or by tapping a payment row (the phone's forward swipe doesn't reopen it).
- Editing an old hand lists the players who were at the table for that hand: someone who left later is shown, someone added later isn't. **Make dealer** while editing only moves the dealer marker, as for a new hand.

### 5.4 Hand scoring view (portrait)
Players listed in seat order, each showing full name, `D` badge if dealing, **score before this hand**, and their role. Players who have left are hidden or collapsed.

**Defaults for a new hand:**
- Dealer = the next active seat after the previous hand's dealer (by current seat order).
- Sitting = calculated from the dealer (3.2).
- Everyone else = Defender.
- Result = Normal, Bump = unchecked.
- Multiplier = starting multiplier + passes (3.6, 3.7).

**Assigning roles.** Each player has exactly one role: Picker, Partner, Defender or Sitting. Dealer is separate and doesn't affect scoring.

*Chosen design (built in Phase 3, Sitting button added in v0.10):* every player's row has three buttons: **P** (Picker), **★** (Partner) and **🪑** (Sitting).
- Tap **P** → that player is Picker. Tap it again → back to Defender. Tapping **P** on another player moves the Picker role to them.
- **★** works the same way for Partner.
- Tap **🪑** → that player is Sitting. Tap it again → back in as a Defender.
- Roles stay exclusive: tapping **P** or **★** on a sitting player puts them in the hand with that role; tapping **🪑** on the Picker or Partner makes them sit. Anyone without P, ★ or 🪑 is a Defender.
- No delay, no confusion between single and double taps, and works the same on iPhone and Android.
- **Press and hold** a player → menu: **Picker / Partner / Defender / Sitting / Make dealer** (a backup to the buttons).
  - **Make dealer** only moves the D badge. It does **not** work out who sits again: change sitters by hand (🪑, or press and hold → **Sitting**). To have sitters worked out from a different dealer, choose the dealer in the score view's command box first. All roles stay as they were. The next new hand still works out its dealer and default sitters from this hand's dealer (3.2).
- Only one Picker and one Partner at a time. Giving someone Picker (or Partner) turns whoever had it before into a Defender.

*(Fallback: the original design, single tap = Picker and double tap = Partner, which has a built-in ⅓-second delay on every tap.)*

**Result controls:**
- **Result selector:** swipe or tap left/right between **Normal ↔ No Schneider ↔ Trickless**.
- **Bump checkbox:** tap to check, tap to uncheck. Checking it gives the box a quick shake. The bump celebration plays once the hand is **saved with Score** (5.8), not when the box is tapped.
- **Multiplier button:** shows the current multiplier (e.g. `x2`); each tap adds one. Press and hold → number pad to type any value (also the way to go back down). It starts at the multiplier shown in the score view's command box. There is no "Nobody picked" button here: passes are entered by tapping the multiplier in the command box (3.6).

**Score preview:** before saving, show each player's +/− for this hand next to their name, so mistakes are caught before they're saved. It updates with every change, and appears once the hand can be scored (one Picker, 5 players in); before that the numbers wouldn't mean anything.

**Cancel** goes back without saving. **Score button** is enabled only when:
- exactly 5 players are not Sitting, **and**
- exactly 1 Picker is chosen (Partner optional).

If disabled, it says why (e.g., "Pick a picker", "6 players are in — mark one as sitting").

After scoring → passes reset to 0; if doublers were left, the count goes down by 1; return to the score view with the new row at the bottom.

### 5.5 Players view
- **Add a player** any time by tapping them in the roster (or **+ New player**: the full profile form with **Save to roster** or **Guest (this game only)**, as in 5.2); they go to the last seat and start at 0. A game can't have more than 9 players. People already in the game, guests and archived profiles aren't offered.
- **Edit** a player's name or nickname: this edits their roster profile, so it changes everywhere, past games included.
- **Reorder seats** by drag and drop at any time. Past hands are unchanged; future dealer rotation follows the new order.
- **Leave game** (tap ✎ on the player): asks for confirmation, then marks the player as left (3.10). It does **not** record any payment; settling up is done separately with the **Payment** button. Not allowed if fewer than 5 active players would remain; the reason is shown. The confirmation says their score stays as it is; the reminder to settle up with the **Payment** button only appears if their score isn't 0.
- **Rejoin:** puts a player who left back in the rotation with their existing score.

### 5.6 Payment form
From player → To player → amount in dollars. Shows the point change before saving. Every player is listed, including those who left. When editing a payment, it can also be removed.
- **Player buttons** show the name and current score, **always in dollars and cents** whatever the Points / $ toggle shows, e.g. "Big P −$7.50" (when editing a payment, the score without it). In **Who pays?**, players with a positive score are **grayed out** but can still be picked; in **Who gets paid?**, players with a negative score are. Players at exactly $0.00 are never grayed (v0.17).
- The amount **starts at what the payer owes**: their negative total in dollars, or $0 if they're not behind. (When editing a payment, what they owed before that payment.)
- **+$1** and **+$0.25** add that much on every tap. **Full balance** sets the amount to the payer's full amount owed. **Clear** sets it to $0. The amount can also be typed.
- The button that saves a new payment says **Record payment** (v0.19); when editing a payment it says **Save**.
- **Pay with Venmo (Phase 7a, v0.19):** once the payer, the person being paid and an amount (more than $0) are chosen, a **Pay with Venmo** card appears under the point change. Same on the current game, past games (5.7) and from "Who owes what" (5.15); not when editing a payment already recorded.
  - If the person being paid **has a Venmo username** (their roster profile, 5.11): one line, e.g. "Big P: scan this with your phone's camera to open your Venmo, ready to pay Nacho $7.50."; a **large QR code** (black on white, so it scans in a dim room); a small line "@nacho-v · $7.50 · "Sheepshead Dec 4""; an **Open Venmo on this phone** button (for when the payer is holding this phone); and "The app can't tell if the Venmo payment went through. Once it has, tap **Record payment**."
  - The QR code and the button hold the link `https://venmo.com/USERNAME?txn=pay&amount=AMOUNT&note=NOTE`: USERNAME is the person being paid (no @), AMOUNT is like `7.50` (no $), NOTE is "Sheepshead" and the **game's** date, like "Sheepshead Dec 4" (spaces written as `%20`). The payer still confirms the payment in their own Venmo.
  - **Nothing is recorded automatically:** the app can't see Venmo. The payment is only saved in the app when someone taps **Record payment**, as for any payment.
  - If the person being paid **has no Venmo username**: "Add Nacho's Venmo username in the roster to use Venmo". Tapping "Nacho's Venmo username" opens their profile form right there (with the cursor in the Venmo box), so the payment form isn't lost; saving it changes the roster and shows the QR code.

### 5.7 Past games
Games land here when they're ended (**End game**), auto-ended after 24 hours with no activity (5.1), replaced by a new game, imported from a backup, or started offline while another phone started a different game (below).
- With no past games it says **No games yet**. If the list hasn't arrived after 2 seconds, it says "No games yet" with "Still checking with the group…" under it rather than hanging on "Loading…"; past games show as soon as they arrive (from the database, or after 5 seconds without an answer, the copy on the phone) (v0.17).
- **List**, newest first: date, number of hands, players (nicknames), the **biggest winner** and **biggest loser** with points and dollars, e.g. "Biggest winner: Nacho +13 (+$3.25)". Winner and loser count **hands only**, so settling up with payments during the night doesn't hide who won; ties list everyone tied. Labels: **Started offline**, **Ended automatically**, **Imported**.
- **Settled or still owed (v0.18):** each game in the list (and the open game's status bar) says **Settled** (green) when nobody is behind any more, or e.g. **"$12.50 still owed"** (red): everything the players behind still have to pay, payments counted.
- **Opening one** shows its score grid, **locked** (no hands, players or the game's own payments can change), with **Points / $**, **Back**, **Payment** and **Delete**. Tapping a hand shows its details. Each **guest** who played in it is listed with **Add to roster** (5.11).
- **Payments on past games (v0.18):** **Payment** opens the usual payment form (5.6) for that game ("On the Dec 4 game. Only payments can be added to a past game."). **Any phone in the group** can record one, not just whoever scored. It's added as its **own row at the end**, with the day it was recorded, e.g. **"BP → CO $2.00 · paid Dec 6"**, and every phone sees it. Only these later payments can be tapped to **change or remove** (they keep their date). Recording one **needs a connection** (it goes straight to the database, so two phones recording payments at once both count): offline it says "Recording a payment on a past game needs a connection. Try again when you're back online."
- **Delete (v0.18: the Trash)** asks first: "Delete this past game? It moves to the Trash for everyone: out of history, stats and "Who owes what". Anyone in the group can restore it from the Trash for 30 days, then it's deleted for good." (**Move to Trash** / Cancel). Any phone in the group can delete.
- **Trash:** a **Trash (n)** button under the list (when anything is in it) opens the deleted games with "Deleted for good in 12 days" and **Restore**. Games in the Trash are left out of the list, stats, backups and "Who owes what". After 30 days in the Trash (by the database's clock) the next phone that opens the group deletes it for good; the database refuses to before then.
- **Games started offline:** a game started on a phone with no connection (and no game in progress on that phone) stays on that phone and is scored there as usual. When the phone is back online it becomes the group's game in progress, if the group still has none. If another phone started a game meanwhile, the offline game goes to Past Games instead and never replaces it ("While this phone was offline, Nacho started another game. The game you started offline (Fri, Dec 4) was saved to Past Games, labeled "Started offline"."). If it was ended (or auto-ended) before the phone got back online, it goes **straight to Past Games** and never becomes the group's game in progress. These games are labeled **Started offline** everywhere.

### 5.8 Bump celebration (Phase 6d-1)
A surprise, and deliberately obnoxious.
- **When (changed in v0.17):** a bumped hand is **saved with Score** (not when the Bump box is tapped). It plays on **every phone in the group that has the game open**, the scorer's and the viewers' alike; each phone picks its own random phrase or clip and uses its own volume, boost and mute.
  - Only for a **newly scored hand arriving live**: a hand numbered after every hand the phone had already seen, and only one at a time (a phone catching up on several hands at once doesn't play).
  - Never when an old hand is **edited** to bumped, when a game is **opened**, or when scrolling history; never while the app is in the background, nor in the first 3 seconds after it comes back to the screen (what arrives then is old news).
  - Not when the group's **Bump celebration** switch is off (Group settings, 5.13).
- **Sound needs a tap first:** phones block sound until the page has been tapped. On a viewer's phone (game in progress, not scoring, switch on, not muted) a gold **"Tap to turn on sounds 🔊"** banner shows at the top of the start and score screens until the first tap anywhere; that tap lets the page play sound until the app is closed. The scorer's phone gets its tap when Score is tapped.
- **Flash:** the whole screen flashes red and gold (about 2½ times a second, under the 3-a-second safety limit for flashing screens) with a big shaking **BUMPED!** and the phrase (names filled in) or the clip's name under it. It goes away after 3 seconds, or with a tap. Phones set to reduce motion get a steady screen with no shaking or flashing.
- **Sound:** one item from the group's **celebration list**, picked at random:
  - **Spoken phrases**, said by the phone's built-in voice. `{picker}` and `{partner}` (capitals don't matter) become that hand's player names, e.g. "Damn {picker}! You suck at this game!" → "Damn Nacho! You suck at this game!". When the picker went alone, phrases with `{partner}` are skipped (if every item has one, `{partner}` becomes "nobody").
  - **Recorded clips**, recorded in the app with the phone's microphone, up to **10 seconds**.
  - The item played last time isn't picked again straight away (when there's another).
- The 5-second "not again" rule from v0.16 is gone: the celebration only plays once per newly scored hand.
- **The list is shared** by the whole group (in the database) and any phone in the group can change it (5.12). A group starts with four phrases: "Damn {picker}! You suck at this game!", "Bumped! {picker}, hand over the money.", "{picker} and {partner}. That was embarrassing.", "Somebody call a doctor. {picker} just got bumped." They're added the first time a phone opens the group with an empty list. The **last item can't be deleted**, so the list never goes empty by accident.
- **Clip size:** clips are kept right in the database (no Cloud Storage). The app squeezes them: telephone-like quality (11,025 samples a second, one byte each, "µ-law"), silence at the start and end cut, and the loudest part made full volume. 10 seconds is about 110 KB (147,000 characters of text); the database allows up to 160,000 characters. Clips are made from the microphone's raw sound, so a clip recorded on an iPhone plays on Android and the other way round.
- **Volume** (remembered on each phone, not shared, not in backups):
  - **Volume slider**, 0–100% (starts at 100%).
  - **Obnoxious boost:** recorded clips play louder than normal playback by squashing everything toward full volume (some distortion). Spoken phrases can't be boosted.
  - **Mute:** no sound on this phone; the flash still happens. (The group's on/off switch, 5.13, turns off the flash and the sound on every phone.)
  - One line in the app: "The app can't play louder than your phone's own volume, so turn the phone up too."
  - **iPhone:** the side volume buttons set the level for phrases and clips. Silent mode may mute spoken phrases. The slider and boost work on clips; iPhones may ignore the slider for phrases. (Clips are played as an ordinary sound file, not through the Web Audio mixer, which iPhones silence in Silent mode and which ignores the slider there.)
  - **Android:** phrases and clips both use the **Media** volume (press a volume button while the app is open). The slider works on both; boost on clips.
- **Microphone:** asked for only when someone taps **Record**, after an explanation: "To record a clip, the app needs to use your microphone. Your phone will ask for permission next: tap Allow. The microphone is only on while you're recording (up to 10 seconds). The clip is shared with everyone in the group." Once a clip has been recorded on the phone, the explanation isn't shown again. If the microphone is blocked, the app says how to allow it on iPhone and Android.
- The list is included in backups (5.9).

### 5.9 Backup and restore
Reached from the start screen. Works on the **group's** data (v0.12).
- **Export backup** saves **all** the group's data as one file: the current game, past games, the last players, the roster (from v0.15), and anything added later (settings, bump phrases). The file is named like `sheepshead-backup-2026-12-04.json`. On phones it opens the **share sheet**, so it can be saved to Files or sent to yourself; where sharing a file isn't possible it downloads instead.
- **Last backup** (remembered per group on each phone): shown under the button as "Last backup: today / yesterday / 3 days ago" or "Never". It counts a backup as made when the share sheet or download finished (not when cancelled).
- **Import backup** picks a backup file and shows what's in it, e.g. "1 game in progress (Fri, Dec 4 · 7 players · hand 12), 2 past games. Backup saved Fri, Dec 4.", and what it will add to the group. After confirmation it **adds** to the group (changed in v0.12 from replacing everything); it never deletes or replaces anything in the group:
  - Past games are added, skipping any the group already has. **Importing the same backup twice adds nothing.**
  - The backup's game in progress becomes the group's game in progress if the group has none; otherwise it's added to past games (if anything was recorded in it).
  - The last players are filled in only if the group has none.
  - Roster profiles the group doesn't have are added; one whose nickname is already taken gets a number (ST → ST2). Imported games from before profiles are converted (5.11).
  - Bump celebration phrases and clips the group doesn't have are added (v0.16).
  - A file that isn't a backup, is damaged, or is from a newer version of the app is refused with a plain message and nothing changes.
- **Old phone-only games:** games saved on a phone before groups (v0.11 and earlier) are offered once on the start screen: "Copy into group" (the same as importing them) or "Don't copy". Old phone-only backup files import the same way.
- **File format:** a JSON text file with `app: "sheepshead-scorer"`, a **backup version number** (1; 2 from v0.15, adding the roster; 3 from v0.16, adding the bump celebration list), when it was saved, and the data. Each future change to the format raises the version, and the app keeps the code to upgrade every older version, so old backups can always be imported.

### 5.10 Install, offline and updates
- **Install:** the app can be added to the home screen on iPhone (Safari → Share → Add to Home Screen) and Android (Chrome → Install app / Add to Home screen). It opens full screen, portrait, with no browser bars, named "Sheepshead Scorer" (short name "Sheepshead" under the icon), with its own icon and dark colors matching the app.
- **Icon** (v0.15): a fluffy white cartoon sheep with a small gold crown sitting askew on its head, on the app's dark background. One original SVG (`public/icons/sheep.svg`), with PNGs made from it: 192 and 512 for Android, a "maskable" 512 with extra margin (Android crops icons into circles), 180 for the iPhone home screen, and a 32 favicon. A phone that already has the app keeps its old icon until it's removed and added to the home screen again.
- **Offline:** once the app has been opened once with internet, it opens and works fully with no internet.
- **Updates:** when a new version is published, the app downloads it in the background and shows a small **"New version available — tap to update"** bar. Tapping it switches to the new version right away; it never silently stays on the old one. The game in progress is kept.

### 5.11 Player roster (Phase 6c)
- The group's shared list of player **profiles**: **name**, **nickname** (1–4 letters or numbers, unique in the roster, archived profiles included, so an old score grid never shows two people with the same nickname), and an optional **Venmo username** (used by **Pay with Venmo** on the payment form, 5.6).
- **Venmo username (v0.19):** typed **without the @**: the box shows a fixed **@** in front, and an @ or spaces typed or pasted anyway are dropped. Letters, numbers, - and _, up to 30.
- **Roster screen** (start screen → Roster): **+ New player**; tap ✎ to edit name, nickname or Venmo; **+ Venmo** on anyone without a Venmo username (not archived) opens their form with the cursor in the Venmo box; **Archive** / **Unarchive**; archived profiles are under "Show archived". Any phone in the group can change the roster (not just the scorer).
  - **Archive** hides a profile from the pickers but keeps their games and stats.
  - **Delete** is only offered for someone who has never played in a game; anyone who has played can only be archived.
  - **Editing** a name or nickname changes it everywhere, including past games (games point to the profile; the name shown always comes from it).
- A new game is started by **picking players from the roster** (5.2); mid-game additions too (5.5). People added on the spot are saved to the roster, or added as guests.
- **Guests (v0.17):** a brand-new player can be added as **Guest (this game only)** instead of saved to the roster. A guest plays and scores normally, stays in that game's history and in "Who owes what", but isn't offered for future games (not in the pickers or "Same as last game") and is **left out of lifetime stats**. A guest is a profile marked "guest", so their nickname is still taken. The Roster screen lists guests apart (**Show guests**), each with **Add to roster**; a past game lists its guests with **Add to roster** too. Adding a guest to the roster keeps the same profile, so they keep their history.
- Stats (Phase 6e, 5.16) follow the roster profile, so a player keeps their history across games even if seats change. Guests aren't counted; a guest **added to the roster** counts at once, old games included. **Archived** players still count.
- The roster is included in backups (5.9).
- **Converting existing games:** the first time a phone with this version opens a group (each group separately, Practice included), every player in the group's games who has no profile is linked to one, **matched by name** (capitals and extra spaces don't matter, so "commy" and "Commy" are one person). Anyone not in the roster gets a new profile with their name and nickname; if that nickname is already someone else's, a number is added (ST → ST2). Scores don't change. A note says what was converted, e.g. "3 games were linked to player profiles. 7 players were added to the roster: Big P (BP), Commy (CO), …. Nickname changed to keep them unique: Stephen ST → ST2." Past games are converted by whichever phone opens first; the game in progress by the scorer's phone (the only one allowed to change it). Imported games are converted the same way.

### 5.12 Settings (Phase 6d-1)
Start screen → **Settings**. One section for now, **Bump celebration** (5.8). If the group's switch is off, it says so: "The bump celebration is turned off for the whole group. Turn it on in Group settings.":
- **Mute** switch, **Volume** slider, **Obnoxious boost** switch (this phone only), the one-line note about the phone's own volume, iPhone and Android tips, and **▶ Test a random one**.
- **Phrases:** each with **▶** (test-play, filled in with names from the roster), **✎** (edit) and **🗑** (delete, with a confirmation: "… is removed for everyone in the group."). **+ Add phrase**. The phrase editor has **+ {picker}**, **+ {partner}** (put the tag where the cursor is) and **▶ Test**. Phrases are 1–200 characters.
- **Recorded clips:** each shows its name and length, with **▶**, **✎** (rename) and **🗑**. **● Record a clip** → (the microphone explanation, the first time) → recording with a timer ("Recording… 3.2 s / 10 s") and **Stop**; it stops by itself at 10 seconds → **▶ Play**, a name (starts as "Clip 1", "Clip 2" …, up to 40 characters), **Record again**, **Save**. Nothing heard → "The app didn't hear anything. Hold the phone closer and try again."
- Any phone in the group can change the list. The last item can't be deleted.

### 5.13 Groups: joining, invite, Practice (Phase 6b-1)
- **A phone not in a group** opens on a welcome screen: **Join your group** (paste the invite link or type the code; a **Paste** button where the phone allows it) and "To get in, ask someone in your group for the invite link." **Creating groups is turned off (v0.18):** the database refuses it, and **Create a group** (name, and a **Practice group** checkbox) only shows with `?create` at the end of the address, for whoever turns it back on (FIREBASE.md, "Making a new group").
- **Join box (v0.17):** while typing a code, letters become capitals and a dash goes in by itself after the 4th and 8th characters (e.g. `K7QM-3XWP-9TRB`); Backspace works normally. A pasted code without dashes is tidied the same way and still works; a pasted link (or a text with the link in it) is left as it is.
- **Group code:** 12 random letters and numbers, shown as `K7QM-3XWP-9TRB`, with look-alike characters left out (no 0/O, 1/I/L). It's the group's ID and its first invite code: it can't be guessed.
- **Member list (v0.18):** the database only lets in phones on the group's member list. Joining (link or code, then **Join**) adds the phone, which needs a connection; the join screen says "Joining…" and shows a problem in plain English if it fails. Phones that joined before the list existed add themselves automatically (using the group's ID) the next time they open the app, as long as nobody has made a new invite link yet; each phone remembers it's on the list. **Leave this group on this phone** takes the phone off the list.
- **Make a new invite link (v0.18):** in Group settings, under the invite. It asks first: "Make a new invite link? The old link and code stop working for joining. Phones already in the group stay in. Anyone who still needs to join (or a phone that was reset) will need the new link, so send it to the group." (**Make new link** / Cancel). Needs a connection. Every phone's Group settings then shows the new code and link. Making another one retires the previous one too; the group's first code never works again.
- **Old or replaced links (v0.18):** opening a replaced link says "This invite link was replaced by a new one, so it doesn't work any more. Ask someone in the group to send you the new link." A phone that isn't on the member list after a new link was made (one that never opened the app since v0.18) shows **New invite link needed**, with a box for the new link or code, and **Use a different group**. Opening a link for the group the phone is already in shows "This phone is already in this group." and **Continue**.
- **Saving the link (v0.18):** Group settings has **Text me my invite link**: it opens a text message (to fill in your own number) with "My Sheepshead Scorer invite for "Thursday Sheepshead": <link>", with "Keep it somewhere safe: you'll need it if this phone is reset or you get a new one." The first time a phone joins (also in the home-screen app) it shows **Save your invite link** with the same button.
- **Invite link:** `https://mooseman050.github.io/sheepshead-scorer/#join=K7QM3XWP9TRB`. The code goes after `#`, so it works on GitHub Pages and never reaches a server. Opening it shows the group's name (with PRACTICE if it is one) and a **Join** button; if the phone is in another group, it says joining switches groups.
- **iPhone catch:** a texted link opens in Safari, and a home-screen app has separate storage from Safari. So after joining in a browser, the app shows **Copy invite link** and the steps: copy the link → Share → Add to Home Screen → open the app → **Paste** → **Join** (or type the code). On Android the installed app shares Chrome's storage, so it's already in the group.
- **Group settings** (tap the group label on the start screen): which group this phone is in (real or PRACTICE, plus the live/offline line), rename the group, the **Bump celebration on/off** switch for the whole group (any phone can change it; v0.17), the current invite code and link with **Share link**, **Copy link**, **Text me my invite link** and **Make a new invite link** (v0.18), home-screen steps, and **Leave this group on this phone** (with confirmation, which shows the current code to get back in; the group's games aren't touched) to switch groups.
- **Practice group:** a separate group for testing (e.g. kept in Safari while the real group is in the home-screen app). Its games never appear in the real group's history or stats. It's marked everywhere: a purple PRACTICE tag next to its name and a purple frame around every screen. A group can't be switched between practice and real.
- **Security rules** (`firestore.rules`): a phone must be signed in (anonymously) and, since v0.18, **on the group's member list** to read or write anything in the group. A phone can only add itself to the list, with the group's current invite code (or its ID, until a new link is made), and only see or remove its own record. Anyone signed in can look up one exact group or invite code (for the join screen); nobody can list or search groups or codes. **Nobody can create a group** (v0.18; a commented-out rule in `firestore.rules` turns it back on, FIREBASE.md). Groups can't be deleted; only the name, the bump celebration switch (yes/no) and "a new invite link was made" (only ever from no to yes) can be changed. Only a phone in the group can make or retire one of its invite codes. Any phone in the group can add, edit and delete roster profiles (name 1–24 characters, nickname 1–4, Venmo up to 30, guest yes/no, with the database's own time) and add and update past games (including payments after the game), move them to the Trash (stamped with the database's own time) and restore them; a past game can only be **deleted for good 30 days after it went to the Trash**. From v0.16, any phone in the group can add, edit and delete bump celebration items: a phrase of 1–200 characters, or a clip with a name of 1–40 characters, its sound of at most 160,000 characters and a length of at most 10.5 seconds, saved with the database's own time.
- **Scorer role:** see 5.14.
- **Scorer:** Group settings has **Who's scoring on this phone** with the name and **Change** (a pick from the roster, 5.14).

### 5.14 One scorer at a time (Phase 6b-2)
- **Who's scoring:** the game in progress records the scorer: that phone's ID (its anonymous sign-in ID), the name typed on it, when it became scorer, and when it last changed anything ("last active"). On iPhone, Safari and the home-screen app count as different phones.
- **Scorer name:** the first time a phone starts a game, takes over, or imports a game in progress, it asks **"Who's scoring on this phone?"**: tap someone in the roster, or **+ New player** (v0.15; it was a typed name before). The **game's players are listed first** (the game being started, taken over or imported, or in Group settings the game in progress), with **Other players…** to open the rest of the roster and + New player (v0.17). The phone remembers the profile (per group); it's changed in Group settings (5.13). The scorer's name follows the profile, so a rename shows with the scorer's next change. A phone that had a typed name is linked to the profile with that name automatically; with no match it asks once.
- **Only the scorer's phone can change the game:** hands (new and edits), payments, players (add, edit, seats, leave, rejoin), Add doublers, the multiplier, the dealer, Discard, and New Game while a game is in progress. Every other phone is **view-only** (5.3).
- **Starting a new game** (or importing a game in progress when there is none) makes that phone the scorer.
- **Presence ("last seen"):** while the scorer's phone is online (and the app is open), it checks in about every 30 seconds, and again as soon as the app comes back to the screen. Other phones treat the scorer as **offline** if it hasn't been seen for over a minute (counting from its last check-in, or from when it became scorer or last changed the game if that's later). The viewing banner then says "Viewing · Mike is scoring · offline". Phones that aren't scoring never check in.
- **Take over scoring needs a live connection.** With no connection, the button in the viewing banner is grayed out with "You need a connection to take over scoring." under it. Taking over is one **database transaction**: the database checks that the scorer is still the one this phone showed, then records this phone as scorer (and its first check-in). Only once the database confirms it does this phone become the scorer; the button says "Taking over…" meanwhile. If the database can't be reached within 10 seconds: "You need a connection to take over scoring." If someone else took over first: "Someone else just took over scoring. Check who's scoring now, and try again if you need to."
- **When the scorer is online** (or nobody is scoring): one question, as before: "Mike is scoring (last active 2 min ago). Take over? Mike's phone will switch to view-only." **Take over** (after the name question, the first time) does it, and Mike's phone switches to view-only right away. A game from before v0.13 has no scorer: the banner says "Viewing · Nobody is scoring" and the question is "Nobody is scoring this game right now. Score it on this phone?".
- **When the scorer looks offline:** a warning first, **"Mike's phone is offline"**: "Mike's phone is offline (last seen 12 min ago). If you take over, any hands Mike enters while offline won't be saved." (**Continue** / Cancel), then a second question: "Take over scoring from Mike? Mike's phone will switch to view-only when it's back online, and show what didn't save." (**Take over** / Cancel).
- **On the old scorer's phone:** it switches to view-only right away and shows **"Nacho took over scoring."** If it was in the middle of something, it adds what wasn't saved and goes back to the score view: "The hand you were entering wasn't saved." (new hand), "The change you were making to that hand wasn't saved." (editing), "The payment you were entering wasn't saved.", or "Anything you hadn't finished on the Players screen wasn't saved."
- **Scoring offline:** the scorer's phone can keep scoring with no signal. If nobody takes over in the meantime, its changes are sent in order when it reconnects and sync normally.
- **No overwrites, ever:** every change to the game in progress must be exactly the next version of what the database has, and must come from the scorer the database has. So a change made on an out-of-date copy (for example by a phone that was offline while someone took over and scored) is refused instead of replacing newer hands.
- **Offline scorer after a take-over:** the scorer's phone keeps a note of its changes until the database confirms them. If it was offline and kept scoring after someone else took over, the database refuses those changes when it reconnects; the phone switches to view-only ("Nacho took over scoring.") and shows **"These 2 changes weren't saved"**: "Nacho took over scoring while this phone was offline, so these couldn't be saved. Ask Nacho to enter them again:" and one line per change with its details, e.g. `Hand 9: Nacho picked with Curran · Won, No Schneider · x2 · Dealer: Nicki · Commy −2, Nacho +8, …`, `Payment: Steph paid Nacho $1.00`, `Steph left`, `New player: Joe (JO)`; an edited hand starts with `Changed:`. Doubler and multiplier changes aren't listed. The list stays (even if the app is closed) until **OK, they've been re-entered** is tapped.
- **Security rules** (`firestore.rules`): every change to the game in progress must be exactly the next version of what the database has. Only the phone the database has as the scorer can change the game in progress (including **End game**). Any phone in the group can take over: a change that touches only the scorer (and the version), and makes this phone the scorer. With no game in progress, any phone can start one and becomes its scorer. **Auto-end:** any phone in the group may end a game that hasn't changed for 24 hours by the database's own clock; that change may only clear the game (not the scorer or last players). Only the scorer's phone can write "last seen", with the database's own time. Past games can still be added by any phone in the group (imports, auto-end, games started offline).


### 5.15 Who owes what (Phase 6d-2 part 2)
- Opened from the **Who owes what** button on the start screen, or the **Who owes what** tab on Past Games (next to **Games**).
- Adds up each player's **unpaid balance in every past game** (payments counted; games in the Trash left out), per person (matched by roster profile; guests included), with the **breakdown by game**, oldest first: **"Big P owes $7.50 total: $5.00 from Dec 4, $2.50 from Dec 11"**. Players who are owed money are listed too: **"Nacho is owed $3.75 total: $3.25 from Dec 4, $0.50 from Dec 11"**.
- Sections: **Owes** (most first), **Is owed** (most first), and **Even overall** (balances in different games that cancel out). A game that goes the other way from the total says so: "Big P owes $3.50 total: $5.50 from Dec 4, is owed $2.00 from Dec 11".
- Each game in a line is a button: tapping it opens **that game's payment form, filled in** (5.7): someone who owes pays the player owed the most in that game, the full amount they owe there; someone who is owed is paid by the player who owes the most there, as much as that player owes (up to what's owed). Everything can be changed before **Record payment**, and **Pay with Venmo** shows as usual (5.6).
- With nothing owed: "Everyone is settled up. 🎉"

### 5.16 Stats (Phase 6e)
- Opened from the **Stats** button on the start screen, or the **Stats** tab on Past Games (next to **Games** and **Who owes what**).
- **All time** / **This year (2026)** at the top (this year = games dated in the phone's current calendar year). The choice stays while moving between the Stats tab and a player's page.
- **What counts:**
  - Only **past games not in the Trash** (5.7). The game in progress never counts. A game restored from the Trash counts again. The Practice group is a separate group, so its games never mix with the real group's (5.13); its own Stats show only its own games.
  - Only **roster players**: **guests are left out** (5.11), by the roster as it is now, so a guest added to the roster counts at once with their old games. Archived players count. Players in old games with no profile aren't counted.
  - **Points are the real points from each hand, multiplier included.** **Payments don't count** (they're settling up, not playing): a player's "night" is their total from that game's hands, the same as the Past Games winner and loser (5.7).
  - **Hands played** = hands where they were Picker, Partner or Defender; sitting out doesn't count.
  - Points are shown **with dollars next to them**, e.g. "+22 (+$5.50)".
  - Every **percentage shows its count**, e.g. "62% (8 of 13)", so a 1-for-1 doesn't look like a superstar. Nothing to count = "none yet".
- **The Stats tab**, under "From 12 finished games. Roster players only: guests, payments and the game in progress aren't counted. Tap a name for their own page.", one card each:
  1. **Total score:** every player, most points first, with "31 hands in 4 games".
  2. **Biggest winning hands** and **Biggest losing hands:** the top 5 single hands across all players: who, points with dollars, the date and hand number, and the hand from their side: their role and the result, and the multiplier if more than x1, e.g. "Mar 10, 2026, hand 3 · Picked alone · won, Trickless · x2" or "Defender · bumped the picker, No Schneider".
  3. **Biggest winning nights** and **Biggest losing nights:** the top 5 game totals (winning = above 0, losing = below 0), with the date.
  4. **Best and worst night:** each player's highest and lowest game total, with dates (the same game for someone who played once).
  5. **Most times picked** (with how often they won), **Picking win rate** (how often the picker's team won when they picked, going alone included), **Most times partner** (with how often they won), **Partner win rate**.
  6. **Going alone:** times picked with no partner, and how often it won (only players who did).
  7. **Most times bumped:** times on the picker's team when it was bumped, with "2 as picker, 1 as partner".
  8. **Hands played**, with "in 4 games".
  9. **Trickless** and **No Schneider**, "dealt" (their team did it to the other side) and "suffered" (it was done to their team), ranked by dealt. A bumped Trickless hand is dealt by the defenders and suffered by the picker's team.
- **Ties:** the earlier game (then the earlier hand) comes first in the top-5 lists; leaderboards with the same number go by name; win rates with the same percentage put more tries first (8 of 10 above 4 of 5), and players who never tried aren't listed.
- **A player's page** (tap any name): name and nickname, the same All time / This year choice, and: Total score, Games played, Hands played, Best night, Worst night, Biggest winning hand, Biggest losing hand (with the hand details), Picked, Partner, Went alone (each with how often they won), Bumped (as picker / as partner), Trickless and No Schneider (dealt / suffered). **Back** returns to the Stats tab. With nothing in the period: "No hands in 2026 yet."
- **How it's worked out (no extra database reads):** every phone already has all past games (Past Games and "Who owes what" need them; a whole game, every hand in it, is one database read). The phone works out a small **summary for each game** once (each player's hands, points, picks, wins, bumps, Trickless and No Schneider counts, and their biggest hands that game) and keeps it while the app is open; a game is read again only if its hands or its players' profiles change. Stats add up those summaries. Nothing extra is saved in the database, so the security rules don't change.

---

## 6. Worked examples (these become the automated tests)

### 6.1 Scoring
7 players, seat order: 1 Commy (CO), 2 Nacho (NA), 3 Curran (CU), 4 Nicki (NI), 5 Steph (ST), 6 Other Steph (OS), 7 Big P (BP).

| # | Dealer | Sitting | Hand | Change | Totals after: CO / NA / CU / NI / ST / OS / BP |
|---|---|---|---|---|---|
| 1 | Commy | Commy, Big P | Nacho picks, Nicki partner, Win Normal, x1 | Nacho +2, Nicki +1, Curran/Steph/OS −1 | 0 / 2 / −1 / 1 / −1 / −1 / 0 |
| 2 | Nacho | Nacho, Commy | Curran picks, OS partner, **Bump** Normal, x1 | Curran −4, OS −2, Nicki/Steph/Big P +2 | 0 / 2 / −5 / 3 / 1 / −3 / 2 |
| 3 | Curran | Curran, Nacho | Commy picks, Nicki partner, Win **NS**, **x2** | Commy +8, Nicki +4, Steph/OS/Big P −4 | 8 / 2 / −5 / 7 / −3 / −7 / −2 |
| 4 | Nicki | Nicki, Curran | OS picks **alone**, Win Normal, x1 | OS +4, Commy/Nacho/Steph/Big P −1 | 7 / 1 / −5 / 7 / −4 / −3 / −3 |
| 5 | Steph | Steph, Nicki | Big P picks **alone**, **Bump** Normal, **x3** | Big P −24, OS/Commy/Nacho/Curran +6 | 13 / 7 / 1 / 7 / −4 / 3 / −27 |
| 6 | OS | OS, Steph | Nacho picks, Curran partner, Win **TL**, x1 | Nacho +6, Curran +3, Big P/Commy/Nicki −3 | 10 / 13 / 4 / 4 / −4 / 3 / −30 |
| $ | — | — | Big P pays Commy $2.00 | Big P +8, Commy −8 | 2 / 13 / 4 / 4 / −4 / 3 / −22 |
| 7 | Big P | Big P, OS | (next hand defaults) | — | — |

Checks for each row: the totals add up to 0. In money after the payment: Commy $0.50, Nacho $3.25, Curran $1.00, Nicki $1.00, Steph −$1.00, OS $0.75, Big P −$5.50.

**Edit test:** change hand 2 to "Win Normal" → Curran +2, OS +1, Nicki/Steph/Big P −1, and rows 2 through the end recalculate.

**More alone-loss tests:** alone, Bump NS, x1 → picker −16, each of the 4 defenders +4. Alone, Bump TL, x2 → picker −48, each defender +12.

### 6.2 Passing and doublers
1. No doublers scheduled. Hand 8, Commy deals, x1. Nobody picked: **tap the multiplier** → `Hand 8 · Dealer: Commy · x2 DOUBLER`. Tap again → `x3 TRIPLER`. **Press and hold, type 2** → `x2 DOUBLER`. Hand scored at x2 → hand 9 starts at x1 (no badge), dealer Nacho.
2. **Add 3 doublers** → `Doublers left: 3`, next hand x2, and blank x2 rows for hands 8, 9 and 10 below the last scored hand. Hand scored → `Doublers left: 2` (it filled row 8). Next hand: tap the multiplier → x3 (count stays at 2). Scored at x3 → `Doublers left: 1`. Next hand scored at x2 → `Doublers left: 0`, next hand x1, no blank rows.
3. With 1 doubler left, **+5** → `Doublers left: 6`.

### 6.3 Choosing the dealer
After the 6.1 example (Big P would deal hand 7), tap `Dealer: Big P` and pick **Nicki** → `Hand 7 · Dealer: Nicki`. Score next hand: Nicki has the D badge; **Curran and Nicki** sit (Steph, OS, Big P, Commy, Nacho play). After it's scored, hand 8 is dealt by **Steph** (Nicki and Steph sit), then OS, and so on. Picking Big P again before scoring is the same as no choice.

### 6.4 Leaving
Steph (seat 5) leaves without settling up; her score stays as it was and no payment row is added (a slim `Steph left` row notes it). 6 active players remain. Nicki (seat 4) deals → OS, Big P, Commy, Nacho, Curran play; only Nicki sits; Steph's column is grayed. Next dealer is **OS** (seat 6), because seat 5 is skipped. If Steph rejoins, she keeps her old score and is back in the rotation at seat 5.

---

## 7. Build plan

Each phase ends with something you can try on your phone.

| Phase | What gets built | Done when… |
|---|---|---|
| 0. Setup ✅ | GitHub account, project created, empty app live on GitHub Pages | You open the link on your phone and see "Hello Sheepshead" |
| 1. Scoring engine ✅ | The math in section 3 + automated tests from section 6 | All tests pass |
| 2. New game & players ✅ | Start screen, setup with nicknames, add/reorder players | You can set up a 7-player game |
| 3. Hand scoring view ✅ | Roles, P/★ buttons, result/bump/multiplier, validation, preview | You can score hands 1–6 from section 6.1 |
| 4. Score view ✅ | Grid, markers, colors, codes, status bar, edit rows | The grid matches section 6.1 exactly |
| 5. Money, payments, doublers, leaving ✅ | $ toggle, payments, Nobody picked (tap the multiplier), scheduled doublers, leave/rejoin | Sections 6.2 and 6.4 work |
| 6a. Install, offline, backup ✅ | Home-screen install (iPhone + Android), works offline, "New version available" message, backup export/import (5.9, 5.10) | Installed app opens with no internet; a backup exports and imports back |
| 6b-1. Shared database ✅ | Firebase Firestore with anonymous sign-in and offline support; create/join a group by invite link or code; live sync; security rules; Discard game; Group settings; Practice group; backup with the group's data (5.9, 5.13) | Two phones in the same group see each hand within a second or two |
| 6b-2. Scorer role ✅ | One scorer at a time per game; scorer name; view-only mode with hand details; **Take over scoring** with a confirmation; unsaved offline changes listed; security rules (5.14) | Only the scorer's phone can enter hands; another phone can take over |
| 6c. Profiles, ending games ✅ | Player roster with archive and Venmo username (5.11), picking players from it, converting existing games, End game with final totals, auto-end after 24 hours (also offline, and by any phone for a stale game), games started offline, Past Games screen (read-only, delete), new icon (5.1, 5.7, 5.10) | A finished game shows in Past Games |
| 6d-1. Bump celebration ✅ | Flash and shake, random spoken phrase or recorded clip from the group's shared list, Settings with the list, volume, boost and mute (5.8, 5.12) | Checking bump flashes and says (or plays) a random item |
| 6d-2 part 1. Celebration changes, fixes, guests ✅ | Celebration after Score on every phone, sound banner, group on/off switch (5.8); dealer triangle, payment buttons, scorer picker, "No games yet", join box (5.3, 5.6, 5.7, 5.13, 5.14); guests (5.11) | A bumped hand scored on one phone celebrates on another |
| 6d-2 part 2. Past payments, Who owes what, security ✅ | Payments on past games, Settled / still owed, "Who owes what" tab, member list and new invite links, Text me my invite link, no new groups, Trash for deleted games, README note (5.7, 5.13, 5.15) | A payment on a past game shows in "Who owes what" |
| 6e. Lifetime stats ✅ | Stats tab and button, All time / This year, top hands and nights, leaderboards, win rates with counts, a page per player; per-game summaries worked out on the phone (5.16) | Stats match a few games added up by hand |
| 7a. Venmo payouts ✅ | Pay with Venmo on the payment form: QR code, Open Venmo on this phone, Record payment; adding a missing Venmo username from the form; + Venmo and the @ in the roster (5.6, 5.11) | Scanning the QR code with another phone opens Venmo ready to pay the right person the right amount |

---

## 8. Ideas for later
- More stats (after 6e): times nobody picked, streaks, head-to-head (who wins most with whom as partner).
- Share a screenshot / image of the final scores to the group chat.

---

## 9. Open questions

None right now.

## 10. Decisions log
- Picker alone: +4 / +8 / +12 wins; −8 / −16 / −24 losses (×M). Confirmed.
- Nobody picked: same dealer, same hand; multiplier +1 per pass; current multiplier always visible. Entered by tapping the multiplier in the command box (press and hold to type any number, x1 or more); the separate "Nobody picked" and "Undo pass" buttons were removed in v0.9. After a hand is scored the multiplier resets to x2 if doublers remain, otherwise x1.
- Scheduled doublers: next Z hands start at x2, with a countdown; can add more any time. A passed scheduled doubler goes to x3, x4 …
- Role entry: P / ★ buttons per player, to be tried in Phase 3 (fallback: single/double tap). A third button, 🪑 Sitting, added in v0.10; press and hold stays as a backup.
- Leaving: no automatic settle-up; settling up is a separate manual payment. Column stays grayed; skipped in rotation; can rejoin with their existing score.
- Hands are never deleted, only edited. Payment rows can be edited or removed.
- Nicknames are defined along with the real name.
- Editing a past hand's dealer doesn't change later hands.
- Past games are view-only.
- Payments must be in $0.25 steps, so scores are always whole points.
- Nicknames: 1 to 4 letters or numbers, capitals, unique in the game; default = first two letters of the name (changed in v0.6 from exactly 2 letters). Names: up to 24 characters. At most 9 players at any time.
- Hand scoring view: "Make dealer" only moves the dealer marker; it doesn't recalculate who sits (changed in v0.9). Sitters are changed by hand. The next new hand still works out its dealer and sitters from the last hand's dealer. The score preview shows once the hand can be scored.
- Score view scrolling: the last scored row sits just above the command box; doublers still to come show as blank x2 rows below it (v0.9). v0.10: the row must be fully visible, bottom edge right at the top of the command box, scrolled after the rows are drawn; this also applies after editing an older hand (changed from scrolling to the edited row).
- Choosing the next dealer: tap `Dealer: …` in the command box and pick an active player; default sitters and the rotation follow from that dealer (v0.10). The choice is stored on the game until a hand is scored.
- Full names (not nicknames) in the command box and in left/rejoined rows (v0.10). Left/rejoined rows are thin, about half a hand row (v0.10).
- "Doublers" button renamed "Add doublers" (v0.9).
- Leaving: the settle-up reminder is only shown when the player's score isn't 0 (v0.9).
- Payment amount: starts at what the payer owes ($0 if not behind), with +$1, +$0.25, Full balance and Clear; replaces the $1/$2/$5 buttons (v0.9).
- The payment form only opens from the Payment button or a payment row, never by a swipe (v0.9).
- Starting a new game never deletes a game with scored hands; it's kept for Past Games.
- Payment rows in the score view show who paid whom and how much, e.g. `BP → CO $2.00`.
- Leaving and rejoining get a slim note row in the grid (changed in v0.8 from no row; made thinner in v0.10). Leaving is refused if fewer than 5 active players would remain.
- Multiplier badge: x2 DOUBLER, x3 TRIPLER, x4 QUADRUPLER, then x5, x6 …
- Score view: if 9 columns don't fit, the grid scrolls sideways with the hand number and code columns frozen.
- Editing a hand asks for confirmation only when someone's points would change. Editing an old hand lists the players who were at the table then.
- Phase 6 split into 6a (install, offline, backup), 6b (profiles, end game, auto-end, past games), 6c (lifetime stats), 6d (bump celebration with phrases); 7 is later ideas (v0.11).
- Auto-end: a current game with no activity for 24 hours ends automatically, moves to Past Games, and a short note shows the next time the app opens (v0.11).
- Bump sound: the phone's built-in voice (speech) for now. Editable "Bump phrases" list in Settings (add, edit, delete, test play); each bump says one at random. Included in backups (v0.11).
- Player profiles: a saved roster (name, nickname, later a Venmo username). Games are started by picking from the roster; players added on the spot are saved to it. Stats follow profiles (v0.11).
- Backup: one JSON file with all app data and a backup version number; importing replaces all current data after showing what's in the file and asking for confirmation; older backup versions are always upgraded on import (v0.11).
- Updates: a new version shows a "New version available — tap to update" bar instead of silently staying old (v0.11).
- Shared group (v0.12): all game data lives in one shared Firestore database for our group. Any phone in the group can view and score; history and stats are shared no matter whose phone was used.
- Joining (v0.12): a private invite link texted to the group (or its 12-character code typed in). No accounts or passwords: each phone signs in anonymously and joins with the link. The group's code is its ID and the key to it.
- One scorer at a time per game; anyone can "Take over scoring" with a confirmation (Phase 6b-2). Only one game in progress at a time for the group (v0.12).
- Practice group (v0.12): a separate group for testing (e.g. used from Safari), so test games never appear in real history or stats. Clearly marked with a purple PRACTICE tag and frame.
- Discard game (v0.12): throws away the game in progress without saving it, after a confirmation.
- Import (v0.12): adds a backup's games to the group, never deleting anything and never adding the same game twice (changed from replacing all data). Old phone-only games are offered once for copying into the group.
- Build plan (v0.12): 6b-1 shared database + invite + live sync; 6b-2 scorer role and take-over; 6c profiles + end game + auto-end + past games; 6d lifetime stats; 6e bump celebration; 7 later (Venmo QR payouts).
- Scorer role (v0.13): the game in progress records its scorer (phone ID, name, since, last active), kept next to the game rather than inside it. Only the scorer's phone can change the game, enforced by the security rules. Every other phone is view-only with a "Viewing · Mike is scoring" banner; tapping a hand shows its details.
- Take over scoring (v0.13): any phone, after a confirmation naming the scorer and when they were last active. The old scorer's phone switches to view-only at once and says what wasn't saved. Changes an offline scorer made after a take-over are listed with their details, kept until read, so they can be re-entered.
- View-only phones can't record payments (v0.13). Only the scorer can start a new game or discard while one is in progress; with no game in progress anyone can start one and becomes the scorer.
- Scorer name (v0.13): asked once per phone ("Who's scoring on this phone?"), remembered on the phone, changeable in Group settings. To be linked to player profiles in 6c.
- No overwrites (v0.14, bug fix): every change to the game in progress carries a version number and is refused unless it's exactly the next version of what the database has; the security rules check the scorer stored in the database, not the one in the change. Chosen instead of saving each hand as its own record: the same protection with a much smaller change, and it still lets the scorer score offline.
- Taking over needs a live connection (v0.14): it's a database transaction, and this phone only becomes the scorer once the database confirms it. Offline, the button is disabled with "You need a connection to take over scoring."
- Presence (v0.14): the scorer's phone checks in about every 30 seconds while online; not seen for over a minute = offline. Taking over from an offline scorer shows a warning ("any hands Mike enters while offline won't be saved") and a second confirmation. Taking over from an online scorer is unchanged.
- Player profiles (v0.15): one shared roster per group. Nicknames are unique in the roster, archived profiles included. Games point to profiles and always show the profile's current name, so renames reach past games. Profiles that played are archived, never deleted. Venmo username stored now for the later payouts phase.
- Converting old games (v0.15): players are matched to profiles by name (ignoring capitals and extra spaces); clashing nicknames get a number. A converted player's new profile gets an ID made from the name, so two phones converting at once make the same profiles instead of copies.
- "Who's scoring on this phone?" (v0.15): a pick from the roster instead of a typed name; a phone's typed name is linked to the profile with the same name.
- End game (v0.15): scorer only, with a confirmation, then final totals in points and dollars. It's on the start screen rather than the score view.
- Auto-end (v0.15): 24 hours with no activity. The scorer's phone uses its own record (works offline); any other phone uses the database's "last changed" time, which the security rules check with the database's clock. The game and its move to Past Games happen together or not at all, so a refused end never leaves a stray copy in Past Games.
- Games started offline (v0.15): kept on the phone until it's back online, then they become the group's game only if there's none; otherwise (or if ended first) they go straight to Past Games, labeled "Started offline". Chosen so an offline game can never replace or be lost to a game started on another phone.
- Past Games winner and loser (v0.15): counted from hands only, so mid-night settling up with payments doesn't change who won. Final totals after End game include payments (what's still owed).
- Icon (v0.15): a fluffy white sheep with a tilted gold crown, replacing the sheep on a playing card.
- Bump celebration (v0.16, Phase 6d-1, moved ahead of lifetime stats): a full-screen flash and shake plus a random item from a **shared** list of spoken phrases and recorded clips. Changed from a phone's-voice-only phrase list (v0.11). Only the scorer's phone plays it; not replayed within 5 seconds.
- Bump phrases (v0.16): `{picker}` and `{partner}` are filled in with that hand's names; phrases naming the partner are skipped when the picker went alone. The group starts with four phrases; the last item can't be deleted.
- Recorded clips (v0.16): up to 10 seconds, stored right in the database as text (no Cloud Storage), squeezed to telephone quality (µ-law, 11,025 samples a second, about 110 KB for 10 seconds). Recorded from the microphone's raw sound rather than the phone's own recorder, so iPhone and Android clips play on both. Played as an ordinary sound file, so the slider and boost work on iPhones too.
- Celebration volume (v0.16): volume slider, Obnoxious boost (clips only, louder with distortion) and mute are per phone, not shared and not in backups (changed from a mute setting in backups). The app can't go louder than the phone's own volume and says so.
- Microphone (v0.16): asked for only when someone taps Record, after a plain-English explanation.
- Settings (v0.16): a Settings button on the start screen; for now it holds the bump celebration.
- Bump celebration trigger (v0.17): plays after a bumped hand is saved with Score, on every phone with the game open (scorer and viewers), each with its own random item and volume settings; only for one newly scored hand arriving live (never for edits, opening a game, a phone catching up, the app in the background or just back). Changed from "when the Bump box is checked, scorer's phone only" (v0.16). The 5-second rule went with it.
- Sound banner (v0.17): viewers' phones show "Tap to turn on sounds 🔊" until the first tap, because phones block sound until a page is tapped. Shown again each time the app is opened (the phone forgets the tap when the app closes).
- Group-wide Bump celebration switch (v0.17): stored on the group's record; any phone can change it; separate from each phone's mute.
- Dealer marker (v0.17): a small gold triangle in the dealer cell's bottom-right corner, replacing the superscript `d`.
- Payment form buttons (v0.17): name plus score in dollars whatever the Points / $ toggle; players unlikely to pay (ahead) or be paid (behind) are grayed but still selectable; exactly 0 is normal.
- "Who's scoring on this phone?" (v0.17): the game's players first, with Other players… for the rest.
- Loading (v0.17): the start screen and Past Games stop saying "Loading…" after 2 seconds; Past Games says "No games yet".
- Join box (v0.17): capitals and dashes typed automatically; pasted links left alone.
- Guests (v0.17): a profile marked "guest" (in the roster collection, so nicknames stay unique), chosen in the full profile form that every brand-new player gets (name, nickname, optional Venmo). Hidden from pickers and "Same as last game", left out of lifetime stats, kept in history and "Who owes what"; Add to roster keeps the same profile and its history.
- Build plan (v0.17): Phase 6d-2 became celebration changes, fixes, guests, payments on past games, "Who owes what" and security, in two parts; lifetime stats moved to 6e.
- Payments on past games (v0.18): stored in the game's own entries with the day recorded, so backups, imports and "Settled" just work. Any phone in the group, not just the scorer. A database transaction (needs a connection) so two phones recording at once both count. Hands and the game's own payments stay locked.
- "Who owes what" (v0.18): per person by roster profile (guests included), across past games not in the Trash, payments counted; owes and owed both listed; tapping a game opens its payment form filled in with the most likely payment.
- Trash (v0.18): Delete marks the game with the database's time instead of removing it; Restore clears it; the rules only allow a real delete 30 days later, done by the next phone that opens the group. Protects against mis-taps and pranks, since the repository is public.
- Member list and invites (v0.18): the old invite code is the group's ID, so "make a new link" needs a member list to mean anything. Phones add themselves with a working code; existing phones register with the group's ID until the first new link. Deploy the app first, then publish the rules, so phones register before the rules require it.
- No new groups (v0.18): the database refuses creating groups, because the repository (and so the database's address) is public. Turned back on briefly with a rules change; the Create button needs `?create` in the address.
- Restricting the web API key to the GitHub Pages address in the Google Cloud console (v0.18): recommended in FIREBASE.md; it isn't a secret, but this stops other sites from using it.
- Venmo payouts (v0.19, Phase 7a): a QR code of a `venmo.com/USERNAME?txn=pay&amount=…&note=…` link, scanned by the payer's own phone camera, rather than anything that talks to Venmo: Venmo has no way for an app like this to send or check payments, so the app never knows if one went through, and **Record payment** stays a separate tap. The note is "Sheepshead" and the game's date. Only shown once payer, person paid and amount are chosen; not when editing a recorded payment.
- Adding a missing Venmo username from the payment form (v0.19): opens the person's profile form on the payment form instead of going to the Roster screen, so the names and amount already chosen aren't lost.
- QR code library (v0.19): `qrcode.react`: widely used, made for React, no other add-ons, works offline, draws an SVG (sharp at any size). Shown black on white with a white border, so phone cameras read it in a dim room.
- Lifetime stats (v0.20, Phase 6e): hands only (payments are settling up), multiplier included; past games not in the Trash; roster players only, guests left out by the roster as it is now (so a guest added to the roster counts at once, and nothing needs recalculating); archived players count. "This year" = the phone's calendar year. Every percentage shows its count.
- Stats summaries kept on the phone, not saved in the database (v0.20): the plan was to save a small summary per game when it ends (and for old games) so Stats wouldn't use up the free daily database reads. But every phone already downloads all past games for Past Games and "Who owes what", and the database counts a whole game as one read, so saved summaries would add writes and a rules change without saving any reads. Instead each game's summary is worked out once on the phone and kept until that game changes. If the group ever has so many games that downloading them all is a problem, saved summaries are the way to go then.
