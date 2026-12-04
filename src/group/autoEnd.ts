// Auto-end (SPEC 5.1): a game with no activity for 24 hours ends by itself
// and moves to Past Games. Plain functions, no database, so they're easy to test.
//
// - The scorer's phone uses the time of the game's last change on the phone
//   itself, so it works offline: a game not touched for 24 hours is ended
//   when the app opens, and sent to the group as a finished game.
// - If the scorer's phone is gone (e.g. its battery died), any phone in the
//   group may end a stale game. The security rules check the 24 hours with
//   the database's own clock, so only the database's "last changed" time counts.
import { formatDate } from '../format'
import type { Game } from '../engine'
import { AUTO_END_AFTER_MS } from './scorer'
import type { GroupState } from './types'

export { AUTO_END_AFTER_MS }

/** When the game in progress last changed (or someone took over), or null if unknown. */
export function lastActivity(state: GroupState): number | null {
  const times = [state.updatedAt, state.scorer?.lastActive, state.scorer?.since].filter(
    (t): t is number => typeof t === 'number',
  )
  return times.length > 0 ? Math.max(...times) : null
}

/** True if the scorer's phone should end its game: 24 hours with no activity, by this phone's records. */
export function staleForScorer(state: GroupState, now: number): boolean {
  const last = lastActivity(state)
  return !!state.game && last !== null && now - last >= AUTO_END_AFTER_MS
}

/**
 * True if any phone in the group may end the game: the database's own
 * "last changed" time is 24 hours old (what the security rules check).
 */
export function staleForAnyone(state: GroupState, now: number): boolean {
  return !!state.game && typeof state.updatedAt === 'number' && now - state.updatedAt >= AUTO_END_AFTER_MS
}

/** The note shown when a game was ended automatically. */
export function autoEndNote(game: Game): string {
  return `Your game from ${formatDate(game.date)} was ended automatically after 24 hours with no activity, and moved to Past Games.`
}
