// Venmo payouts (SPEC 5.6): the link inside the "Pay with Venmo" QR code.
//
// The app never talks to Venmo. It only builds a link that opens the payer's
// own Venmo app with the person, amount and note filled in; the payer still
// confirms the payment in Venmo, and the scorer records it in the app.
import { cleanVenmo } from './profiles'
import { shortDate } from './settling'

/** "Sheepshead Dec 4": the note on a Venmo payment for the game played that day. */
export function venmoNote(gameDate: string): string {
  return `Sheepshead ${shortDate(gameDate)}`
}

/** 750 → "7.50": an amount in cents, written the way Venmo's link wants it (no $). */
export function venmoAmount(amountCents: number): string {
  return (Math.round(amountCents) / 100).toFixed(2)
}

/**
 * The link that opens Venmo ready to pay `username` the amount, e.g.
 * https://venmo.com/big-p?txn=pay&amount=7.50&note=Sheepshead%20Dec%204.
 * The username is tidied (no @, no spaces). Null if there's no username or
 * the amount isn't more than $0.
 */
export function venmoPayLink(username: string, amountCents: number, note: string): string | null {
  const user = cleanVenmo(username)
  if (user === '' || !(amountCents > 0)) return null
  const query = [
    'txn=pay',
    `amount=${venmoAmount(amountCents)}`,
    `note=${encodeURIComponent(note.trim())}`,
  ].join('&')
  return `https://venmo.com/${encodeURIComponent(user)}?${query}`
}
