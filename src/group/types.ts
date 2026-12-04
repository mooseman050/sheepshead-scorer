// The shapes of a group's shared data, and the "backend": the part that talks
// to the online database. The real backend is Firebase Firestore
// (firebaseBackend.ts); tests use a pretend one that lives in memory
// (memoryBackend.ts). Screens never talk to the database directly.
import type { Game, Player } from '../engine'
import type { Scorer } from './scorer'

/** The group's own record: its name, and whether it's a Practice group. */
export interface GroupInfo {
  name: string
  /** Practice groups are for testing: their games never count in real history or stats. */
  practice: boolean
}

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
}

/** When the scorer's phone was last seen online (SPEC 5.14). */
export interface Presence {
  /** The phone that checked in (it only counts if it's still the scorer). */
  uid: string
  /** The database's clock when it last checked in (milliseconds since 1970). */
  lastSeen: number
}

/** A finished (or replaced, or imported) game, with its ID in the database. */
export interface PastGame {
  id: string
  game: Game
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
}

export interface GroupWatcher {
  info: (info: GroupInfo | null) => void
  state: (state: GroupState, sync: SyncStatus) => void
  /** When the scorer's phone was last seen online. */
  presence?: (presence: Presence | null) => void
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
  renameGroup(id: string, name: string): Promise<void>
  listPastGames(id: string): Promise<PastGame[]>
  /** `scorer` = this phone, which becomes the scorer if the import sets the game in progress. */
  applyImport(id: string, plan: ImportPlan, scorer: Scorer | null, rev: number): Promise<void>
}
