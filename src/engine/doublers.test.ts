// SPEC 6.2: passing and doublers (SPEC 3.6, 3.7).
import { describe, expect, it } from 'vitest'
import {
  addDoublers, checkDoublers, doublersPerRound, draftNextHand, gameStatus, leaveGame, multiplierBadge,
  addOneToNextMultiplier, recordHand, recordPayment, setDoublers, setNextMultiplier, statusBar, statusLine,
} from './game'
import { upcomingDoublerRows } from './grid'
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
  it('1. no doublers: taps go x2, x3, set back to x2; hand scored at x2; next hand x1', () => {
    let g = scoreNext(buildSampleGame()) // hand 7, Big P deals
    expect(gameStatus(g)).toMatchObject({ handNumber: 8, dealerId: 'CO', multiplier: 1 })

    g = addOneToNextMultiplier(g)
    expect(gameStatus(g)).toMatchObject({ handNumber: 8, dealerId: 'CO', multiplier: 2 })
    g = addOneToNextMultiplier(g)
    expect(gameStatus(g).multiplier).toBe(3)
    g = setNextMultiplier(g, 2) // press and hold, type 2 (fixing an extra tap)
    expect(gameStatus(g)).toMatchObject({ handNumber: 8, dealerId: 'CO', multiplier: 2 })

    g = scoreNext(g)
    expect(lastEntry(g)).toMatchObject({ handNumber: 8, multiplier: 2, passes: 1 })
    expect(gameStatus(g)).toMatchObject({ handNumber: 9, dealerId: 'NA', multiplier: 1, passes: 0 })
  })

  it('passing keeps the same dealer and sitters', () => {
    const g = buildSampleGame()
    const before = draftNextHand(g)
    const after = draftNextHand(addOneToNextMultiplier(g))
    expect(after.dealerId).toBe(before.dealerId)
    expect(after.roles).toEqual(before.roles)
    expect(after.handNumber).toBe(before.handNumber)
    expect(after.multiplier).toBe(2)
  })

  it('press and hold sets any multiplier x1 or more; never below x1', () => {
    let g = setNextMultiplier(buildSampleGame(), 5)
    expect(gameStatus(g).multiplier).toBe(5)
    expect(draftNextHand(g).multiplier).toBe(5) // the hand screen starts with the same value
    g = setNextMultiplier(g, 1)
    expect(gameStatus(g).multiplier).toBe(1)
    expect(() => setNextMultiplier(g, 0)).toThrow('The multiplier must be a whole number, x1 or more')
    expect(() => setNextMultiplier(g, 1.5)).toThrow()
  })

  it('typing x1 during doublers, then cancelling doublers, stays at x1', () => {
    let g = setNextMultiplier(addDoublers(buildSampleGame(), 2), 1)
    expect(gameStatus(g).multiplier).toBe(1)
    g = setDoublers(g, 0)
    expect(gameStatus(g).multiplier).toBe(1)
    expect(draftNextHand(g).passes).toBe(0)
  })

  it('after a hand is scored the multiplier resets: x2 if doublers remain, otherwise x1', () => {
    let g = setNextMultiplier(addDoublers(buildSampleGame(), 2), 4)
    g = scoreNext(g)
    expect(lastEntry(g).multiplier).toBe(4)
    expect(gameStatus(g)).toMatchObject({ multiplier: 2, doublersLeft: 1 })
    g = setNextMultiplier(g, 6)
    g = scoreNext(g)
    expect(gameStatus(g)).toMatchObject({ multiplier: 1, doublersLeft: 0 })
  })

  it('2. three doublers count down only when hands are scored', () => {
    let g = addDoublers(buildSampleGame(), 3)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 3, multiplier: 2 })

    g = scoreNext(g)
    expect(lastEntry(g).multiplier).toBe(2)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 2, multiplier: 2 })

    g = addOneToNextMultiplier(g)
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
    const g = addOneToNextMultiplier(addDoublers(buildSampleGame(), 2))
    const paid = recordPayment(g, 'NA', 'CU', 100)
    expect(gameStatus(paid)).toEqual(gameStatus(g))
  })
})

describe('SPEC 6.2 status bar text', () => {
  it('1. tapping the multiplier: x2 DOUBLER, x3 TRIPLER, set back to x2, then x1 (no badge) after scoring', () => {
    let g = scoreNext(buildSampleGame())
    expect(statusLine(g)).toBe('Hand 8 · Dealer: Commy · x1')
    g = addOneToNextMultiplier(g)
    expect(statusLine(g)).toBe('Hand 8 · Dealer: Commy · x2 DOUBLER')
    g = addOneToNextMultiplier(g)
    expect(statusLine(g)).toBe('Hand 8 · Dealer: Commy · x3 TRIPLER')
    g = setNextMultiplier(g, 2)
    expect(statusLine(g)).toBe('Hand 8 · Dealer: Commy · x2 DOUBLER')
    g = scoreNext(g)
    expect(statusLine(g)).toBe('Hand 9 · Dealer: Nacho · x1')
  })

  it('2. doublers left shows the countdown and hides at 0', () => {
    let g = addDoublers(scoreNext(buildSampleGame()), 3)
    expect(statusLine(g)).toBe('Hand 8 · Dealer: Commy · x2 DOUBLER · Doublers left: 3')
    g = scoreNext(g)
    expect(statusLine(g)).toBe('Hand 9 · Dealer: Nacho · x2 DOUBLER · Doublers left: 2')
    g = addOneToNextMultiplier(g)
    expect(statusLine(g)).toBe('Hand 9 · Dealer: Nacho · x3 TRIPLER · Doublers left: 2')
    g = scoreNext(g)
    expect(statusLine(g)).toBe('Hand 10 · Dealer: Curran · x2 DOUBLER · Doublers left: 1')
    g = scoreNext(g)
    expect(statusLine(g)).toBe('Hand 11 · Dealer: Nicki · x1')
    expect(statusBar(g)).toMatchObject({ multiplier: 'x1', raised: false, doublers: null })
  })

  it('3. with 1 doubler left, +5 → "Doublers left: 6"', () => {
    const g = addDoublers(setDoublers(buildSampleGame(), 1), 5)
    expect(statusBar(g).doublers).toBe('Doublers left: 6')
  })

  it('the example from the request: x3 TRIPLER with 2 doublers left', () => {
    const g = addOneToNextMultiplier(addDoublers(scoreNext(buildSampleGame()), 2))
    expect(statusLine(g)).toBe('Hand 8 · Dealer: Commy · x3 TRIPLER · Doublers left: 2')
  })

  it('badge names: DOUBLER, TRIPLER, QUADRUPLER, then just the number', () => {
    expect(multiplierBadge(1)).toBeNull()
    expect(multiplierBadge(2)).toBe('x2 DOUBLER')
    expect(multiplierBadge(3)).toBe('x3 TRIPLER')
    expect(multiplierBadge(4)).toBe('x4 QUADRUPLER')
    expect(multiplierBadge(5)).toBe('x5')
    expect(multiplierBadge(6)).toBe('x6')
  })
})

describe('Doublers box', () => {
  it('"+1 round" = one doubler per active player', () => {
    const g = buildSampleGame()
    expect(doublersPerRound(g)).toBe(7)
    expect(addDoublers(g, doublersPerRound(g)).doublersLeft).toBe(7)
    const oneLeft = leaveGame(g, 'ST')
    expect(doublersPerRound(oneLeft)).toBe(6)
  })

  it('the number pad accepts 0 (cancel) and up, not negatives or fractions', () => {
    expect(checkDoublers(0).ok).toBe(true)
    expect(checkDoublers(12).ok).toBe(true)
    expect(checkDoublers(-1)).toEqual({ ok: false, reason: 'Doublers must be a whole number, 0 or more' })
    expect(checkDoublers(2.5).ok).toBe(false)
  })

  it('setting the count to 0 cancels doublers but keeps passes', () => {
    const g = setDoublers(addOneToNextMultiplier(addDoublers(buildSampleGame(), 3)), 0)
    expect(gameStatus(g)).toMatchObject({ doublersLeft: 0, multiplier: 2, passes: 1 })
  })
})

describe('blank rows for doublers to come', () => {
  it('none when no doublers are left', () => {
    expect(upcomingDoublerRows(buildSampleGame())).toEqual([])
  })

  it('one x2 row per doubler left, numbered with the hands to come', () => {
    const g = addDoublers(buildSampleGame(), 3) // hand 7 is next
    expect(upcomingDoublerRows(g)).toEqual([
      { handNumber: 7, code: 'x2' },
      { handNumber: 8, code: 'x2' },
      { handNumber: 9, code: 'x2' },
    ])
  })

  it('each scored hand fills the next blank row', () => {
    let g = addDoublers(buildSampleGame(), 3)
    g = scoreNext(g)
    expect(lastEntry(g)).toMatchObject({ handNumber: 7, multiplier: 2 })
    expect(upcomingDoublerRows(g).map((r) => r.handNumber)).toEqual([8, 9])
    g = scoreNext(scoreNext(g))
    expect(upcomingDoublerRows(g)).toEqual([])
  })

  it('payments don’t use up a blank row', () => {
    const g = recordPayment(addDoublers(buildSampleGame(), 2), 'NA', 'CU', 100)
    expect(upcomingDoublerRows(g).map((r) => r.handNumber)).toEqual([7, 8])
  })
})
