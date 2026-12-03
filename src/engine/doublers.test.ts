// SPEC 6.2: passing and doublers (SPEC 3.6, 3.7).
import { describe, expect, it } from 'vitest'
import {
  addDoublers, draftNextHand, gameStatus, nobodyPicked, recordHand, recordPayment, setDoublers, undoPass,
} from './game'
import { buildSampleGame, nextHand } from './sampleGame'
import { defaultPlayingIds } from './seating'
import type { Game, HandEntry } from './types'

/** Scores the next hand with default roles; the first player after the dealer picks. */
function scoreNext(g: Game): Game {
  const draft = draftNextHand(g)
  const picker = defaultPlayingIds(g.players, draft.dealerId)[0]
  return recordHand(g, nextHand(g, picker, null, 'normal', false))
}

const lastEntry = (g: Game) => g.entries[g.entries.length - 1] as HandEntry

describe('SPEC 6.2 passing and doublers', () => {
  it('1. no doublers: passes go x2, x3, undo to x2; hand scored at x2; next hand x1', () => {
    let g = scoreNext(buildSampleGame()) // hand 7, Big P deals
    expect(gameStatus(g)).toMatchObject({ handNumber: 8, dealerId: 'CO', multiplier: 1 })

    g = nobodyPicked(g)
    expect(gameStatus(g)).toMatchObject({ handNumber: 8, dealerId: 'CO', multiplier: 2 })
    g = nobodyPicked(g)
    expect(gameStatus(g).multiplier).toBe(3)
    g = undoPass(g)
    expect(gameStatus(g)).toMatchObject({ handNumber: 8, dealerId: 'CO', multiplier: 2 })

    g = scoreNext(g)
    expect(lastEntry(g)).toMatchObject({ handNumber: 8, multiplier: 2, passes: 1 })
    expect(gameStatus(g)).toMatchObject({ handNumber: 9, dealerId: 'NA', multiplier: 1, passes: 0 })
  })

  it('passing keeps the same dealer and sitters', () => {
    const g = buildSampleGame()
    const before = draftNextHand(g)
    const after = draftNextHand(nobodyPicked(g))
    expect(after.dealerId).toBe(before.dealerId)
    expect(after.roles).toEqual(before.roles)
    expect(after.handNumber).toBe(before.handNumber)
    expect(after.multiplier).toBe(2)
  })

  it('undo pass never goes below 0', () => {
    const g = undoPass(buildSampleGame())
    expect(g.currentPasses).toBe(0)
    expect(gameStatus(g).multiplier).toBe(1)
  })

  it('2. three doublers count down only when hands are scored', () => {
    let g = addDoublers(buildSampleGame(), 3)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 3, multiplier: 2 })

    g = scoreNext(g)
    expect(lastEntry(g).multiplier).toBe(2)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 2, multiplier: 2 })

    g = nobodyPicked(g)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 2, multiplier: 3 })

    g = scoreNext(g)
    expect(lastEntry(g).multiplier).toBe(3)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 1, multiplier: 2 })

    g = scoreNext(g)
    expect(lastEntry(g).multiplier).toBe(2)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 0, multiplier: 1 })

    g = scoreNext(g)
    expect(lastEntry(g).multiplier).toBe(1)
    expect(gameStatus(g).doublersLeft).toBe(0)
  })

  it('3. with 1 doubler left, +5 → 6', () => {
    const g = addDoublers(setDoublers(buildSampleGame(), 1), 5)
    expect(gameStatus(g).doublersLeft).toBe(6)
  })

  it('the count can be set to 0 to cancel, but not to a negative or fractional number', () => {
    const g = setDoublers(addDoublers(buildSampleGame(), 4), 0)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 0, multiplier: 1 })
    expect(() => setDoublers(g, -1)).toThrow()
    expect(() => setDoublers(g, 1.5)).toThrow()
  })

  it('payments don’t change the doubler count, the dealer or the passes', () => {
    const g = nobodyPicked(addDoublers(buildSampleGame(), 2))
    const paid = recordPayment(g, 'NA', 'CU', 100)
    expect(gameStatus(paid)).toEqual(gameStatus(g))
  })
})
