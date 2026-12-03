// Running totals and money (SPEC 3.8, 3.9, section 4).
import { scoreHand } from './scoring'
import type { Entry, Game, PaymentEntry, PlayerId } from './types'

/** Cents per point: $0.25 (SPEC 3.8). */
export const CENTS_PER_POINT = 25

/** Point change for a payment: the payer goes up, the receiver goes down (SPEC 3.9). */
export function paymentChanges(payment: PaymentEntry): Record<PlayerId, number> {
  const points = payment.amountCents / CENTS_PER_POINT
  return { [payment.fromId]: points, [payment.toId]: -points }
}

/** Point change for any entry. Leave/rejoin markers change nothing. */
export function entryChanges(entry: Entry): Record<PlayerId, number> {
  switch (entry.kind) {
    case 'hand':
      return scoreHand(entry)
    case 'payment':
      return paymentChanges(entry)
    default:
      return {}
  }
}

export interface ScoreRow {
  entry: Entry
  /** Position of this entry in `game.entries`. */
  index: number
  /** Points gained or lost on this row (players not involved are 0). */
  changes: Record<PlayerId, number>
  /** Every player's running total after this row. */
  totals: Record<PlayerId, number>
}

/** Every entry in order, with each player's running total after it. */
export function runningTotals(game: Game): ScoreRow[] {
  const totals: Record<PlayerId, number> = {}
  for (const p of game.players) totals[p.id] = 0

  return game.entries.map((entry, index) => {
    const raw = entryChanges(entry)
    const changes: Record<PlayerId, number> = {}
    for (const p of game.players) {
      changes[p.id] = raw[p.id] ?? 0
      totals[p.id] += changes[p.id]
    }
    return { entry, index, changes, totals: { ...totals } }
  })
}

/** Every player's total right now. */
export function currentTotals(game: Game): Record<PlayerId, number> {
  const rows = runningTotals(game)
  if (rows.length > 0) return rows[rows.length - 1].totals
  return Object.fromEntries(game.players.map((p) => [p.id, 0]))
}

/** Points to cents: 7 points = 175 cents. */
export function pointsToCents(points: number): number {
  return Math.round(points * CENTS_PER_POINT)
}

/** Points shown as money: 7 → "$1.75", -2 → "−$0.50" (with a real minus sign). */
export function formatMoney(points: number): string {
  const cents = pointsToCents(points)
  const dollars = (Math.abs(cents) / 100).toFixed(2)
  return cents < 0 ? `−$${dollars}` : `$${dollars}`
}
