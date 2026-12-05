// Venmo payouts (SPEC 5.6): building the link inside the QR code.
import { describe, expect, it } from 'vitest'
import { venmoAmount, venmoNote, venmoPayLink } from './venmo'

describe('the note', () => {
  it('is "Sheepshead" and the day of the game', () => {
    expect(venmoNote('2026-12-04')).toBe('Sheepshead Dec 4')
    expect(venmoNote('2027-01-11')).toBe('Sheepshead Jan 11')
  })
})

describe('the amount', () => {
  it('is dollars with two decimals and no $', () => {
    expect(venmoAmount(750)).toBe('7.50')
    expect(venmoAmount(200)).toBe('2.00')
    expect(venmoAmount(25)).toBe('0.25')
    expect(venmoAmount(1)).toBe('0.01')
    expect(venmoAmount(12_345)).toBe('123.45')
  })
})

describe('the Venmo link', () => {
  it('matches the example in the spec', () => {
    expect(venmoPayLink('big-p', 750, 'Sheepshead Dec 4')).toBe(
      'https://venmo.com/big-p?txn=pay&amount=7.50&note=Sheepshead%20Dec%204',
    )
  })

  it('writes spaces in the note as %20 (never +), and other odd characters safely', () => {
    expect(venmoPayLink('nacho', 200, 'Sheepshead Dec 11')).toBe(
      'https://venmo.com/nacho?txn=pay&amount=2.00&note=Sheepshead%20Dec%2011',
    )
    expect(venmoPayLink('nacho', 200, '  Cards & beer #2 ')).toBe(
      'https://venmo.com/nacho?txn=pay&amount=2.00&note=Cards%20%26%20beer%20%232',
    )
  })

  it('works with whole dollars and quarters', () => {
    expect(venmoPayLink('nacho', 1_000, 'x')).toContain('amount=10.00&')
    expect(venmoPayLink('nacho', 125, 'x')).toContain('amount=1.25&')
  })

  it('keeps the username as typed: letters, numbers, - and _, capitals too', () => {
    expect(venmoPayLink('Big_P-2', 500, 'x')).toBe('https://venmo.com/Big_P-2?txn=pay&amount=5.00&note=x')
  })

  it('drops an @ and spaces from the username', () => {
    expect(venmoPayLink('@commy', 500, 'x')).toBe('https://venmo.com/commy?txn=pay&amount=5.00&note=x')
    expect(venmoPayLink(' @@com my ', 500, 'x')).toBe('https://venmo.com/commy?txn=pay&amount=5.00&note=x')
  })

  it('gives no link without a username or without an amount', () => {
    expect(venmoPayLink('', 500, 'x')).toBeNull()
    expect(venmoPayLink(' @ ', 500, 'x')).toBeNull()
    expect(venmoPayLink('nacho', 0, 'x')).toBeNull()
    expect(venmoPayLink('nacho', -200, 'x')).toBeNull()
    expect(venmoPayLink('nacho', Number.NaN, 'x')).toBeNull()
  })
})
