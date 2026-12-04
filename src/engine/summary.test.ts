// Final totals and Past Games summaries (SPEC 5.1, 5.7), using the SPEC 6.1 example.
import { describe, expect, it } from 'vitest'
import { finalTotals, gameSummary, handWinnings, recordPayment, startNewGame } from '.'
import { buildSampleGame, SAMPLE_PLAYERS } from './sampleGame'

describe('final totals (End game)', () => {
  it('SPEC 6.1 after the payment: highest first, payments included', () => {
    const lines = finalTotals(buildSampleGame()).map((l) => `${l.player.nickname} ${l.points}`)
    expect(lines).toEqual(['NA 13', 'CU 4', 'NI 4', 'OS 3', 'CO 2', 'ST -4', 'BP -22'])
  })
})

describe('past game summary', () => {
  it('SPEC 6.1: 6 hands; biggest winner Nacho +13, biggest loser Big P −30 (hands only)', () => {
    const summary = gameSummary(buildSampleGame())
    expect(summary.hands).toBe(6)
    expect(summary.winners.map((p) => p.name)).toEqual(['Nacho'])
    expect(summary.winnerPoints).toBe(13)
    // Big P paid Commy $2.00, but the payment doesn't hide that he lost 30 at the table.
    expect(summary.losers.map((p) => p.name)).toEqual(['Big P'])
    expect(summary.loserPoints).toBe(-30)
    expect(handWinnings(buildSampleGame()).CO).toBe(10)
  })

  it('ties list everyone tied', () => {
    const game = buildSampleGame()
    // A payment never changes the winner: they count hands only.
    expect(gameSummary(recordPayment(game, 'NA', 'CO', 500)).winners.map((p) => p.name)).toEqual(['Nacho'])
    const even = { ...game, entries: game.entries.slice(0, 1) } // hand 1: Nacho +2, Nicki +1, three at −1
    expect(gameSummary(even).losers.map((p) => p.name)).toEqual(['Curran', 'Steph', 'Other Steph'])
  })

  it('a game with no hands: no winner or loser', () => {
    const summary = gameSummary(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    expect(summary).toMatchObject({ hands: 0, winners: [], losers: [] })
  })
})
