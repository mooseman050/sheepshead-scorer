// Settling up after the game (SPEC 5.7, 5.15): payments on past games,
// "Settled" / "still owed", and "Who owes what" across past games.
import { describe, expect, it } from 'vitest'
import {
  addLatePayment,
  balanceLine,
  createGame,
  currentTotals,
  editLatePayment,
  formatMoney,
  isLatePayment,
  paymentNote,
  recordHand,
  removeLatePayment,
  scoreGrid,
  settledLabel,
  shortDate,
  startLatePayment,
  stillOwedCents,
  whoOwesWhat,
  type Game,
  type PaymentEntry,
} from '.'
import { buildSampleGame, nextHand, SAMPLE_PLAYERS } from './sampleGame'

const pay = (fromId: string, toId: string, amountCents: number): PaymentEntry => ({ kind: 'payment', fromId, toId, amountCents })
const withProfileIds = (game: Game): Game => ({ ...game, players: game.players.map((p) => ({ ...p, profileId: p.id })) })

// SPEC 6.1 after the payment: Commy $0.50, Nacho $3.25, Curran $1.00, Nicki $1.00, Steph −$1.00, OS $0.75, Big P −$5.50.
const dec3 = withProfileIds(buildSampleGame())

/** A second night (Dec 11): one hand, Big P picks alone and is bumped: Big P −8 (−$2.00), four defenders +2 ($0.50). */
function dec11(): Game {
  let g = withProfileIds(createGame(SAMPLE_PLAYERS, '2026-12-11'))
  // Commy deals; Commy and Big P would sit, so Big P plays and Steph sits instead.
  const hand = nextHand(g, 'NA', null, 'normal', false)
  const roles = { ...hand.roles, BP: 'picker' as const, NA: 'defender' as const, ST: 'sitting' as const }
  g = recordHand(g, { ...hand, roles, bump: true })
  return g
}

describe('payments on past games (SPEC 5.7)', () => {
  it('a late payment is its own row, dated: “BP → CO $2.00 · paid Dec 6”', () => {
    const after = addLatePayment(dec3, pay('BP', 'CO', 200), '2026-12-06')
    const last = after.entries[after.entries.length - 1]
    expect(isLatePayment(last)).toBe(true)
    expect(paymentNote(last as PaymentEntry, after.players)).toBe('BP → CO $2.00 · paid Dec 6')
    const rows = scoreGrid(after)
    expect(rows[rows.length - 1].note).toBe('BP → CO $2.00 · paid Dec 6')
    expect(formatMoney(currentTotals(after).BP)).toBe('−$3.50')
  })

  it('payments made during the game keep their plain row', () => {
    const inGame = dec3.entries[dec3.entries.length - 1] as PaymentEntry
    expect(isLatePayment(inGame)).toBe(false)
    expect(paymentNote(inGame, dec3.players)).toBe('BP → CO $2.00')
  })

  it('only late payments can be changed or removed; hands and the game’s own payments stay locked', () => {
    const after = addLatePayment(dec3, pay('BP', 'CO', 200), '2026-12-06')
    const i = after.entries.length - 1
    const edited = editLatePayment(after, i, pay('BP', 'NA', 300))
    expect(edited.entries[i]).toEqual({ kind: 'payment', fromId: 'BP', toId: 'NA', amountCents: 300, paidOn: '2026-12-06' })
    expect(removeLatePayment(after, i).entries).toEqual(dec3.entries)
    expect(() => editLatePayment(after, i - 1, pay('BP', 'NA', 300))).toThrow(/after the game/)
    expect(() => removeLatePayment(after, 0)).toThrow(/after the game/)
  })

  it('the usual payment checks apply ($0.25 steps, not to yourself)', () => {
    expect(() => addLatePayment(dec3, pay('BP', 'CO', 210), '2026-12-06')).toThrow(/0.25/)
    expect(() => addLatePayment(dec3, pay('BP', 'BP', 200), '2026-12-06')).toThrow(/themselves/)
  })

  it('shortDate', () => {
    expect(shortDate('2026-12-06')).toBe('Dec 6')
    expect(shortDate('2027-01-15')).toBe('Jan 15')
  })
})

describe('Settled or still owed (Past Games list)', () => {
  it('SPEC 6.1 still owes $6.50 (Steph $1.00 + Big P $5.50)', () => {
    expect(stillOwedCents(dec3)).toBe(650)
    expect(settledLabel(dec3)).toBe('$6.50 still owed')
  })

  it('once everyone has paid it’s Settled', () => {
    const payments: [string, string, number][] = [
      ['BP', 'NA', 325],
      ['BP', 'CU', 100],
      ['BP', 'NI', 100],
      ['BP', 'CO', 25],
      ['ST', 'CO', 25],
      ['ST', 'OS', 75],
    ]
    let g = dec3
    for (const [from, to, cents] of payments.slice(0, 2)) g = addLatePayment(g, pay(from, to, cents), '2026-12-06')
    expect(settledLabel(g)).toBe('$2.25 still owed')
    for (const [from, to, cents] of payments.slice(2)) g = addLatePayment(g, pay(from, to, cents), '2026-12-07')
    expect(settledLabel(g)).toBe('Settled')
  })

  it('a game with nobody behind is Settled', () => {
    expect(settledLabel(createGame(SAMPLE_PLAYERS, '2026-12-04'))).toBe('Settled')
  })
})

describe('Who owes what (SPEC 5.15)', () => {
  const games = [
    { pastId: 'g-dec3', game: dec3 },
    { pastId: 'g-dec11', game: dec11() },
  ]

  it('adds up each player’s unpaid balances across past games, with the breakdown by game', () => {
    const { owes, owed } = whoOwesWhat(games)
    const bp = owes.find((p) => p.key === 'BP')!
    expect(bp.cents).toBe(-750)
    expect(bp.games.map((g) => [g.pastId, g.cents])).toEqual([
      ['g-dec3', -550],
      ['g-dec11', -200],
    ])
    expect(balanceLine(bp)).toBe('Big P owes $7.50 total: $5.50 from Dec 3, $2.00 from Dec 11')
    // Most owed first.
    expect(owes.map((p) => p.key)).toEqual(['BP', 'ST'])
    expect(owed[0].key).toBe('NA')
  })

  it('includes who is owed money too, and marks a game that goes the other way', () => {
    const { owes, owed } = whoOwesWhat(games)
    // Steph: −$1.00 on Dec 3, sat out Dec 11.
    expect(balanceLine(owes.find((p) => p.key === 'ST')!)).toBe('Steph owes $1.00 total: $1.00 from Dec 3')
    // Nacho: +$3.25 on Dec 3, +$0.50 on Dec 11.
    expect(balanceLine(owed.find((p) => p.key === 'NA')!)).toBe('Nacho is owed $3.75 total: $3.25 from Dec 3, $0.50 from Dec 11')
  })

  it('everything owed adds up to everything due (every game adds up to zero)', () => {
    const { owes, owed } = whoOwesWhat(games)
    const sum = (list: { cents: number }[]) => list.reduce((s, p) => s + p.cents, 0)
    expect(sum(owes) + sum(owed)).toBe(0)
  })

  it('late payments count: a payment settles that game’s balance', () => {
    const paid = addLatePayment(dec3, pay('BP', 'NA', 550), '2026-12-06')
    const { owes } = whoOwesWhat([{ pastId: 'g-dec3', game: paid }])
    expect(owes.find((p) => p.key === 'BP')).toBeUndefined()
  })

  it('a player who owes in one game and is owed in another is added up, both games shown', () => {
    const paidBack = addLatePayment(dec11(), pay('BP', 'CO', 400), '2026-12-12') // Big P overpaid: +$2.00 on Dec 11
    const all = whoOwesWhat([
      { pastId: 'g-dec3', game: dec3 },
      { pastId: 'g-dec11', game: paidBack },
    ])
    const bp = all.owes.find((p) => p.key === 'BP')!
    expect(balanceLine(bp)).toBe('Big P owes $3.50 total: $5.50 from Dec 3, is owed $2.00 from Dec 11')
  })

  it('nobody owes anything: empty lists', () => {
    expect(whoOwesWhat([{ pastId: 'x', game: createGame(SAMPLE_PLAYERS, '2026-12-04') }])).toEqual({ owes: [], owed: [], even: [] })
  })
})

describe('tapping a line opens that game’s payment form, filled in', () => {
  it('someone who owes pays the player owed the most there, the full amount', () => {
    expect(startLatePayment(dec3, 'BP')).toEqual({ fromId: 'BP', toId: 'NA', amountCents: 550 })
  })
  it('someone who is owed is paid by the player who owes the most, up to what’s owed', () => {
    expect(startLatePayment(dec3, 'CO')).toEqual({ fromId: 'BP', toId: 'CO', amountCents: 50 })
  })
  it('someone even: nothing filled in', () => {
    expect(startLatePayment(createGame(SAMPLE_PLAYERS, '2026-12-04'), 'CO')).toEqual({ fromId: null, toId: null, amountCents: 0 })
  })
})
