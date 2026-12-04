// Hand checks (SPEC 5.4).
import { describe, expect, it } from 'vitest'
import { recordHand, recordPayment } from './game'
import { buildSampleGame, nextHand } from './sampleGame'
import { checkHand, checkPayment } from './validation'
import { SAMPLE_PLAYERS } from './sampleGame'

const game = buildSampleGame()
// Hand 7 defaults: CO NA CU NI ST play; OS and BP sit.
const base = () => nextHand(game, 'NA', 'CU', 'normal', false)

describe('hand checks', () => {
  it('a hand with 5 in, one picker and one partner is fine', () => {
    expect(checkHand(base())).toEqual({ ok: true })
  })

  it('a picker alone (no partner) is fine', () => {
    expect(checkHand(nextHand(game, 'NA', null, 'normal', false))).toEqual({ ok: true })
  })

  it('no picker → "Pick a picker"', () => {
    const h = base()
    h.roles.NA = 'defender'
    expect(checkHand(h)).toEqual({ ok: false, reason: 'Pick a picker' })
  })

  it('6 players in → "6 players are in — mark one as sitting"', () => {
    const h = base()
    h.roles.OS = 'defender'
    expect(checkHand(h)).toEqual({ ok: false, reason: '6 players are in — mark one as sitting' })
  })

  it('7 players in → "mark 2 as sitting"', () => {
    const h = base()
    h.roles.OS = 'defender'
    h.roles.BP = 'defender'
    expect(checkHand(h)).toEqual({ ok: false, reason: '7 players are in — mark 2 as sitting' })
  })

  it('4 players in → "Only 4 players are in — need 1 more"', () => {
    const h = base()
    h.roles.ST = 'sitting'
    expect(checkHand(h)).toEqual({ ok: false, reason: 'Only 4 players are in — need 1 more' })
  })

  it('two pickers', () => {
    const h = base()
    h.roles.CO = 'picker'
    expect(checkHand(h)).toEqual({ ok: false, reason: '2 pickers are marked — only one allowed' })
  })

  it('two partners', () => {
    const h = base()
    h.roles.CO = 'partner'
    expect(checkHand(h)).toEqual({ ok: false, reason: '2 partners are marked — only one allowed' })
  })

  it('the player count is checked before the picker', () => {
    const h = base()
    h.roles.NA = 'defender'
    h.roles.OS = 'defender'
    expect(checkHand(h)).toEqual({ ok: false, reason: '6 players are in — mark one as sitting' })
  })

  it('multiplier must be a whole number of at least 1', () => {
    expect(checkHand({ ...base(), multiplier: 0 }).ok).toBe(false)
    expect(checkHand({ ...base(), multiplier: 1.5 }).ok).toBe(false)
  })

  it('recordHand refuses an invalid hand with the same reason', () => {
    const h = base()
    h.roles.NA = 'defender'
    expect(() => recordHand(game, h)).toThrow('Pick a picker')
  })
})

describe('payment checks', () => {
  it('a normal payment is fine', () => {
    expect(checkPayment({ kind: 'payment', fromId: 'BP', toId: 'CO', amountCents: 200 }, SAMPLE_PLAYERS))
      .toEqual({ ok: true })
  })

  it('refuses paying yourself, $0, and unknown players', () => {
    expect(() => recordPayment(game, 'CO', 'CO', 100)).toThrow('A player can’t pay themselves')
    expect(() => recordPayment(game, 'CO', 'NA', 0)).toThrow('Enter an amount more than $0')
    expect(() => recordPayment(game, 'CO', 'XX', 100)).toThrow('Choose who pays and who gets paid')
  })

  it('requires $0.25 steps', () => {
    for (const cents of [10, 110, 199, 201]) {
      expect(() => recordPayment(game, 'CO', 'NA', cents)).toThrow('Payments go in steps of $0.25')
    }
    for (const cents of [25, 50, 125, 575]) {
      expect(() => recordPayment(game, 'CO', 'NA', cents)).not.toThrow()
    }
  })
})
