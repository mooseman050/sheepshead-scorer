// Hand scoring (SPEC 3.4–3.6).
import type { HandEntry, HandResult, PlayerId } from './types'

/** Defender amount before the multiplier when the picker team wins (SPEC 3.5). */
const BASE_AMOUNT: Record<HandResult, number> = {
  normal: 1,
  noSchneider: 2,
  trickless: 3,
}

/**
 * Each player's point change for one hand.
 * Every player listed in `hand.roles` gets an entry (sitting players get 0).
 */
export function scoreHand(hand: HandEntry): Record<PlayerId, number> {
  const ids = Object.keys(hand.roles)
  const hasPartner = ids.some((id) => hand.roles[id] === 'partner')

  // d = what each defender loses (or gains, if bumped), before the multiplier.
  const d = BASE_AMOUNT[hand.result] * (hand.bump ? 2 : 1)
  // +1 when the picker team wins, -1 when it is bumped.
  const sign = hand.bump ? -1 : 1
  const m = hand.multiplier

  const changes: Record<PlayerId, number> = {}
  for (const id of ids) {
    let points: number
    switch (hand.roles[id]) {
      case 'picker':
        points = (hasPartner ? 2 : 4) * d
        break
      case 'partner':
        points = d
        break
      case 'defender':
        points = -d
        break
      default:
        points = 0
    }
    // `|| 0` turns -0 into a plain 0.
    changes[id] = sign * points * m || 0
  }
  return changes
}
