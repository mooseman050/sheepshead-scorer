// SPEC 5.3 score grid and editing, checked against the worked example in SPEC 6.1.
import { describe, expect, it } from 'vitest'
import { addPlayerToGame } from './players'
import { editHand, leaveGame, recordHand, recordPayment, rejoinGame } from './game'
import {
  activeByEntry,
  editChangesPoints,
  handForEdit,
  playersAtHand,
  scoreGrid,
  totalsBefore,
  type GridCell,
} from './grid'
import { setDealer, setResult } from './handDraft'
import { buildSampleGame, nextHand, SAMPLE_PLAYERS } from './sampleGame'
import { runningTotals } from './totals'
import type { HandEntry, PlayerId } from './types'

const ORDER = SAMPLE_PLAYERS.map((p) => p.id) // CO NA CU NI ST OS BP
const inOrder = <T,>(r: Record<PlayerId, T>) => ORDER.map((id) => r[id])

/** A cell as a short string: tone plus markers, e.g. "up P", "out d". */
const short = (c: GridCell) =>
  [c.tone, c.dealer ? 'd' : '', c.picker ? 'P' : '', c.partner ? '*' : ''].join(' ').trim().replace(/ +/g, ' ')

describe('score grid matches SPEC 6.1', () => {
  const game = buildSampleGame()
  const grid = scoreGrid(game)

  //  hand#, code,     totals (CO NA CU NI ST OS BP),  cells (CO NA CU NI ST OS BP)
  const expected: [number | null, string, number[], string[]][] = [
    [1, '', [0, 2, -1, 1, -1, -1, 0], ['out d', 'up P', 'down', 'up *', 'down', 'down', 'out']],
    [2, 'B', [0, 2, -5, 3, 1, -3, 2], ['out', 'out d', 'down P', 'up', 'up', 'down *', 'up']],
    [3, 'x2 NS', [8, 2, -5, 7, -3, -7, -2], ['up P', 'out', 'out d', 'up *', 'down', 'down', 'down']],
    [4, '', [7, 1, -5, 7, -4, -3, -3], ['down', 'down', 'out', 'out d', 'down', 'up P', 'down']],
    [5, 'x3 B', [13, 7, 1, 7, -4, 3, -27], ['up', 'up', 'up', 'out', 'out d', 'up', 'down P']],
    [6, 'TL', [10, 13, 4, 4, -4, 3, -30], ['down', 'up P', 'up *', 'down', 'out', 'out d', 'down']],
    [null, '$', [2, 13, 4, 4, -4, 3, -22], ['down', 'even', 'even', 'even', 'even', 'even', 'up']],
  ]

  it('has one row per hand and payment, oldest first', () => {
    expect(grid).toHaveLength(7)
    expect(grid.map((r) => r.index)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  expected.forEach(([handNumber, code, totals, cells], i) => {
    it(`row ${handNumber ?? '$'}: number, code, totals, markers and colours`, () => {
      const row = grid[i]
      expect(row.handNumber).toBe(handNumber)
      expect(row.code).toBe(code)
      expect(inOrder(row.cells).map((c) => c.total)).toEqual(totals)
      expect(inOrder(row.cells).map(short)).toEqual(cells)
    })
  })

  it('payment row says who paid whom and how much', () => {
    expect(grid[6].kind).toBe('payment')
    expect(grid[6].note).toBe('BP → CO $2.00')
    expect(grid.slice(0, 6).every((r) => r.note === null)).toBe(true)
  })
})

describe('score grid: leaving, rejoining and late players', () => {
  it('leave/rejoin markers get a slim note row; a player who left is gray until they rejoin', () => {
    let g = buildSampleGame() // 7 rows
    g = leaveGame(g, 'ST')
    g = recordHand(g, nextHand(g, 'CO', null, 'normal', false)) // hand 7, Big P deals
    g = recordPayment(g, 'NA', 'CU', 100)
    g = rejoinGame(g, 'ST')
    g = recordPayment(g, 'NA', 'CU', 100)
    const grid = scoreGrid(g)
    expect(grid.map((r) => r.kind)).toEqual([
      'hand', 'hand', 'hand', 'hand', 'hand', 'hand', 'payment',
      'leave', 'hand', 'payment', 'rejoin', 'payment',
    ])
    expect(grid[7]).toMatchObject({ kind: 'leave', note: 'Steph left', handNumber: null, code: '', cells: {} })
    expect(grid[10]).toMatchObject({ kind: 'rejoin', note: 'Steph rejoined', cells: {} })
    expect(grid[8].handNumber).toBe(7)
    expect(grid[8].cells.ST.tone).toBe('out')
    expect(grid[9].cells.ST.tone).toBe('out') // payment while Steph was gone
    expect(grid[11].cells.ST.tone).toBe('even') // payment after she rejoined
    // Her score never changed.
    const scored = grid.filter((r) => r.kind === 'hand' || r.kind === 'payment')
    expect(scored.slice(5).map((r) => r.cells.ST.total)).toEqual([-4, -4, -4, -4, -4])
  })

  it('a player added later is gray (sitting) in earlier hands, starting at 0', () => {
    const g = addPlayerToGame(buildSampleGame(), 'Dan', 'DAN')
    const dan = g.players[7].id
    const grid = scoreGrid(g)
    expect(grid.every((r) => r.cells[dan].total === 0)).toBe(true)
    expect(grid[0].cells[dan].tone).toBe('out')
  })

  it('activeByEntry works out who had left at each row', () => {
    let g = buildSampleGame()
    g = leaveGame(g, 'ST') // entry 7
    g = rejoinGame(g, 'ST') // entry 8
    const active = activeByEntry(g)
    expect(active[6].ST).toBe(true)
    expect(active[7].ST).toBe(false)
    expect(active[8].ST).toBe(true)
  })
})

describe('editing a hand (SPEC 5.3, edit test in 6.1)', () => {
  const game = buildSampleGame()

  it('opens hand 2 exactly as it was entered, with scores before it', () => {
    const { hand, players, scoresBefore } = handForEdit(game, 1)
    expect(hand).toEqual(game.entries[1])
    expect(hand.handNumber).toBe(2)
    expect(hand.dealerId).toBe('NA')
    expect(hand.bump).toBe(true)
    expect(players.map((p) => p.id)).toEqual(ORDER)
    expect(inOrder(scoresBefore)).toEqual([0, 2, -1, 1, -1, -1, 0]) // totals after hand 1
    expect(inOrder(totalsBefore(game, 0))).toEqual([0, 0, 0, 0, 0, 0, 0])
  })

  it('edit test: hand 2 → Win Normal changes points, and every later row recalculates', () => {
    const original = game.entries[1] as HandEntry
    const edited: HandEntry = { ...original, bump: false }
    expect(editChangesPoints(original, edited)).toBe(true)

    const grid = scoreGrid(editHand(game, 1, edited))
    const totals = grid.map((r) => inOrder(r.cells).map((c) => c.total))
    expect(totals).toEqual([
      [0, 2, -1, 1, -1, -1, 0], // hand 1 unchanged
      [0, 2, 1, 0, -2, 0, -1], // Curran +2, OS +1, Nicki/Steph/Big P −1
      [8, 2, 1, 4, -6, -4, -5],
      [7, 1, 1, 4, -7, 0, -6],
      [13, 7, 7, 4, -7, 6, -30],
      [10, 13, 10, 1, -7, 6, -33],
      [2, 13, 10, 1, -7, 6, -25], // same as the edit test in example61.test.ts
    ])
    // Hand 2 now shows Curran and OS gaining (green) and the code is blank.
    expect(grid[1].code).toBe('')
    expect(grid[1].cells.CU.tone).toBe('up')
    expect(grid[1].cells.NI.tone).toBe('down')
    // Every row still adds up to zero.
    for (const t of totals) expect(t.reduce((a, b) => a + b, 0)).toBe(0)
  })

  it('hands keep their numbers and recorded dealers; nothing is deleted', () => {
    const original = game.entries[1] as HandEntry
    const edited = editHand(game, 1, setResult(original, 'trickless'))
    const before = runningTotals(game).map((r) => r.entry)
    const after = runningTotals(edited).map((r) => r.entry)
    expect(after).toHaveLength(before.length)
    after.forEach((e, i) => {
      if (e.kind === 'hand') {
        const b = before[i] as HandEntry
        expect(e.handNumber).toBe(b.handNumber)
        expect(e.dealerId).toBe(b.dealerId)
      }
    })
  })

  it('cancel = no change: the game is untouched until an edit is saved', () => {
    const copy = JSON.stringify(game)
    handForEdit(game, 1)
    expect(JSON.stringify(game)).toBe(copy)
  })

  it('no confirmation needed when no points change (e.g. only the dealer was fixed)', () => {
    const original = game.entries[1] as HandEntry
    expect(editChangesPoints(original, { ...original })).toBe(false)
    expect(editChangesPoints(original, { ...original, dealerId: 'CO' })).toBe(false)
    expect(editChangesPoints(original, { ...original, multiplier: 2 })).toBe(true)
  })

  it('editing an old hand lists the players who were there then', () => {
    let g = buildSampleGame()
    g = leaveGame(g, 'ST')
    g = addPlayerToGame(g, 'Dan', 'DAN')
    const players = playersAtHand(g, 0)
    expect(players.map((p) => p.id)).toEqual(ORDER) // Dan wasn't there yet
    expect(players.find((p) => p.id === 'ST')?.active).toBe(true) // Steph hadn't left yet
    // "Make dealer" while editing only moves the dealer; sitters stay as they were.
    const h = setDealer(handForEdit(g, 0).hand, 'NA')
    expect(h.dealerId).toBe('NA')
    expect(Object.keys(h.roles)).toHaveLength(7)
    expect(ORDER.filter((id) => h.roles[id] === 'sitting')).toEqual(['CO', 'BP'])
  })

  it('refuses to open a payment row as a hand', () => {
    expect(() => handForEdit(game, 6)).toThrow('That row is not a hand')
  })
})
