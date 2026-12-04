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
  rotationDealer,
} from './seating'
import type { Check, Game, HandEntry, PaymentEntry, Player, PlayerId } from './types'
import { checkMultiplier } from './handDraft'
import { currentTotals, formatMoney } from './totals'
import { checkHand, checkPayment } from './validation'

export const MIN_PLAYERS = 5
export const MAX_PLAYERS = 9

function assertOk(check: Check): void {
  if (!check.ok) throw new Error(check.reason)
}

/** Starts a game. Everyone starts at 0. */
export function createGame(players: Player[], date: string): Game {
  return { date, players: [...players], entries: [], currentPasses: 0, doublersLeft: 0 }
}

// ---- Multiplier, passes and doublers -------------------------------------

/** x2 while scheduled doublers remain, otherwise x1 (SPEC 3.6, 3.7). */
export function startingMultiplier(game: Game): number {
  return game.doublersLeft > 0 ? 2 : 1
}

/**
 * The multiplier for the hand being played now: the starting multiplier plus
 * whatever the scorekeeper added by tapping it (each tap is one "nobody picked"
 * re-deal). Never below x1.
 */
export function currentMultiplier(game: Game): number {
  return Math.max(1, startingMultiplier(game) + game.currentPasses)
}

/** Tapping the multiplier in the command box: +1 (x1 → x2 → x3 …). Same hand, same dealer. */
export function addOneToNextMultiplier(game: Game): Game {
  return { ...game, currentPasses: game.currentPasses + 1 }
}

/**
 * Press and hold the multiplier: set it to any whole number, x1 or more.
 * Stored as the difference from the starting multiplier, so adding or
 * cancelling doublers afterwards still moves it.
 */
export function setNextMultiplier(game: Game, multiplier: number): Game {
  assertOk(checkMultiplier(multiplier))
  return { ...game, currentPasses: multiplier - startingMultiplier(game) }
}

/** Adds scheduled doublers to the count left. */
export function addDoublers(game: Game, count: number): Game {
  return setDoublers(game, game.doublersLeft + count)
}

/** A doublers count must be a whole number, 0 or more (0 = none). */
export function checkDoublers(count: number): Check {
  if (!Number.isInteger(count) || count < 0) {
    return { ok: false, reason: 'Doublers must be a whole number, 0 or more' }
  }
  return { ok: true }
}

/** Sets the scheduled doublers count directly (0 cancels them). */
export function setDoublers(game: Game, count: number): Game {
  assertOk(checkDoublers(count))
  return { ...game, doublersLeft: count }
}

/** "+1 round" of doublers: one hand for each active player, so everyone deals once. */
export function doublersPerRound(game: Game): number {
  return activePlayers(game.players).length
}

/** Names for big multipliers (SPEC 5.3 status bar). Above x4 it's just the number. */
const MULTIPLIER_NAMES: Record<number, string> = { 2: 'DOUBLER', 3: 'TRIPLER', 4: 'QUADRUPLER' }

/**
 * The status bar badge for a multiplier: "x2 DOUBLER", "x3 TRIPLER",
 * "x4 QUADRUPLER", then "x5", "x6"… For x1 there is no badge (null).
 */
export function multiplierBadge(multiplier: number): string | null {
  if (multiplier < 2) return null
  const name = MULTIPLIER_NAMES[multiplier]
  return name ? `x${multiplier} ${name}` : `x${multiplier}`
}

// ---- Changing the dealer -------------------------------------------------

/**
 * Picks who deals the next hand, from the score view's command box (SPEC 5.3).
 * Must be a player still in the game. The hand number, multiplier and doublers
 * don't change. The default sitters for that hand are worked out from this
 * dealer, and the rotation continues from them once the hand is scored.
 */
export function setNextDealer(game: Game, dealerId: PlayerId): Game {
  const player = game.players.find((p) => p.id === dealerId)
  if (!player) throw new Error('That player is not in this game')
  if (!player.active) throw new Error(`${player.name} has left the game and can’t deal`)
  // Choosing the usual next dealer is the same as no choice.
  const nextDealerId = dealerId === rotationDealer(game) ? undefined : dealerId
  const { nextDealerId: _old, ...rest } = game
  return nextDealerId ? { ...rest, nextDealerId } : rest
}

/** The players who can be picked as the next dealer: everyone still in the game, in seat order. */
export function dealerChoices(game: Game): Player[] {
  return activePlayers(game.players)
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

/** The status bar's pieces, ready to show. Missing pieces are null. */
export interface StatusBar {
  /** "Hand 8" */
  hand: string
  /** "Dealer: Commy" */
  dealer: string
  /** The multiplier as shown: "x1", or "x3 TRIPLER" from x2 up. */
  multiplier: string
  /** true from x2 up: shown as a bold, colored badge. */
  raised: boolean
  /** "Doublers left: 2", or null when there are none. */
  doublers: string | null
}

export function statusBar(game: Game): StatusBar {
  const status = gameStatus(game)
  const dealer = game.players.find((p) => p.id === status.dealerId)
  return {
    hand: `Hand ${status.handNumber}`,
    dealer: `Dealer: ${dealer?.name ?? '?'}`,
    multiplier: multiplierBadge(status.multiplier) ?? `x${status.multiplier}`,
    raised: status.multiplier > 1,
    doublers: status.doublersLeft > 0 ? `Doublers left: ${status.doublersLeft}` : null,
  }
}

/** The command box as one line, e.g. "Hand 8 · Dealer: Commy · x3 TRIPLER · Doublers left: 2". */
export function statusLine(game: Game): string {
  const bar = statusBar(game)
  return [bar.hand, bar.dealer, bar.multiplier, bar.doublers].filter(Boolean).join(' · ')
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
    passes: Math.max(0, game.currentPasses),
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

/**
 * Scores a new hand: adds it to the end, resets passes to 0, and counts down
 * one scheduled doubler if any were left (SPEC 3.7, 5.4).
 */
export function recordHand(game: Game, hand: HandEntry): Game {
  assertOk(canScoreNewHand(game))
  assertOk(checkHand(hand))
  const entry: HandEntry = { ...hand, handNumber: currentHandNumber(game) }
  // The chosen dealer has dealt: the rotation continues from this hand's dealer.
  const { nextDealerId: _chosen, ...rest } = game
  return {
    ...rest,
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
  // Someone who leaves can't be the chosen next dealer any more.
  const { nextDealerId, ...rest } = game
  const keepChoice = active || nextDealerId !== playerId
  return {
    ...rest,
    ...(keepChoice && nextDealerId ? { nextDealerId } : {}),
    players: game.players.map((p) => (p.id === playerId ? { ...p, active } : p)),
    entries: [...game.entries, { kind: active ? 'rejoin' : 'leave', playerId }],
  }
}

/**
 * Can this player leave? Not if fewer than 5 active players would remain,
 * because a hand needs 5 players (SPEC 3.10).
 */
export function checkLeave(game: Game, playerId: PlayerId): Check {
  const player = game.players.find((p) => p.id === playerId)
  if (!player) return { ok: false, reason: 'That player is not in this game' }
  if (!player.active) return { ok: false, reason: `${player.name} already left` }
  const remaining = activePlayers(game.players).length - 1
  if (remaining < PLAYERS_PER_HAND) {
    return {
      ok: false,
      reason: `${player.name} can’t leave: only ${remaining} players would be left, and a hand needs ${PLAYERS_PER_HAND}`,
    }
  }
  return { ok: true }
}

/**
 * The "are you sure?" message for leaving. Their score stays as it is. The
 * reminder to settle up with a payment only shows if their score isn't 0.
 */
export function leaveMessage(game: Game, playerId: PlayerId): string {
  const player = game.players.find((p) => p.id === playerId)
  if (!player) throw new Error('That player is not in this game')
  const total = currentTotals(game)[playerId] ?? 0
  const score = total === 0 ? '0' : `${formatPoints(total)} (${formatMoney(total)})`
  const settle = total === 0 ? '' : ' and no payment is recorded. To settle up, use the Payment button'
  return `${player.name}’s score stays at ${score}${settle}. ${player.name} can rejoin later.`
}

/** Marks a player as left. Doesn't settle up or change any score (SPEC 3.10). */
export function leaveGame(game: Game, playerId: PlayerId): Game {
  assertOk(checkLeave(game, playerId))
  return setActive(game, playerId, false)
}

/** Brings a player back into the rotation at their seat, with their old score. */
export function rejoinGame(game: Game, playerId: PlayerId): Game {
  return setActive(game, playerId, true)
}

// ---- Display helpers -------------------------------------------------------

/** A number with a real minus sign: -3 → "−3". */
function formatPoints(n: number): string {
  return n < 0 ? `−${-n}` : `${n}`
}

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
