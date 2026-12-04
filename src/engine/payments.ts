// The payment form (SPEC 3.9, 5.6): typed dollars → a payment, and its preview.
import { CENTS_PER_POINT, currentTotals, paymentChanges } from './totals'
import type { Game, PaymentEntry, Player, PlayerId } from './types'
import { checkPayment } from './validation'

/** The "+$1" and "+$0.25" buttons on the payment form, in cents. */
export const PAYMENT_STEPS_CENTS = [100, 25]

/**
 * What a player owes right now, in cents: their negative total as dollars,
 * or 0 if they're not behind. When editing a payment, pass its index so that
 * payment is left out (it's the one being changed).
 */
export function amountOwedCents(game: Game, playerId: PlayerId, skipIndex: number | null = null): number {
  const g = skipIndex === null ? game : { ...game, entries: game.entries.filter((_, i) => i !== skipIndex) }
  const total = currentTotals(g)[playerId] ?? 0
  return total < 0 ? -total * CENTS_PER_POINT : 0
}

/**
 * Adds to the typed amount: "2.00" + 25 cents → "2.25". If the box doesn't
 * hold a readable amount, it starts from $0.
 */
export function addToAmount(text: string, cents: number): string {
  const now = parseDollars(text)
  return centsToDollarsText((now.ok ? now.cents : 0) + cents)
}

export type AmountResult = { ok: true; cents: number } | { ok: false; reason: string }

/**
 * Reads a typed dollar amount: "2", "2.5", "$2.50" and ".75" are all fine.
 * Returns the amount in cents, or a plain-English reason it can't be read.
 */
export function parseDollars(text: string): AmountResult {
  const t = text.trim().replace(/^\$/, '').trim()
  if (t === '') return { ok: false, reason: 'Enter an amount' }
  const match = /^(\d*)(?:\.(\d*))?$/.exec(t)
  if (!match || (match[1] === '' && !match[2])) {
    return { ok: false, reason: 'Type an amount like 2 or 2.50' }
  }
  const cents = match[2] ?? ''
  if (cents.length > 2) {
    return { ok: false, reason: 'Payments go in steps of $0.25 (like $1.00, $1.25, $1.50)' }
  }
  return { ok: true, cents: Number(match[1] || '0') * 100 + Number(cents.padEnd(2, '0')) }
}

/** Cents shown for typing back into the form: 200 → "2.00". */
export function centsToDollarsText(cents: number): string {
  return (cents / 100).toFixed(2)
}

export type PaymentFormResult = { ok: true; payment: PaymentEntry } | { ok: false; reason: string }

/** Checks the whole payment form. If it's fine, gives back the payment to save. */
export function checkPaymentForm(
  fromId: PlayerId | null,
  toId: PlayerId | null,
  amountText: string,
  players: Player[],
): PaymentFormResult {
  if (!fromId) return { ok: false, reason: 'Choose who pays' }
  if (!toId) return { ok: false, reason: 'Choose who gets paid' }
  const amount = parseDollars(amountText)
  if (!amount.ok) return amount
  const payment: PaymentEntry = { kind: 'payment', fromId, toId, amountCents: amount.cents }
  const check = checkPayment(payment, players)
  return check.ok ? { ok: true, payment } : check
}

/**
 * The preview before saving: each player's point change. The payer goes UP
 * and the receiver goes DOWN by the same number of points (SPEC 3.9).
 */
export function previewPayment(payment: PaymentEntry): { playerId: PlayerId; change: number }[] {
  const changes = paymentChanges(payment)
  return [
    { playerId: payment.fromId, change: changes[payment.fromId] },
    { playerId: payment.toId, change: changes[payment.toId] },
  ]
}

/** One player button on the payment form (SPEC 5.6). */
export interface PaymentChoice {
  player: Player
  /** Their score now, in points (shown in dollars, e.g. "Big P −$7.50"). */
  points: number
  /**
   * Shown grayed out (still tappable): someone ahead doesn't usually pay,
   * and someone behind doesn't usually get paid. Exactly 0 is never grayed.
   */
  dim: boolean
}

/**
 * The player buttons for "Who pays?" (`from`) or "Who gets paid?" (`to`):
 * everyone, including players who left, with their score now (leaving out
 * the payment being edited, if any). In "Who pays?", players ahead (above 0)
 * are grayed out; in "Who gets paid?", players behind (below 0) are.
 */
export function paymentChoices(game: Game, side: 'from' | 'to', skipIndex: number | null = null): PaymentChoice[] {
  const g = skipIndex === null ? game : { ...game, entries: game.entries.filter((_, i) => i !== skipIndex) }
  const totals = currentTotals(g)
  return game.players.map((player) => {
    const points = totals[player.id] ?? 0
    return { player, points, dim: side === 'from' ? points > 0 : points < 0 }
  })
}
