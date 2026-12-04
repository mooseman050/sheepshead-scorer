// Hand checks (SPEC 5.4): when can a hand be scored?
import { PLAYERS_PER_HAND } from './seating'
import { CENTS_PER_POINT } from './totals'
import type { Check, HandEntry, PaymentEntry, Player } from './types'

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** Checks a hand. If it can't be scored, says why in plain English. */
export function checkHand(hand: HandEntry): Check {
  const roles = Object.values(hand.roles)
  const playing = roles.filter((r) => r !== 'sitting').length
  const pickers = roles.filter((r) => r === 'picker').length
  const partners = roles.filter((r) => r === 'partner').length

  if (playing > PLAYERS_PER_HAND) {
    const extra = playing - PLAYERS_PER_HAND
    return {
      ok: false,
      reason: `${playing} players are in — mark ${extra === 1 ? 'one' : extra} as sitting`,
    }
  }
  if (playing < PLAYERS_PER_HAND) {
    const missing = PLAYERS_PER_HAND - playing
    return {
      ok: false,
      reason: `Only ${plural(playing, 'player')} ${playing === 1 ? 'is' : 'are'} in — need ${missing} more`,
    }
  }
  if (pickers === 0) return { ok: false, reason: 'Pick a picker' }
  if (pickers > 1) return { ok: false, reason: `${pickers} pickers are marked — only one allowed` }
  if (partners > 1) {
    return { ok: false, reason: `${partners} partners are marked — only one allowed` }
  }
  if (!Number.isInteger(hand.multiplier) || hand.multiplier < 1) {
    return { ok: false, reason: 'The multiplier must be a whole number, x1 or more' }
  }
  return { ok: true }
}

/** Checks a payment. */
export function checkPayment(payment: PaymentEntry, players: Player[]): Check {
  const ids = new Set(players.map((p) => p.id))
  if (!ids.has(payment.fromId) || !ids.has(payment.toId)) {
    return { ok: false, reason: 'Choose who pays and who gets paid' }
  }
  if (payment.fromId === payment.toId) {
    return { ok: false, reason: 'A player can’t pay themselves' }
  }
  if (!Number.isInteger(payment.amountCents) || payment.amountCents <= 0) {
    return { ok: false, reason: 'Enter an amount more than $0' }
  }
  // Payments go in $0.25 steps so every score stays a whole number of points (SPEC 3.9).
  if (payment.amountCents % CENTS_PER_POINT !== 0) {
    return { ok: false, reason: 'Payments go in steps of $0.25 (like $1.00, $1.25, $1.50)' }
  }
  return { ok: true }
}
