// The worked example from SPEC 6.1, built with the engine's own actions.
// Used by the tests and (temporarily) by the home page so the math can be checked.
import { draftNextHand, createGame, addOneToNextMultiplier, recordHand, recordPayment } from './game'
import type { Game, HandEntry, HandResult, Player, PlayerId } from './types'

export const SAMPLE_PLAYERS: Player[] = [
  { id: 'CO', name: 'Commy', nickname: 'CO', active: true },
  { id: 'NA', name: 'Nacho', nickname: 'NA', active: true },
  { id: 'CU', name: 'Curran', nickname: 'CU', active: true },
  { id: 'NI', name: 'Nicki', nickname: 'NI', active: true },
  { id: 'ST', name: 'Steph', nickname: 'ST', active: true },
  { id: 'OS', name: 'Other Steph', nickname: 'OS', active: true },
  { id: 'BP', name: 'Big P', nickname: 'BP', active: true },
]

/** The next hand with its default dealer and sitters, plus picker/partner/result. */
export function nextHand(
  game: Game,
  picker: PlayerId,
  partner: PlayerId | null,
  result: HandResult,
  bump: boolean,
): HandEntry {
  const hand = draftNextHand(game)
  const roles = { ...hand.roles, [picker]: 'picker' as const }
  if (partner) roles[partner] = 'partner'
  return { ...hand, roles, result, bump }
}

/** SPEC 6.1: six hands and one payment. Hand 7 (Big P deals) is next. */
export function buildSampleGame(): Game {
  let g = createGame(SAMPLE_PLAYERS, '2026-12-03')
  // 1. Commy deals. Nacho picks, Nicki partner, Win Normal, x1.
  g = recordHand(g, nextHand(g, 'NA', 'NI', 'normal', false))
  // 2. Nacho deals. Curran picks, OS partner, Bump Normal, x1.
  g = recordHand(g, nextHand(g, 'CU', 'OS', 'normal', true))
  // 3. Curran deals. Nobody picked once → x2. Commy picks, Nicki partner, Win NS.
  g = addOneToNextMultiplier(g)
  g = recordHand(g, nextHand(g, 'CO', 'NI', 'noSchneider', false))
  // 4. Nicki deals. OS picks alone, Win Normal, x1.
  g = recordHand(g, nextHand(g, 'OS', null, 'normal', false))
  // 5. Steph deals. Nobody picked twice → x3. Big P picks alone, Bump Normal.
  g = addOneToNextMultiplier(addOneToNextMultiplier(g))
  g = recordHand(g, nextHand(g, 'BP', null, 'normal', true))
  // 6. OS deals. Nacho picks, Curran partner, Win TL, x1.
  g = recordHand(g, nextHand(g, 'NA', 'CU', 'trickless', false))
  // Big P pays Commy $2.00.
  g = recordPayment(g, 'BP', 'CO', 200)
  return g
}
