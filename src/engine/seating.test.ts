// Dealer and sitting defaults (SPEC 3.1, 3.2) and leaving (SPEC 3.10, 6.3).
import { describe, expect, it } from 'vitest'
import { canScoreNewHand, createGame, draftNextHand, gameStatus, leaveGame, recordHand, rejoinGame } from './game'
import { buildSampleGame, nextHand, SAMPLE_PLAYERS } from './sampleGame'
import { defaultPlayingIds, defaultRoles, nextDealer } from './seating'
import { currentTotals, runningTotals } from './totals'
import type { Game, Player } from './types'

const seats = (n: number): Player[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${i + 1}`, name: `Seat ${i + 1}`, nickname: `S${i + 1}`, active: true }))

function scoreNext(g: Game): Game {
  const picker = defaultPlayingIds(g.players, draftNextHand(g).dealerId)[0]
  return recordHand(g, nextHand(g, picker, null, 'normal', false))
}

describe('who plays and who sits (SPEC 3.2)', () => {
  it('8 players, seat 6 deals → 7, 8, 1, 2, 3 play', () => {
    expect(defaultPlayingIds(seats(8), '6')).toEqual(['7', '8', '1', '2', '3'])
  })

  it('next hand: seat 7 deals → 8, 1, 2, 3, 4 play; 5, 6, 7 sit', () => {
    const roles = defaultRoles(seats(8), '7')
    expect(Object.keys(roles).filter((id) => roles[id] === 'sitting')).toEqual(['5', '6', '7'])
  })

  it('5 players: everyone plays, including the dealer', () => {
    expect(defaultPlayingIds(seats(5), '3')).toEqual(['4', '5', '1', '2', '3'])
  })

  it('6 players: only the dealer sits', () => {
    const roles = defaultRoles(seats(6), '2')
    expect(Object.keys(roles).filter((id) => roles[id] === 'sitting')).toEqual(['2'])
  })

  it('9 players, seat 1 deals → seats 7, 8, 9, 1 sit', () => {
    const roles = defaultRoles(seats(9), '1')
    expect(Object.keys(roles).filter((id) => roles[id] === 'sitting')).toEqual(['1', '7', '8', '9'])
  })
})

describe('dealer (SPEC 3.1)', () => {
  it('passes to the next seat and wraps from the last seat to seat 1', () => {
    expect(nextDealer(seats(7), '3')).toBe('4')
    expect(nextDealer(seats(7), '7')).toBe('1')
  })

  it('the first dealer is seat 1', () => {
    expect(gameStatus(createGame(SAMPLE_PLAYERS, '2026-12-03')).dealerId).toBe('CO')
  })
})

describe('SPEC 6.3 leaving and rejoining', () => {
  // The sample game, Steph leaves, then hands 7–10 are scored so Nicki deals hand 11.
  const before = buildSampleGame()
  let g = leaveGame(before, 'ST')
  for (let i = 0; i < 4; i++) g = scoreNext(g)

  it('leaving adds no payment and doesn’t change her score', () => {
    const left = leaveGame(before, 'ST')
    expect(currentTotals(left)).toEqual(currentTotals(before))
    expect(left.entries.filter((e) => e.kind === 'payment')).toHaveLength(1)
    expect(left.entries[left.entries.length - 1]).toEqual({ kind: 'leave', playerId: 'ST' })
    expect(left.players.find((p) => p.id === 'ST')?.active).toBe(false)
  })

  it('Nicki deals → OS, Big P, Commy, Nacho, Curran play; only Nicki sits (Steph is out)', () => {
    const draft = draftNextHand(g)
    expect(draft.dealerId).toBe('NI')
    expect(defaultPlayingIds(g.players, 'NI')).toEqual(['OS', 'BP', 'CO', 'NA', 'CU'])
    expect(draft.roles.NI).toBe('sitting')
    expect(draft.roles.ST).toBe('sitting')
  })

  it('Steph scores 0 on hands while she is out', () => {
    for (const row of runningTotals(g).slice(8)) expect(row.changes.ST).toBe(0)
    expect(currentTotals(g).ST).toBe(-4)
  })

  it('next dealer after Nicki is OS: seat 5 is skipped', () => {
    expect(nextDealer(g.players, 'NI')).toBe('OS')
    expect(gameStatus(scoreNext(g)).dealerId).toBe('OS')
  })

  it('if Steph rejoins she keeps her score and is back in the rotation at seat 5', () => {
    const back = rejoinGame(g, 'ST')
    expect(currentTotals(back).ST).toBe(-4)
    expect(nextDealer(back.players, 'NI')).toBe('ST')
    expect(defaultPlayingIds(back.players, 'NI')).toEqual(['ST', 'OS', 'BP', 'CO', 'NA'])
  })

  it('can’t leave twice or rejoin while still playing', () => {
    expect(() => leaveGame(g, 'ST')).toThrow('Steph already left')
    expect(() => rejoinGame(g, 'NI')).toThrow('Nicki is already in the game')
  })

  it('needs at least 5 active players to score a new hand', () => {
    let small = createGame(seats(5), '2026-12-03')
    expect(canScoreNewHand(small).ok).toBe(true)
    small = leaveGame(small, '5')
    expect(canScoreNewHand(small)).toEqual({
      ok: false, reason: 'Only 4 active players — need at least 5 to score',
    })
  })
})
