// When the bump celebration plays (SPEC 5.8). Plain functions with no
// screens, so the rules are easy to test.
//
// It plays on every phone that has the game open (the scorer's and the
// viewers'), only when a newly scored hand that was bumped arrives live:
// - not when the Bump box is tapped (only when the hand is saved with Score);
// - not when an old hand is edited to bumped;
// - not when a game is opened, and not for hands seen before;
// - not when the app was in the background (hidden), or just came back to
//   the screen (the hands that arrive then are old news);
// - not when the group switched the celebration off.
import type { Game, HandEntry } from '../engine'

/** After the app comes back to the screen, hands that arrive within this time are old news. */
export const SETTLE_MS = 3_000

const hands = (game: Game) => game.entries.filter((e): e is HandEntry => e.kind === 'hand')

/**
 * Hands in `next` that were scored after everything in `prev` (a higher hand
 * number than any hand `prev` had). An edited hand keeps its number, so it's
 * never "new". No `prev` (the game was just opened) or a different game: none.
 */
export function newlyScoredHands(prev: Game | null, next: Game | null): HandEntry[] {
  if (!prev || !next || prev.date !== next.date) return []
  const before = hands(prev)
  const highest = Math.max(0, ...before.map((h) => h.handNumber))
  return hands(next).filter((h) => h.handNumber > highest)
}

export interface TriggerContext {
  /** The group's "Bump celebration" switch (Group settings). */
  enabled: boolean
  /** The app isn't on the screen right now. */
  hidden: boolean
  /** How long ago the app came back to the screen (Infinity if it never left). */
  msSinceVisible: number
}

/**
 * The hand to celebrate, or null. Exactly one new hand must have arrived (a
 * phone that catches up on several hands at once isn't watching live), and it
 * must be bumped.
 */
export function bumpToCelebrate(prev: Game | null, next: Game | null, ctx: TriggerContext): HandEntry | null {
  if (!ctx.enabled || ctx.hidden || ctx.msSinceVisible < SETTLE_MS) return null
  const fresh = newlyScoredHands(prev, next)
  if (fresh.length !== 1) return null
  return fresh[0].bump ? fresh[0] : null
}

/** The picker's and partner's names in a hand, for the phrases. */
export function handNames(hand: HandEntry, game: Game): { picker: string; partner: string | null } {
  const nameOf = (role: string) => {
    const id = Object.keys(hand.roles).find((p) => hand.roles[p] === role)
    return id ? (game.players.find((p) => p.id === id)?.name ?? null) : null
  }
  return { picker: nameOf('picker') ?? 'Picker', partner: nameOf('partner') }
}
