import { describe, expect, it } from 'vitest'
import { buildSampleGame } from './sampleGame'
import { scoreHand } from './scoring'
import { paymentChanges, runningTotals } from './totals'
import type { HandEntry, HandResult, Role } from './types'

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)

describe('every hand and payment adds up to zero (SPEC 3.5 rule check)', () => {
  const results: HandResult[] = ['normal', 'noSchneider', 'trickless']

  for (const result of results) {
    for (const bump of [false, true]) {
      for (const alone of [false, true]) {
        for (const multiplier of [1, 2, 3, 4, 7]) {
          it(`${result}, bump=${bump}, alone=${alone}, x${multiplier}`, () => {
            const roles: Record<string, Role> = {
              A: 'sitting', B: 'picker', C: alone ? 'defender' : 'partner',
              D: 'defender', E: 'defender', F: 'defender', G: 'sitting', H: 'sitting',
            }
            const hand: HandEntry = {
              kind: 'hand', handNumber: 1, dealerId: 'A', roles, result, bump, multiplier, passes: 0,
            }
            expect(sum(scoreHand(hand))).toBe(0)
          })
        }
      }
    }
  }

  it('payments add up to zero', () => {
    for (const cents of [25, 100, 200, 575, 1000, 10]) {
      expect(sum(paymentChanges({ kind: 'payment', fromId: 'A', toId: 'B', amountCents: cents }))).toBe(0)
    }
  })

  it('every row of the SPEC 6.1 game, and the running totals, add up to zero', () => {
    for (const row of runningTotals(buildSampleGame())) {
      expect(sum(row.changes)).toBe(0)
      expect(sum(row.totals)).toBe(0)
    }
  })
})
