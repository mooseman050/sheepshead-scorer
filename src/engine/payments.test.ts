// The payment form (SPEC 3.9, 5.6) and the SPEC 6.1 payment.
import { describe, expect, it } from 'vitest'
import { recordPayment } from './game'
import { scoreGrid } from './grid'
import { centsToDollarsText, checkPaymentForm, parseDollars, previewPayment, QUICK_PAYMENT_CENTS } from './payments'
import { buildSampleGame, SAMPLE_PLAYERS } from './sampleGame'
import { currentTotals, formatMoney, runningTotals } from './totals'

const ORDER = SAMPLE_PLAYERS.map((p) => p.id) // CO NA CU NI ST OS BP

describe('typing an amount', () => {
  it('reads dollars into cents', () => {
    expect(parseDollars('2')).toEqual({ ok: true, cents: 200 })
    expect(parseDollars('2.5')).toEqual({ ok: true, cents: 250 })
    expect(parseDollars('$2.25')).toEqual({ ok: true, cents: 225 })
    expect(parseDollars(' .75 ')).toEqual({ ok: true, cents: 75 })
    expect(parseDollars('10.')).toEqual({ ok: true, cents: 1000 })
  })

  it('explains what’s wrong', () => {
    expect(parseDollars('')).toEqual({ ok: false, reason: 'Enter an amount' })
    expect(parseDollars('abc')).toEqual({ ok: false, reason: 'Type an amount like 2 or 2.50' })
    expect(parseDollars('.')).toEqual({ ok: false, reason: 'Type an amount like 2 or 2.50' })
    expect(parseDollars('-2')).toEqual({ ok: false, reason: 'Type an amount like 2 or 2.50' })
    expect(parseDollars('1.255').ok).toBe(false)
  })

  it('quick buttons are $1, $2 and $5; amounts show as 2.00 for editing', () => {
    expect(QUICK_PAYMENT_CENTS).toEqual([100, 200, 500])
    expect(centsToDollarsText(200)).toBe('2.00')
    expect(centsToDollarsText(125)).toBe('1.25')
  })
})

describe('the payment form', () => {
  const players = SAMPLE_PLAYERS

  it('asks for who pays, who gets paid, then the amount', () => {
    expect(checkPaymentForm(null, null, '2', players)).toEqual({ ok: false, reason: 'Choose who pays' })
    expect(checkPaymentForm('BP', null, '2', players)).toEqual({ ok: false, reason: 'Choose who gets paid' })
    expect(checkPaymentForm('BP', 'CO', '', players)).toEqual({ ok: false, reason: 'Enter an amount' })
  })

  it('refuses $0, paying yourself, and amounts not in $0.25 steps', () => {
    expect(checkPaymentForm('BP', 'CO', '0', players)).toEqual({ ok: false, reason: 'Enter an amount more than $0' })
    expect(checkPaymentForm('BP', 'BP', '2', players).ok).toBe(false)
    expect(checkPaymentForm('BP', 'CO', '1.10', players)).toEqual({
      ok: false, reason: 'Payments go in steps of $0.25 (like $1.00, $1.25, $1.50)',
    })
  })

  it('preview: Big P pays Commy $2 → Big P +8, Commy −8', () => {
    const form = checkPaymentForm('BP', 'CO', '2', players)
    expect(form).toEqual({ ok: true, payment: { kind: 'payment', fromId: 'BP', toId: 'CO', amountCents: 200 } })
    if (!form.ok) return
    expect(previewPayment(form.payment)).toEqual([
      { playerId: 'BP', change: 8 },
      { playerId: 'CO', change: -8 },
    ])
  })
})

describe('SPEC 6.1 payment: Big P pays Commy $2.00', () => {
  const game = buildSampleGame()
  const beforePayment = { ...game, entries: game.entries.slice(0, 6) }

  it('entered through the form, it gives the same totals as the spec', () => {
    const form = checkPaymentForm('BP', 'CO', '$2.00', game.players)
    if (!form.ok) throw new Error(form.reason)
    const { fromId, toId, amountCents } = form.payment
    const g = recordPayment(beforePayment, fromId, toId, amountCents)
    const totals = currentTotals(g)
    expect(ORDER.map((id) => totals[id])).toEqual([2, 13, 4, 4, -4, 3, -22])
  })

  it('every row still adds up to 0', () => {
    for (const row of runningTotals(game)) {
      expect(Object.values(row.totals).reduce((a, b) => a + b, 0)).toBe(0)
    }
  })

  it('money totals after the payment', () => {
    const totals = currentTotals(game)
    expect(ORDER.map((id) => formatMoney(totals[id]))).toEqual([
      '$0.50', '$3.25', '$1.00', '$1.00', '−$1.00', '$0.75', '−$5.50',
    ])
    // Money adds up to $0 too.
    expect(Object.values(totals).reduce((a, b) => a + b, 0)).toBe(0)
  })

  it('shows in the grid as "$", labeled who paid whom', () => {
    const row = scoreGrid(game)[6]
    expect(row).toMatchObject({ kind: 'payment', code: '$', note: 'BP → CO $2.00', handNumber: null })
  })
})
