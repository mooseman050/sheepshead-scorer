// The payment form (SPEC 3.9, 5.6): typed dollars → a payment, and its preview.
import { paymentChanges } from './totals'
import type { PaymentEntry, Player, PlayerId } from './types'
import { checkPayment } from './validation'

/** Quick amount buttons on the payment form, in cents: $1, $2, $5. */
export const QUICK_PAYMENT_CENTS = [100, 200, 500]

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
