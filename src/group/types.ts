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
   * Only the scorer's phone may (the database refuses anyone else).
   */
  saveGame(id: string, game: Game, scorer: Scorer): Promise<void>
  /** Starts a new game, with this phone as its scorer. `keep` = the old game, moved to past games (or null). */
  startGame(id: string, fresh: Game, keep: PastGame | null, scorer: Scorer): Promise<void>
  /** Take over scoring: changes only who's scoring. Any phone in the group may. */
  setScorer(id: string, scorer: Scorer): Promise<void>
  /** Throws the game in progress away without saving it anywhere. */
  discardGame(id: string): Promise<void>
  renameGroup(id: string, name: string): Promise<void>
  listPastGames(id: string): Promise<PastGame[]>
  /** `scorer` = this phone, which becomes the scorer if the import sets the game in progress. */
  applyImport(id: string, plan: ImportPlan, scorer: Scorer | null): Promise<void>
}
