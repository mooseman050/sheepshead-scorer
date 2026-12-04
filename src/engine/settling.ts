// Settling up after the game (SPEC 5.7, 5.15): payments recorded on past
// games ("late payments"), whether a past game is settled, and "Who owes
// what" across all past games. Plain functions, no screens.
import { checkPayment } from './validation'
import { CENTS_PER_POINT, currentTotals } from './totals'
import type { Game, PaymentEntry, Player, PlayerId } from './types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-12-06" → "Dec 6". */
export function shortDate(isoDate: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!m) return isoDate
  return `${MONTHS[Number(m[1]) - 1] ?? m[1]} ${Number(m[2])}`
}

/** True for a payment recorded on a past game (it has the day it was recorded). */
export function isLatePayment(entry: Game['entries'][number] | undefined): entry is PaymentEntry {
  return entry?.kind === 'payment' && typeof entry.paidOn === 'string'
}

function check(game: Game, payment: PaymentEntry) {
  const result = checkPayment(payment, game.players)
  if (!result.ok) throw new Error(result.reason)
}

function late(payment: PaymentEntry, paidOn: string): PaymentEntry {
  return { kind: 'payment', fromId: payment.fromId, toId: payment.toId, amountCents: payment.amountCents, paidOn }
}

/**
 * Records a payment on a past game: a new row at the end, dated `paidOn`.
 * Past games are otherwise locked: hands and the game's own payments never change.
 */
export function addLatePayment(game: Game, payment: PaymentEntry, paidOn: string): Game {
  const entry = late(payment, paidOn)
  check(game, entry)
  return { ...game, entries: [...game.entries, entry] }
}

/** Changes a late payment (keeps the day it was recorded). Other rows can't be changed. */
export function editLatePayment(game: Game, index: number, payment: PaymentEntry): Game {
  const old = game.entries[index]
  if (!isLatePayment(old)) throw new Error('Only payments recorded after the game can be changed')
  const entry = late(payment, old.paidOn!)
  check(game, entry)
  const entries = [...game.entries]
  entries[index] = entry
  return { ...game, entries }
}

/** Removes a late payment. Other rows can't be removed. */
export function removeLatePayment(game: Game, index: number): Game {
  if (!isLatePayment(game.entries[index])) throw new Error('Only payments recorded after the game can be removed')
  return { ...game, entries: game.entries.filter((_, i) => i !== index) }
}

/**
 * What a past game still owes, in cents: everything the players behind
 * still have to pay (payments included). 0 = settled. Because every game
 * adds up to zero, this is also what the players ahead are still owed.
 */
export function stillOwedCents(game: Game): number {
  const totals = currentTotals(game)
  let owed = 0
  for (const p of game.players) owed += Math.max(0, -(totals[p.id] ?? 0))
  return owed * CENTS_PER_POINT
}

/** "$7.50" from cents (no sign). */
export function centsText(cents: number): string {
  return `$${(Math.abs(cents) / 100).toFixed(2)}`
}

/** "Settled" or "$12.50 still owed", for the Past Games list. */
export function settledLabel(game: Game): string {
  const cents = stillOwedCents(game)
  return cents === 0 ? 'Settled' : `${centsText(cents)} still owed`
}

/** One game's share of a player's balance in "Who owes what". */
export interface GameBalance {
  /** The past game's ID (to open its payment form). */
  pastId: string
  date: string
  /** The player's ID in that game. */
  playerId: PlayerId
  /** Their balance in that game, in cents: below 0 = owes, above 0 = is owed. */
  cents: number
}

/** One player in "Who owes what". */
export interface PlayerBalance {
  /** The roster profile (or, for games from before profiles, the player's ID). */
  key: string
  /** The player as they appear in their latest game with a balance. */
  player: Player
  /** All their unpaid balances added up, in cents: below 0 = owes, above 0 = is owed. */
  cents: number
  /** Each game with a balance, oldest first. */
  games: GameBalance[]
}

export interface WhoOwesWhat {
  /** Players who owe money overall, most owed first. */
  owes: PlayerBalance[]
  /** Players who are owed money overall, most first. */
  owed: PlayerBalance[]
  /** Players whose games still have balances that add up to $0 overall. */
  even: PlayerBalance[]
}

/**
 * "Who owes what" (SPEC 5.15): every player's unpaid balances across the
 * past games given (leave out games in the Trash), added up per person,
 * with the breakdown by game. Guests are included. A person is matched
 * across games by their roster profile.
 */
export function whoOwesWhat(games: { pastId: string; game: Game }[]): WhoOwesWhat {
  const byKey = new Map<string, PlayerBalance>()
  const sorted = [...games].sort((a, b) => a.game.date.localeCompare(b.game.date))
  for (const { pastId, game } of sorted) {
    const totals = currentTotals(game)
    for (const player of game.players) {
      const cents = (totals[player.id] ?? 0) * CENTS_PER_POINT
      if (cents === 0) continue
      const key = player.profileId ?? player.id
      const entry = byKey.get(key) ?? { key, player, cents: 0, games: [] }
      entry.player = player
      entry.cents += cents
      entry.games.push({ pastId, date: game.date, playerId: player.id, cents })
      byKey.set(key, entry)
    }
  }
  const all = [...byKey.values()]
  const byName = (a: PlayerBalance, b: PlayerBalance) => a.player.name.localeCompare(b.player.name)
  return {
    owes: all.filter((p) => p.cents < 0).sort((a, b) => a.cents - b.cents || byName(a, b)),
    owed: all.filter((p) => p.cents > 0).sort((a, b) => b.cents - a.cents || byName(a, b)),
    even: all.filter((p) => p.cents === 0).sort(byName),
  }
}

/** One game in a player's breakdown: "$5.00 from Dec 4" (or "is owed $1.00 from Dec 9" when it goes the other way). */
export function gameBalanceText(g: GameBalance, overall: number): string {
  const amount = `${centsText(g.cents)} from ${shortDate(g.date)}`
  if (overall !== 0 && g.cents < 0 === overall < 0) return amount
  return `${g.cents < 0 ? 'owes' : 'is owed'} ${amount}`
}

/**
 * "Big P owes $7.50 total: $5.00 from Dec 4, $2.50 from Dec 11" or
 * "Commy is owed $3.00 total: …".
 */
export function balanceLine(p: PlayerBalance): string {
  const parts = p.games.map((g) => gameBalanceText(g, p.cents)).join(', ')
  if (p.cents === 0) return `${p.player.name} is even overall: ${parts}`
  return `${p.player.name} ${p.cents < 0 ? 'owes' : 'is owed'} ${centsText(p.cents)} total: ${parts}`
}

/** What the payment form starts with when a line in "Who owes what" is tapped. */
export interface PaymentStart {
  fromId: PlayerId | null
  toId: PlayerId | null
  amountCents: number
}

/**
 * Tapping a player's game in "Who owes what" opens that game's payment form,
 * filled in (SPEC 5.15):
 * - someone who owes in that game pays the player owed the most there, the
 *   full amount they owe (the person paid can be changed);
 * - someone who is owed is paid by the player who owes the most there, as
 *   much as that player owes, up to what's owed.
 */
export function startLatePayment(game: Game, playerId: PlayerId): PaymentStart {
  const totals = currentTotals(game)
  const cents = (id: PlayerId) => (totals[id] ?? 0) * CENTS_PER_POINT
  const mine = cents(playerId)
  const others = game.players.filter((p) => p.id !== playerId)
  if (mine < 0) {
    const best = [...others].sort((a, b) => cents(b.id) - cents(a.id))[0]
    return { fromId: playerId, toId: best && cents(best.id) > 0 ? best.id : null, amountCents: -mine }
  }
  if (mine > 0) {
    const worst = [...others].sort((a, b) => cents(a.id) - cents(b.id))[0]
    if (!worst || cents(worst.id) >= 0) return { fromId: null, toId: playerId, amountCents: 0 }
    return { fromId: worst.id, toId: playerId, amountCents: Math.min(mine, -cents(worst.id)) }
  }
  return { fromId: null, toId: null, amountCents: 0 }
}
