// Changes that couldn't be saved after a take-over (SPEC 5.14, offline case).
import { describe, expect, it } from 'vitest'
import { addDoublers, addPlayerToGame, recordHand, recordPayment, startNewGame } from '../engine'
import { buildSampleGame, nextHand, SAMPLE_PLAYERS } from '../engine/sampleGame'
import { newScorer } from './scorer'
import type { GroupState } from './types'
import { addToOutbox, reconcile, unsavedItems } from './unsaved'

const mike = newScorer('mike-phone', 'Mike', 0)
const nacho = newScorer('nacho-phone', 'Nacho', 0)
/** SPEC 6.1 up to the payment: what the database had when Mike's phone went offline. */
const base = buildSampleGame()
/** Offline, Mike scores hand 7 (Nicki picks with Commy, wins NS) and records a payment. */
const hand7 = nextHand(base, 'NI', 'CO', 'noSchneider', false)
const mine = recordPayment(recordHand(base, hand7), 'ST', 'NA', 100)
const state = (game: GroupState['game'], scorer = nacho): GroupState => ({ game, lastPlayers: null, scorer, rev: 5 })

describe('the outbox: changes the database hasn’t confirmed', () => {
  it('keeps the first confirmed game as its base until confirmed', () => {
    const first = addToOutbox(null, base, recordHand(base, hand7))
    expect(first.base).toBe(base)
    const second = addToOutbox(first, recordHand(base, hand7), mine)
    expect(second).toEqual({ base, mine })
  })

  it('once the database has the latest game, it’s forgotten, nothing reported', () => {
    expect(reconcile({ base, mine }, state(mine, mike), 'mike-phone')).toEqual({ clear: true, lost: null })
  })

  it('kept while this phone doesn’t know its own ID yet', () => {
    expect(reconcile({ base, mine }, state(base), null)).toEqual({ clear: false, lost: null })
  })
})

describe('someone took over while the old scorer was offline', () => {
  it('lists the hands and payments that didn’t save, with their details', () => {
    const result = reconcile({ base, mine }, state(base), 'mike-phone')
    expect(result.clear).toBe(true)
    expect(result.lost).toEqual({
      takenBy: 'Nacho',
      items: [
        'Hand 7: Nicki picked with Commy · Won, No Schneider · x1 · Dealer: Big P · Commy +2, Nacho −2, Curran −2, Nicki +4, Steph −2',
        'Payment: Steph paid Nacho $1.00',
      ],
    })
  })
})

describe('unsavedItems', () => {
  it('new hands and payments since the base, one line each', () => {
    const items = unsavedItems(mine, base, base)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatch(/^Hand 7: Nicki picked with Commy · Won, No Schneider · x1 · Dealer: Big P · /)
    expect(items[1]).toBe('Payment: Steph paid Nacho $1.00')
  })

  it('leaves out anything the new scorer also has (the same entry in the same place)', () => {
    const nachoGame = recordHand(base, hand7) // Nacho happened to enter the same hand 7
    expect(unsavedItems(mine, base, nachoGame)).toEqual(['Payment: Steph paid Nacho $1.00'])
  })

  it('a different hand 7 from the new scorer: Mike’s is still listed', () => {
    const nachoGame = recordHand(base, nextHand(base, 'CU', null, 'normal', true))
    expect(unsavedItems(mine, base, nachoGame)).toHaveLength(2)
  })

  it('an edited old hand is marked "Changed"', () => {
    const edited = { ...base, entries: base.entries.map((e, i) => (i === 1 && e.kind === 'hand' ? { ...e, bump: false } : e)) }
    expect(unsavedItems(edited, base, base)).toEqual([expect.stringMatching(/^Changed: Hand 2: Curran picked with Other Steph · Won/)])
  })

  it('new players are listed too', () => {
    const withJoe = addPlayerToGame(base, 'Joe', 'JO')
    expect(unsavedItems(withJoe, base, base)).toEqual(['New player: Joe (JO)'])
  })

  it('doubler and multiplier changes alone aren’t listed (nothing to re-enter)', () => {
    expect(unsavedItems(addDoublers(base, 3), base, base)).toEqual([])
    expect(reconcile({ base, mine: addDoublers(base, 3) }, state(base), 'mike-phone')).toEqual({ clear: true, lost: null })
  })

  it('a new game started offline that never saved: all of it is listed', () => {
    const fresh = startNewGame(SAMPLE_PLAYERS, '2026-12-05')
    const played = recordHand(fresh, nextHand(fresh, 'NA', 'NI', 'normal', false))
    const items = unsavedItems(played, base, base)
    expect(items).toHaveLength(2)
    expect(items[0]).toBe(
      'New game (2026-12-05) with Commy (CO), Nacho (NA), Curran (CU), Nicki (NI), Steph (ST), Other Steph (OS), Big P (BP)',
    )
    expect(items[1]).toMatch(/^Hand 1: Nacho picked with Nicki/)
  })
})
