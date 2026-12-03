// Game actions: new game, passes and doublers, scoring a hand, payments,
// leaving and rejoining, editing (SPEC 3.6, 3.7, 3.9, 3.10, section 4).
//
// Every action returns a NEW game and leaves the old one unchanged. If an action
// isn't allowed, it throws an Error whose message is a plain-English reason.
import {
  activePlayers,
  currentDealer,
  currentHandNumber,
  defaultRoles,
  PLAYERS_PER_HAND,
} from './seating'
import type { Check, Game, HandEntry, PaymentEntry, Player, PlayerId } from './types'
import { checkHand, checkPayment } from './validation'

export const MIN_PLAYERS = 5
export const MAX_PLAYERS = 9

/** Starts a game. Everyone starts at 0. */
export function createGame(players: Player[], date: string): Game {
  return { date, players: [...players], entries: [], currentPasses: 0, doublersLeft: 0 }
}

// ---- Multiplier, passes and doublers -------------------------------------

/** x2 while scheduled doublers remain, otherwise x1 (SPEC 3.6, 3.7). */
export function startingMultiplier(game: Game): number {
  return game.doublersLeft > 0 ? 2 : 1
}

/** The multiplier for the hand being played now: starting multiplier + passes. */
export function currentMultiplier(game: Game): number {
  return startingMultiplier(game) + game.currentPasses
}

/** "Nobody picked": same dealer re-deals, same hand, one more pass. */
export function nobodyPicked(game: Game): Game {
  return { ...game, currentPasses: game.currentPasses + 1 }
}

/** Undo one "Nobody picked" (never below 0). */
export function undoPass(game: Game): Game {
  return { ...game, currentPasses: Math.max(0, game.currentPasses - 1) }
}

/** Adds scheduled doublers to the count left. */
export function addDoublers(game: Game, count: number): Game {
  return setDoublers(game, game.doublersLeft + count)
}

/** Sets the scheduled doublers count directly (0 cancels them). */
export function setDoublers(game: Game, count: number): Game {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error('Doublers must be a whole number, 0 or more')
  }
  return { ...game, doublersLeft: count }
}

// ---- Status --------------------------------------------------------------

export interface GameStatus {
  handNumber: number
  dealerId: PlayerId
  multiplier: number
  passes: number
  doublersLeft: number
}

/** What the status bar needs: hand number, dealer, multiplier, doublers left. */
export function gameStatus(game: Game): GameStatus {
  return {
    handNumber: currentHandNumber(game),
    dealerId: currentDealer(game),
    multiplier: currentMultiplier(game),
    passes: game.currentPasses,
    doublersLeft: game.doublersLeft,
  }
}

// ---- Hands ---------------------------------------------------------------

/** A new hand filled in with the defaults (SPEC 5.4). Roles still need a picker. */
export function draftNextHand(game: Game): HandEntry {
  const dealerId = currentDealer(game)
  return {
    kind: 'hand',
    handNumber: currentHandNumber(game),
    dealerId,
    roles: defaultRoles(game.players, dealerId),
    result: 'normal',
    bump: false,
    multiplier: currentMultiplier(game),
    passes: game.currentPasses,
  }
}

/** Can a new hand be scored right now? Needs at least 5 active players (SPEC 3.10). */
export function canScoreNewHand(game: Game): Check {
  const active = activePlayers(game.players).length
  if (active < PLAYERS_PER_HAND) {
    return {
      ok: false,
      reason: `Only ${active} active players — need at least ${PLAYERS_PER_HAND} to score`,
    }
  }
  return { ok: true }
}

function assertOk(check: Check): void {
  if (!check.ok) throw new Error(check.reason)
}

/**
 * Scores a new hand: adds it to the end, resets passes to 0, and counts down
 * one scheduled doubler if any were left (SPEC 3.7, 5.4).
 */
export function recordHand(game: Game, hand: HandEntry): Game {
  assertOk(canScoreNewHand(game))
  assertOk(checkHand(hand))
  const entry: HandEntry = { ...hand, handNumber: currentHandNumber(game) }
  return {
    ...game,
    entries: [...game.entries, entry],
    currentPasses: 0,
    doublersLeft: Math.max(0, game.doublersLeft - 1),
  }
}

/**
 * Replaces an earlier hand. Totals after it recalculate automatically, because
 * scores are always worked out from the entries. Passes and doublers don't change.
 */
export function editHand(game: Game, index: number, hand: HandEntry): Game {
  const old = game.entries[index]
  if (!old || old.kind !== 'hand') throw new Error('That row is not a hand')
  assertOk(checkHand(hand))
  const entries = [...game.entries]
  entries[index] = { ...hand, handNumber: old.handNumber }
  return { ...game, entries }
}

// ---- Payments ------------------------------------------------------------

/** "A pays B $X": adds a payment row. Doesn't change the dealer or doublers. */
export function recordPayment(
  game: Game,
  fromId: PlayerId,
  toId: PlayerId,
  amountCents: number,
): Game {
  const payment: PaymentEntry = { kind: 'payment', fromId, toId, amountCents }
  assertOk(checkPayment(payment, game.players))
  return { ...game, entries: [...game.entries, payment] }
}

export function editPayment(game: Game, index: number, payment: PaymentEntry): Game {
  if (game.entries[index]?.kind !== 'payment') throw new Error('That row is not a payment')
  assertOk(checkPayment(payment, game.players))
  const entries = [...game.entries]
  entries[index] = payment
  return { ...game, entries }
}

/** Payment rows can be removed (hands can't). */
export function removePayment(game: Game, index: number): Game {
  if (game.entries[index]?.kind !== 'payment') throw new Error('That row is not a payment')
  return { ...game, entries: game.entries.filter((_, i) => i !== index) }
}

// ---- Leaving and rejoining -----------------------------------------------

function setActive(game: Game, playerId: PlayerId, active: boolean): Game {
  const player = game.players.find((p) => p.id === playerId)
  if (!player) throw new Error('That player is not in this game')
  if (player.active === active) {
    throw new Error(active ? `${player.name} is already in the game` : `${player.name} already left`)
  }
  return {
    ...game,
    players: game.players.map((p) => (p.id === playerId ? { ...p, active } : p)),
    entries: [...game.entries, { kind: active ? 'rejoin' : 'leave', playerId }],
  }
}

/** Marks a player as left. Doesn't settle up or change any score (SPEC 3.10). */
export function leaveGame(game: Game, playerId: PlayerId): Game {
  return setActive(game, playerId, false)
}

/** Brings a player back into the rotation at their seat, with their old score. */
export function rejoinGame(game: Game, playerId: PlayerId): Game {
  return setActive(game, playerId, true)
}

// ---- Display helpers -------------------------------------------------------

/**
 * The code column for a row (SPEC 5.3): blank for x1 normal, otherwise
 * e.g. "x2 B NS". Payments are "$". Leave/rejoin markers are blank.
 */
export function entryCode(entry: Game['entries'][number]): string {
  if (entry.kind === 'payment') return '$'
  if (entry.kind !== 'hand') return ''
  const parts: string[] = []
  if (entry.multiplier !== 1) parts.push(`x${entry.multiplier}`)
  if (entry.bump) parts.push('B')
  if (entry.result === 'noSchneider') parts.push('NS')
  if (entry.result === 'trickless') parts.push('TL')
  return parts.join(' ')
}
