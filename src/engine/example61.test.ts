// SPEC 6.1: the worked scoring example.
import { describe, expect, it } from 'vitest'
import { draftNextHand, editHand, entryCode } from './game'
import { buildSampleGame, nextHand, SAMPLE_PLAYERS } from './sampleGame'
import { formatMoney, runningTotals } from './totals'
import type { HandEntry, PlayerId } from './types'

const ORDER = SAMPLE_PLAYERS.map((p) => p.id) // CO NA CU NI ST OS BP
const inOrder = (r: Record<PlayerId, number>) => ORDER.map((id) => r[id])
const sitters = (h: HandEntry) => ORDER.filter((id) => h.roles[id] === 'sitting')

describe('SPEC 6.1 worked example', () => {
  const game = buildSampleGame()
  const rows = runningTotals(game)

  //            dealer, sitting,       code,     change (CO NA CU NI ST OS BP),  totals after
  const expected: [string | null, string[], string, number[], number[]][] = [
    ['CO', ['CO', 'BP'], '', [0, 2, -1, 1, -1, -1, 0], [0, 2, -1, 1, -1, -1, 0]],
    ['NA', ['CO', 'NA'], 'B', [0, 0, -4, 2, 2, -2, 2], [0, 2, -5, 3, 1, -3, 2]],
    ['CU', ['NA', 'CU'], 'x2 NS', [8, 0, 0, 4, -4, -4, -4], [8, 2, -5, 7, -3, -7, -2]],
    ['NI', ['CU', 'NI'], '', [-1, -1, 0, 0, -1, 4, -1], [7, 1, -5, 7, -4, -3, -3]],
    ['ST', ['NI', 'ST'], 'x3 B', [6, 6, 6, 0, 0, 6, -24], [13, 7, 1, 7, -4, 3, -27]],
    ['OS', ['ST', 'OS'], 'TL', [-3, 6, 3, -3, 0, 0, -3], [10, 13, 4, 4, -4, 3, -30]],
    [null, [], '$', [-8, 0, 0, 0, 0, 0, 8], [2, 13, 4, 4, -4, 3, -22]],
  ]

  it('has six hands and one payment', () => {
    expect(rows).toHaveLength(7)
  })

  expected.forEach(([dealer, sit, code, change, totals], i) => {
    it(`row ${i < 6 ? `hand ${i + 1}` : '$'}: dealer, sitters, code, change and totals`, () => {
      const row = rows[i]
      if (row.entry.kind === 'hand') {
        expect(row.entry.handNumber).toBe(i + 1)
        expect(row.entry.dealerId).toBe(dealer)
        expect(sitters(row.entry)).toEqual(sit)
      } else {
        expect(row.entry.kind).toBe('payment')
      }
      expect(entryCode(row.entry)).toBe(code)
      expect(inOrder(row.changes)).toEqual(change)
      expect(inOrder(row.totals)).toEqual(totals)
    })
  })

  it('money after the payment', () => {
    expect(inOrder(rows[6].totals).map(formatMoney)).toEqual([
      '$0.50', '$3.25', '$1.00', '$1.00', '−$1.00', '$0.75', '−$5.50',
    ])
  })

  it('hand 7 defaults: Big P deals, Big P and OS sit, x1', () => {
    const h7 = draftNextHand(game)
    expect(h7.handNumber).toBe(7)
    expect(h7.dealerId).toBe('BP')
    expect(sitters(h7)).toEqual(['OS', 'BP'])
    expect(h7.multiplier).toBe(1)
    expect(h7.result).toBe('normal')
    expect(h7.bump).toBe(false)
    expect(ORDER.filter((id) => h7.roles[id] === 'defender')).toEqual(['CO', 'NA', 'CU', 'NI', 'ST'])
  })

  it('edit test: hand 2 changed to Win Normal recalculates rows 2 to the end', () => {
    const original = game.entries[1] as HandEntry
    const edited = editHand(game, 1, { ...original, bump: false })
    const newRows = runningTotals(edited)

    expect(inOrder(newRows[1].changes)).toEqual([0, 0, 2, -1, -1, 1, -1])
    // Row 1 is unchanged; every later row moves by the same difference.
    expect(inOrder(newRows[0].totals)).toEqual(inOrder(rows[0].totals))
    const diff = [0, 0, 6, -3, -3, 3, -3]
    for (let i = 1; i < rows.length; i++) {
      expect(inOrder(newRows[i].totals)).toEqual(inOrder(rows[i].totals).map((t, j) => t + diff[j]))
    }
    expect(inOrder(newRows[6].totals)).toEqual([2, 13, 10, 1, -7, 6, -25])
    // The original game is not changed by editing.
    expect(inOrder(runningTotals(game)[6].totals)).toEqual([2, 13, 4, 4, -4, 3, -22])
  })

  it('editing keeps the hand number and refuses an invalid hand', () => {
    const original = game.entries[1] as HandEntry
    const edited = editHand(game, 1, { ...original, handNumber: 99 })
    expect((edited.entries[1] as HandEntry).handNumber).toBe(2)
    const noPicker = nextHand(game, 'CO', null, 'normal', false)
    noPicker.roles = { ...noPicker.roles, CO: 'defender' }
    expect(() => editHand(game, 1, noPicker)).toThrow('Pick a picker')
    expect(() => editHand(game, 6, original)).toThrow('That row is not a hand')
  })
})
