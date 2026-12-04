// The shapes of a group's shared data, and the "backend": the part that talks
// to the online database. The real backend is Firebase Firestore
// (firebaseBackend.ts); tests use a pretend one that lives in memory
// (memoryBackend.ts). Screens never talk to the database directly.
import type { CelebrationItem } from '../celebration/items'
import type { Game, Player, Profile } from '../engine'
import type { Scorer } from './scorer'

/** The group's own record: its name, and whether it's a Practice group. */
export interface GroupInfo {
  name: string
  /** Practice groups are for testing: their games never count in real history or stats. */
  practice: boolean
  /**
   * The group's "Bump celebration" switch (SPEC 5.8): off = no flash and no
   * sound on any phone. Missing = on.
   */
  bumpCelebration?: boolean
  /**
   * True once someone made a new invite link (SPEC 5.13): from then on the
   * group's own ID no longer works as an invite code. Missing = false.
   */
  inviteChanged?: boolean
}

/** What an invite code leads to (SPEC 5.13). */
export type InviteLookup =
  | { kind: 'found'; groupId: string; info: GroupInfo }
  /** The code was the group's old invite, replaced by a new link. */
  | { kind: 'replaced' }
  | { kind: 'none' }

/**
 * Whether this phone is on the group's member list, which the database
 * checks before letting it in (SPEC 5.13):
 * - member: yes (or it just added itself);
 * - locked: no, and it can't add itself, because the invite it joined with
 *   was replaced by a new link: it needs the new link;
 * - unknown: couldn't tell (offline, or the old security rules): carry on
 *   and try again next time.
 */
export type MemberStatus = 'member' | 'locked' | 'unknown'

/** What the group is doing now: the one game in progress, who's scoring it, and the last game's players. */
export interface GroupState {
  game: Game | null
  lastPlayers: Player[] | null
  /** Who is scoring the game in progress (SPEC 5.14). Null = nobody (e.g. a game from before scorers). */
  scorer: Scorer | null
  /**
   * The version number of this record: every change must be exactly one more
   * than what the database has, so a change made on an out-of-date copy (for
   * example from a phone that was offline) is refused instead of overwriting.
   * 0 = never saved.
   */
  rev: number
  /**
   * The database's clock when this record last changed (milliseconds since
   * 1970), or null/missing if unknown. Used for auto-end (SPEC 5.1).
   */
  updatedAt?: number | null
}

/** When the scorer's phone was last seen online (SPEC 5.14). */
export interface Presence {
  /** The phone that checked in (it only counts if it's still the scorer). */
  uid: string
  /** The database's clock when it last checked in (milliseconds since 1970). */
  lastSeen: number
}

/**
 * How a game got to Past Games: ended with End game, ended automatically
 * after 24 hours, replaced by a new game, imported from a backup, or started
 * offline while another phone started a different game (SPEC 5.7).
 */
export type PastSource = 'ended' | 'auto-ended' | 'replaced' | 'imported' | 'started-offline'

/** A finished (or replaced, or imported) game, with its ID in the database. */
export interface PastGame {
  id: string
  game: Game
  /** How it got there (missing for games saved before Phase 6c). */
  source?: PastSource
  /** When it was saved to Past Games (the database's clock, milliseconds), if known. */
  savedAt?: number | null
  /**
   * When it was deleted (moved to the Trash, SPEC 5.7), by the database's
   * clock, or null/missing if it isn't in the Trash. It's deleted for good
   * 30 days later.
   */
  deletedAt?: number | null
}

/**
 * Whether this phone's copy matches the database:
 * - synced: live and up to date
 * - pending: changes made on this phone are waiting to be sent (no signal)
 * - offline: showing the last copy saved on this phone; can't reach the database
 */
export type SyncStatus = 'synced' | 'pending' | 'offline'

/** What an import adds to the group (see planImport in actions.ts). */
export interface ImportPlan {
  /** Becomes the group's game in progress (only when the group has none). */
  setGame: Game | null
  /** Becomes the group's "last players" (only when the group has none). */
  setLastPlayers: Player[] | null
  /** Added to the group's past games. */
  addPast: PastGame[]
  /** True when the backup's game in progress went to past games, because the group already has one. */
  currentToPast: boolean
  /** Games in the backup that the group already has (skipped). */
  alreadyThere: number
  /** Roster profiles added (ones the group doesn't have yet). */
  addProfiles?: Profile[]
  /** Bump celebration phrases and clips added (ones the group doesn't have yet). */
  addCelebrations?: CelebrationItem[]
}

export interface GroupWatcher {
  info: (info: GroupInfo | null) => void
  /** `connected` = this phone can reach the database right now (changes may still be on their way). */
  state: (state: GroupState, sync: SyncStatus, connected?: boolean) => void
  /** When the scorer's phone was last seen online. */
  presence?: (presence: Presence | null) => void
  /** The roster; `synced` = straight from the database (not only the copy on the phone). */
  roster?: (profiles: Profile[], synced: boolean) => void
  /** The bump celebration list (SPEC 5.8); `synced` = straight from the database. */
  celebrations?: (items: CelebrationItem[], synced: boolean) => void
  /** Past games, Trash included (SPEC 5.7); `synced` = straight from the database. */
  past?: (past: PastGame[], synced: boolean) => void
  /** The group's current invite code (SPEC 5.13): its ID until someone makes a new link. */
  invite?: (code: string | null) => void
  error: (error: unknown) => void
}

/**
 * Talking to the shared database. Changes ("writes") show on this phone right
 * away; the promise finishes when the database has them, which may be much
 * later with no signal, so screens don't wait for it.
 */
export interface GroupBackend {
  /**
   * Signs this phone in (anonymously: no account or password) and gives its ID,
   * which marks it as the scorer. Needs internet the very first time.
   */
  signIn(): Promise<string>
  createGroup(id: string, info: GroupInfo): Promise<void>
  /** The group's record, or null if there's no group with that ID. Needs internet unless seen before. */
  getGroupInfo(id: string): Promise<GroupInfo | null>
  /** Live updates of the group. Returns a function that stops them. */
  watchGroup(id: string, watcher: GroupWatcher): () => void
  /**
   * Saves the game in progress (and remembers its players for the next game).
   * Only the scorer's phone may, and `rev` must be one more than the
   * database's version (the database refuses anything else). Works offline:
   * the change is sent when the phone is back online.
   */
  saveGame(id: string, game: Game, scorer: Scorer, rev: number): Promise<void>
  /** Starts a new game, with this phone as its scorer. `keep` = the old game, moved to past games (or null). */
  startGame(id: string, fresh: Game, keep: PastGame | null, scorer: Scorer, rev: number): Promise<void>
  /**
   * Take over scoring, as one database transaction: it needs a live
   * connection, and only goes through if `expectedUid` (the scorer this phone
   * showed, or null for nobody) is still the scorer. Fails with code
   * "unavailable" when offline and "scorer-changed" if someone else took over first.
   */
  takeOver(id: string, scorer: Scorer, expectedUid: string | null): Promise<void>
  /** The scorer's phone checks in ("last seen"), about every 30 seconds while online. */
  beat(id: string, uid: string): Promise<void>
  /** Throws the game in progress away without saving it anywhere. */
  discardGame(id: string, rev: number): Promise<void>
  /**
   * Ends the game in progress: `past` goes to Past Games and the group has no
   * game in progress, both together or neither. The scorer may do it any
   * time; any other phone only when nothing changed for 24 hours (auto-end).
   * `rev` must be the next version, as for every change.
   */
  endGame(id: string, past: PastGame, rev: number): Promise<void>
  /** Adds a game straight to Past Games, without touching the game in progress (e.g. one started offline). */
  addPastGame(id: string, past: PastGame): Promise<void>
  /** Replaces a past game's contents, keeping its ID, source and date saved (converting to profiles). */
  updatePastGame(id: string, pastId: string, game: Game): Promise<void>
  /**
   * Changes a past game, as one database transaction (needs a connection):
   * `change` gets the game as the database has it right now, so two phones
   * recording payments at once never lose one. Used for payments on past games.
   */
  changePastGame(id: string, pastId: string, change: (game: Game) => Game): Promise<void>
  /** Moves a past game to the Trash (deleted, but kept 30 days), or back out of it (`trashed` false). */
  trashPastGame(id: string, pastId: string, trashed: boolean): Promise<void>
  /** Deletes a past game for good (the database only allows it 30 days after it went to the Trash). */
  deletePastGame(id: string, pastId: string): Promise<void>
  /** What an invite code leads to. Needs internet. */
  lookupInvite(code: string): Promise<InviteLookup>
  /** Adds this phone to the group's member list, using the invite code it joined with. Needs internet. */
  joinGroup(id: string, code: string): Promise<void>
  /**
   * Makes sure this phone is on the member list. Phones that joined before
   * the list existed add themselves with the group's ID, which works until
   * someone makes a new invite link.
   */
  ensureMember(id: string): Promise<MemberStatus>
  /**
   * Makes a new invite link: a new code that works from now on, and the old
   * link and code stop working for joining. Phones already in the group
   * aren't affected. Needs a connection. Gives the new code.
   */
  newInvite(id: string): Promise<string>
  /** Takes this phone off the member list (Leave this group on this phone). */
  leaveGroup(id: string): Promise<void>
  /** Adds or changes a roster profile. */
  saveProfile(id: string, profile: Profile): Promise<void>
  /** Deletes a roster profile (only offered for people who never played). */
  deleteProfile(id: string, profileId: string): Promise<void>
  /** Adds or changes a bump celebration phrase or clip (any phone in the group). */
  saveCelebration(id: string, item: CelebrationItem): Promise<void>
  deleteCelebration(id: string, itemId: string): Promise<void>
  renameGroup(id: string, name: string): Promise<void>
  /** Turns the bump celebration on or off for the whole group (any phone in the group). */
  setBumpCelebration(id: string, on: boolean): Promise<void>
  listPastGames(id: string): Promise<PastGame[]>
  /** `scorer` = this phone, which becomes the scorer if the import sets the game in progress. */
  applyImport(id: string, plan: ImportPlan, scorer: Scorer | null, rev: number): Promise<void>
}
