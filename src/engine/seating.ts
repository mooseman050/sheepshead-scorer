// Dealer and who sits out (SPEC 3.1, 3.2, 3.10).
import type { Game, HandEntry, Player, PlayerId, Role } from './types'

/** Players in each hand. */
export const PLAYERS_PER_HAND = 5

export function activePlayers(players: Player[]): Player[] {
  return players.filter((p) => p.active)
}

/** Seat position (0-based) of a player in the current seat order, or -1. */
function seatIndex(players: Player[], id: PlayerId): number {
  return players.findIndex((p) => p.id === id)
}

/**
 * The next active player clockwise after `dealerId` (next seat number, wrapping).
 * Players who have left are skipped. Works even if the dealer has left.
 */
export function nextDealer(players: Player[], dealerId: PlayerId): PlayerId {
  const start = seatIndex(players, dealerId)
  for (let step = 1; step <= players.length; step++) {
    const p = players[(start + step) % players.length]
    if (p.active) return p.id
  }
  throw new Error('No active players')
}

/** The first active seat. The first hand's dealer defaults to seat 1 (SPEC 5.2). */
export function firstDealer(players: Player[]): PlayerId {
  const p = players.find((pl) => pl.active)
  if (!p) throw new Error('No active players')
  return p.id
}

/** The most recent hand in the game, if any. */
export function lastHand(game: Game): HandEntry | undefined {
  for (let i = game.entries.length - 1; i >= 0; i--) {
    const e = game.entries[i]
    if (e.kind === 'hand') return e
  }
  return undefined
}

/** Who deals next by the usual rotation: the next active seat after the last hand's dealer. */
export function rotationDealer(game: Game): PlayerId {
  const last = lastHand(game)
  return last ? nextDealer(game.players, last.dealerId) : firstDealer(game.players)
}

/**
 * Who deals the hand being played now: the player the scorekeeper chose in the
 * score view (if they're still in the game), otherwise the usual rotation.
 */
export function currentDealer(game: Game): PlayerId {
  const chosen = game.players.find((p) => p.id === game.nextDealerId)
  return chosen?.active ? chosen.id : rotationDealer(game)
}

/** The number of the hand being played now (passes don't change it). */
export function currentHandNumber(game: Game): number {
  return game.entries.filter((e) => e.kind === 'hand').length + 1
}

/**
 * The players who play by default: the 5 active seats after the dealer, wrapping
 * around (SPEC 3.2). With exactly 5 active players, that includes the dealer.
 * Returned in play order, starting just after the dealer.
 */
export function defaultPlayingIds(players: Player[], dealerId: PlayerId): PlayerId[] {
  const start = seatIndex(players, dealerId)
  const playing: PlayerId[] = []
  for (let step = 1; step <= players.length && playing.length < PLAYERS_PER_HAND; step++) {
    const p = players[(start + step) % players.length]
    if (p.active) playing.push(p.id)
  }
  return playing
}

/** Default roles: the 5 players after the dealer are Defenders, everyone else Sitting. */
export function defaultRoles(players: Player[], dealerId: PlayerId): Record<PlayerId, Role> {
  const playing = new Set(defaultPlayingIds(players, dealerId))
  const roles: Record<PlayerId, Role> = {}
  for (const p of players) roles[p.id] = playing.has(p.id) ? 'defender' : 'sitting'
  return roles
}
