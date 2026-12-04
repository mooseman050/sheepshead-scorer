import { describe, expect, it } from 'vitest'
import { scoreHand } from './scoring'
import type { HandEntry, HandResult, Role } from './types'

/** A 7-player hand: A picks, B is partner (unless alone), C D E defend, F G sit. */
function hand(result: HandResult, bump: boolean, alone: boolean, multiplier = 1): HandEntry {
  const roles: Record<string, Role> = {
    A: 'picker',
    B: alone ? 'defender' : 'partner',
    C: 'defender',
    D: 'defender',
    E: 'defender',
    F: 'sitting',
    G: 'sitting',
  }
  return { kind: 'hand', handNumber: 1, dealerId: 'F', roles, result, bump, multiplier, passes: 0 }
}

describe('hand scoring: the full table in SPEC 3.5 (x1)', () => {
  // [result, bump, picker, picker alone, partner, each defender]
  const table: [HandResult, boolean, number, number, number, number][] = [
    ['normal', false, 2, 4, 1, -1],
    ['noSchneider', false, 4, 8, 2, -2],
    ['trickless', false, 6, 12, 3, -3],
    ['normal', true, -4, -8, -2, 2],
    ['noSchneider', true, -8, -16, -4, 4],
    ['trickless', true, -12, -24, -6, 6],
  ]

  for (const [result, bump, picker, pickerAlone, partner, defender] of table) {
    const name = `${bump ? 'Bump' : 'Win'}, ${result}`

    it(`${name}, with a partner`, () => {
      expect(scoreHand(hand(result, bump, false))).toEqual({
        A: picker, B: partner, C: defender, D: defender, E: defender, F: 0, G: 0,
      })
    })

    it(`${name}, picker alone`, () => {
      expect(scoreHand(hand(result, bump, true))).toEqual({
        A: pickerAlone, B: defender, C: defender, D: defender, E: defender, F: 0, G: 0,
      })
    })
  }
})

describe('hand scoring: multiplier (SPEC 3.6)', () => {
  it('x2 bumped hand: picker −8, partner −4, defenders +4', () => {
    const c = scoreHand(hand('normal', true, false, 2))
    expect([c.A, c.B, c.C, c.D, c.E]).toEqual([-8, -4, 4, 4, 4])
  })

  it('more alone-loss tests (SPEC 6.1): alone, Bump NS, x1 → picker −16, defenders +4', () => {
    const c = scoreHand(hand('noSchneider', true, true, 1))
    expect([c.A, c.B, c.C, c.D, c.E]).toEqual([-16, 4, 4, 4, 4])
  })

  it('alone, Bump TL, x2 → picker −48, defenders +12', () => {
    const c = scoreHand(hand('trickless', true, true, 2))
    expect([c.A, c.B, c.C, c.D, c.E]).toEqual([-48, 12, 12, 12, 12])
  })

  it('sitting players score exactly 0 (not −0)', () => {
    const c = scoreHand(hand('normal', true, false, 3))
    expect(Object.is(c.F, 0)).toBe(true)
  })
})
