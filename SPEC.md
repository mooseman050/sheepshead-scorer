# Sheepshead Scorer — Spec Sheet

**Version:** 0.11 · Dec 4, 2026
**Status:** Phases 0–5 and 6a done (v0.9 and v0.10 = changes after testing Phase 5). Next: 6b. This file is the source of truth for the app.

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

- **One scorekeeper** enters hands on one phone (v1). Live read-only viewing for everyone else comes later (Phase 7).
- **Goals:** accurate math; fast entry with a drink in one hand; forgiving (easy to fix mistakes); clean enough to show off as a portfolio project.
- **Not in v1:** playing cards in the app, leasters, cracking/knocking/blitzing, App Store / Play Store, more than one person editing.

---

## 2. Platform and technology

| Decision | Choice | Why |
|---|---|---|
| App type | Web app installable to the home screen (a "PWA") | Works on iPhone and Android, no app stores, free to host, works offline |
| Code | React + TypeScript, built with Vite | Mainstream, employer-recognizable, well supported by Claude Code |
| Tests | Vitest automated tests for all scoring math | Proves the math is right; good portfolio practice |
| Hosting | GitHub Pages (free) | Code and app live in one place |
| Data storage | On the scorekeeper's phone (browser storage / IndexedDB) | No accounts or servers needed for v1 |
| Backup | Export / import one backup file with all app data (5.9) | Guards against lost browser data (see note) |

**Storage note:** a web app's saved data lives in that phone's browser. Clearing browser data deletes it, and iPhones can clear data for sites that aren't added to the home screen. The app should be installed to the home screen and offer a backup export.

**Built for later live viewing:** all data is stored as a simple list of entries (section 4), so it can later be published to a small online database that friends view by link (Phase 7).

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

- **Game:** date, list of players in seat order, list of entries, **passes on the current hand** (how much the current multiplier was raised above its starting value), **scheduled doublers left**, and the **chosen next dealer** (only when the scorekeeper picked someone other than the usual next dealer; cleared when a hand is scored).
- **Player:** name, nickname (1–4 letters or numbers), active or left.
- **Entry:** a **Hand**, a **Payment**, or a **Leave/Rejoin** marker.
  - Hand: hand number, dealer, each player's role (Picker / Partner / Defender / Sitting), result (Normal / NS / TL), bump (yes/no), multiplier, number of passes before it was played.
  - Payment: who paid, who received, amount.
- **Scores are never stored.** They're always calculated by adding up the entries in order. Editing any earlier hand automatically corrects every row after it.
- **Hands are never deleted**, only edited.

---

## 5. Screens

### 5.1 Start screen
- **New Game**, **Continue Game** (if one is in progress), **Past Games**.
- Starting a new game asks for confirmation if a game is in progress. If that game has any scored hands, it's kept for Past Games rather than deleted.
- The game in progress is saved on the phone after every change.
- **Backup** section: **Export backup** (with "Last backup: 3 days ago" or "Never" under it) and **Import backup**. See 5.9.
- **Auto-end (Phase 6b):** if the current game has had no activity for 24 hours (nothing added or changed), it ends automatically and moves to Past Games. The next time the app opens it shows a short note, e.g. "Your game from Fri, Dec 4 ended automatically and was moved to Past Games."

### 5.2 New game setup
- Everyone starts at 0.
- Asks: "Use players from the last game?" → if yes, those names and nicknames load in their last seat order.
- Add more players (name + nickname; nickname defaults to the first two letters of the name and must be unique in the game); remove players; set seat order.
  - Nicknames are 1 to 4 letters or numbers (e.g. `CO`, `BIGP`, `J`, `ST2`), shown in capitals. Names are up to 24 characters.
  - Seat order is changed by dragging a row's ☰ handle, or with ▲ ▼ buttons as a backup.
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
| superscript `d` | Dealer |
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
- **Points / $** toggle, **Payment**, **Players**, **Home**. *(Menu with end game, backup and settings comes in Phase 6.)*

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
- **Bump checkbox:** tap to check, tap to uncheck. Checking it plays the bump celebration (5.8). Until Phase 6, it's a quick shake.
- **Multiplier button:** shows the current multiplier (e.g. `x2`); each tap adds one. Press and hold → number pad to type any value (also the way to go back down). It starts at the multiplier shown in the score view's command box. There is no "Nobody picked" button here: passes are entered by tapping the multiplier in the command box (3.6).

**Score preview:** before saving, show each player's +/− for this hand next to their name, so mistakes are caught before they're saved. It updates with every change, and appears once the hand can be scored (one Picker, 5 players in); before that the numbers wouldn't mean anything.

**Cancel** goes back without saving. **Score button** is enabled only when:
- exactly 5 players are not Sitting, **and**
- exactly 1 Picker is chosen (Partner optional).

If disabled, it says why (e.g., "Pick a picker", "6 players are in — mark one as sitting").

After scoring → passes reset to 0; if doublers were left, the count goes down by 1; return to the score view with the new row at the bottom.

### 5.5 Players view
- **Add a player** any time; they go to the last seat and start at 0. A game can't have more than 9 players.
- **Edit** a player's name or nickname.
- **Reorder seats** by drag and drop at any time. Past hands are unchanged; future dealer rotation follows the new order.
- **Leave game** (tap ✎ on the player): asks for confirmation, then marks the player as left (3.10). It does **not** record any payment; settling up is done separately with the **Payment** button. Not allowed if fewer than 5 active players would remain; the reason is shown. The confirmation says their score stays as it is; the reminder to settle up with the **Payment** button only appears if their score isn't 0.
- **Rejoin:** puts a player who left back in the rotation with their existing score.

### 5.6 Payment form
From player → To player → amount in dollars. Shows the point change before saving. Every player is listed, including those who left. When editing a payment, it can also be removed.
- The amount **starts at what the payer owes**: their negative total in dollars, or $0 if they're not behind. (When editing a payment, what they owed before that payment.)
- **+$1** and **+$0.25** add that much on every tap. **Full balance** sets the amount to the payer's full amount owed. **Clear** sets it to $0. The amount can also be typed.

### 5.7 Past games
Games land here when they're ended (an **End game** button, Phase 6b), replaced by a new game, or auto-ended after 24 hours with no activity (5.1).
List of saved games by date with final totals. Opening one shows its score view **read-only** (no editing). Delete a whole past game with confirmation.

### 5.8 Bump celebration
When the bump box is checked: a big shake/flash animation plus a spoken phrase. Settings has a **mute** switch. Note: iPhones in silent mode may mute web sounds.
- **Sound:** for now, the phone's built-in voice (speech) says the phrase; no recorded clips.
- **Bump phrases:** an editable list in Settings (5.12): add, edit, delete, and a ▶ button to test-play each one. Each bump says one phrase at random. Starts with one phrase: "Damn! You suck at this game!"
- The phrase list is included in backups (5.9).

### 5.9 Backup and restore
Reached from the start screen.
- **Export backup** saves **all** app data as one file: the current game, past games, the last players, and anything added later (roster, settings, bump phrases). The file is named like `sheepshead-backup-2026-12-04.json`. On phones it opens the **share sheet**, so it can be saved to Files or sent to yourself; where sharing a file isn't possible it downloads instead.
- **Last backup:** shown under the button as "Last backup: today / yesterday / 3 days ago" or "Never". It counts a backup as made when the share sheet or download finished (not when cancelled).
- **Import backup** picks a backup file and shows what's in it, e.g. "1 game in progress (Fri, Dec 4 · 7 players · hand 12), 2 past games. Backup saved Fri, Dec 4." It asks for confirmation, then **replaces** all current data with the backup. A file that isn't a backup, is damaged, or is from a newer version of the app is refused with a plain message and nothing changes.
- **File format:** a JSON text file with `app: "sheepshead-scorer"`, a **backup version number** (starts at 1), when it was saved, and the data. Each future change to the format raises the version, and the app keeps the code to upgrade every older version, so old backups can always be imported.

### 5.10 Install, offline and updates
- **Install:** the app can be added to the home screen on iPhone (Safari → Share → Add to Home Screen) and Android (Chrome → Install app / Add to Home screen). It opens full screen, portrait, with no browser bars, named "Sheepshead Scorer" (short name "Sheepshead" under the icon), with its own icon (a sheep on a playing card) and dark colors matching the app.
- **Offline:** once the app has been opened once with internet, it opens and works fully with no internet.
- **Updates:** when a new version is published, the app downloads it in the background and shows a small **"New version available — tap to update"** bar. Tapping it switches to the new version right away; it never silently stays on the old one. The game in progress is kept.

### 5.11 Player roster (Phase 6b)
- A saved list of players: **name**, **nickname**, and later a **Venmo username** (section 8).
- A new game is started by **picking players from the roster** (seat order can still be changed). People added on the spot are saved to the roster.
- Stats (Phase 6c) follow the roster profile, so a player keeps their history across games even if seats change.
- The roster is included in backups (5.9).

### 5.12 Settings (Phase 6d)
- Bump sound **mute** switch.
- **Bump phrases** list (5.8).
- Settings are included in backups (5.9).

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
| 6b. Profiles, ending games | Player roster (5.11), End game, auto-end after 24 hours, Past Games screen (read-only) | A finished game shows in Past Games |
| 6c. Lifetime stats | Stats across games, per roster profile | Stats match a few games added up by hand |
| 6d. Bump celebration | Animation, spoken bump phrases, Settings with mute and phrase list (5.8, 5.12) | Checking bump says a random phrase |
| 7. Later ideas | Live read-only view for friends, Venmo payouts, other ideas from section 8 | — |

---

## 8. Ideas for later
- **Live view:** the scorekeeper's phone publishes the game; friends open a link and see the score view (read-only). Needs a small free online database (e.g., Firebase or Supabase).
- **Lifetime stats** across nights: total winnings, hands picked, pick win %, times bumped, times nobody picked, biggest night.
- Share a screenshot / image of the final scores to the group chat.
- Record your own voice clips for the bump sound.
- **Venmo payouts:** each roster profile gets a Venmo username. The payment window shows a **QR code** that the payer scans with their own phone; it opens their Venmo app ready to pay the right person the right amount, using a link like `venmo.com/USERNAME?txn=pay&amount=2.00&note=Sheepshead`.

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
