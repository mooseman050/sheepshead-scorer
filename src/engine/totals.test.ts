// Money and payments (SPEC 3.8, 3.9).
import { describe, expect, it } from 'vitest'
import { editPayment, recordPayment, removePayment } from './game'
import { buildSampleGame } from './sampleGame'
import { currentTotals, formatMoney, paymentChanges } from './totals'

describe('money', () => {
  it('$0.25 per point, with a real minus sign for negatives', () => {
    expect(formatMoney(7)).toBe('$1.75')
    expect(formatMoney(-2)).toBe('−$0.50')
    expect(formatMoney(0)).toBe('$0.00')
    expect(formatMoney(-22)).toBe('−$5.50')
  })

  it('Mike pays Dan $2 → Mike +8, Dan −8', () => {
    expect(paymentChanges({ kind: 'payment', fromId: 'Mike', toId: 'Dan', amountCents: 200 }))
      .toEqual({ Mike: 8, Dan: -8 })
  })
})

describe('payment rows can be edited or removed', () => {
  const game = buildSampleGame()

  it('removing the $2 payment puts Commy and Big P back', () => {
    const g = removePayment(game, 6)
    expect(currentTotals(g)).toMatchObject({ CO: 10, BP: -30 })
  })

  it('editing it to $1 halves the change', () => {
    const g = editPayment(game, 6, { kind: 'payment', fromId: 'BP', toId: 'CO', amountCents: 100 })
    expect(currentTotals(g)).toMatchObject({ CO: 6, BP: -26 })
  })

  it('hands can’t be removed with removePayment', () => {
    expect(() => removePayment(game, 0)).toThrow('That row is not a payment')
  })

  it('a new payment adds its own row', () => {
    const g = recordPayment(game, 'NA', 'CU', 125)
    expect(g.entries).toHaveLength(8)
    expect(currentTotals(g)).toMatchObject({ NA: 18, CU: -1 })
  })
})
