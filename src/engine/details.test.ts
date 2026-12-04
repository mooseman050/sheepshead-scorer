// Plain-English details of a recorded hand (view-only phones, SPEC 5.14).
import { describe, expect, it } from 'vitest'
import { describeEntry, handDetails } from './details'
import { buildSampleGame } from './sampleGame'
import type { HandEntry } from './types'

const game = buildSampleGame()
const hand = (n: number) => game.entries.find((e): e is HandEntry => e.kind === 'hand' && e.handNumber === n)!

describe('hand details (SPEC 6.1)', () => {
  it('hand 3: dealer, picker, partner, result, multiplier, sitters, and each player’s points', () => {
    const d = handDetails(hand(3), game.players)
    expect(d.title).toBe('Hand 3')
    expect(d.lines).toEqual([
      'Dealer: Curran',
      'Picker: Commy',
      'Partner: Nicki',
      'Result: Won, No Schneider',
      'Multiplier: x2',
      'Sitting: Nacho, Curran',
    ])
    expect(d.changes.map((c) => [c.player.nickname, c.change])).toEqual([
      ['CO', 8],
      ['NI', 4],
      ['ST', -4],
      ['OS', -4],
      ['BP', -4],
    ])
  })

  it('hand 5: picked alone and bumped', () => {
    const d = handDetails(hand(5), game.players)
    expect(d.lines).toContain('Partner: none (picked alone)')
    expect(d.lines).toContain('Result: Bumped, Normal')
    expect(d.changes.find((c) => c.player.id === 'BP')?.change).toBe(-24)
  })

  it('one line per entry, with enough to enter it again', () => {
    expect(describeEntry(hand(1), game.players)).toBe(
      'Hand 1: Nacho picked with Nicki · Won, Normal · x1 · Dealer: Commy · Nacho +2, Curran −1, Nicki +1, Steph −1, Other Steph −1',
    )
    expect(describeEntry(game.entries[game.entries.length - 1], game.players)).toBe('Payment: Big P paid Commy $2.00')
    expect(describeEntry({ kind: 'leave', playerId: 'ST' }, game.players)).toBe('Steph left')
    expect(describeEntry({ kind: 'rejoin', playerId: 'ST' }, game.players)).toBe('Steph rejoined')
  })
})
