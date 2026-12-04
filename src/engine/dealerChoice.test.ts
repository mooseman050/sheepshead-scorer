// Choosing who deals next from the score view’s command box (SPEC 5.3, 3.2, 6.3),
// and full names in the status bar and leave/rejoin rows.
import { describe, expect, it } from 'vitest'
import {
  addOneToNextMultiplier,
  createGame,
  dealerChoices,
  draftNextHand,
  leaveGame,
  recordHand,
  rejoinGame,
  setNextDealer,
  statusBar,
  statusLine,
} from './game'
import { scoreGrid } from './grid'
import { togglePicker } from './handDraft'
import { buildSampleGame, SAMPLE_PLAYERS } from './sampleGame'
import { currentDealer } from './seating'
import type { HandEntry, Player } from './types'

const ORDER = SAMPLE_PLAYERS.map((p) => p.id) // CO NA CU NI ST OS BP
const sitters = (h: HandEntry) => ORDER.filter((id) => h.roles[id] === 'sitting')
const newGame = () => createGame(SAMPLE_PLAYERS, '2026-12-04')
/** Scores the next hand with its defaults and the first defender as picker. */
const scoreNext = (g: ReturnType<typeof newGame>) => {
  const h = draftNextHand(g)
  return recordHand(g, togglePicker(h, ORDER.find((id) => h.roles[id] === 'defender')!))
}

describe('choosing who deals next', () => {
  it('the list holds every active player, in seat order', () => {
    const g = leaveGame(newGame(), 'ST')
    expect(dealerChoices(g).map((p) => p.id)).toEqual(['CO', 'NA', 'CU', 'NI', 'OS', 'BP'])
  })

  it('the chosen player deals the next hand; the status bar shows them', () => {
    const g = setNextDealer(buildSampleGame(), 'NI') // usual next dealer: Big P
    expect(currentDealer(g)).toBe('NI')
    expect(statusLine(g)).toBe('Hand 7 · Dealer: Nicki · x1')
  })

  it('default sitters for that hand are worked out from the chosen dealer', () => {
    // 7 players, Nicki (seat 4) deals → Steph, OS, Big P, Commy, Nacho play; Curran and Nicki sit.
    const h = draftNextHand(setNextDealer(buildSampleGame(), 'NI'))
    expect(h.dealerId).toBe('NI')
    expect(sitters(h)).toEqual(['CU', 'NI'])
    expect(h.handNumber).toBe(7)
  })

  it('the rotation continues from the chosen dealer once the hand is scored', () => {
    let g = setNextDealer(buildSampleGame(), 'NI')
    g = scoreNext(g)
    expect(g.nextDealerId).toBeUndefined()
    expect(currentDealer(g)).toBe('ST') // the seat after Nicki
    expect(sitters(draftNextHand(g))).toEqual(['NI', 'ST'])
    g = scoreNext(g)
    expect(currentDealer(g)).toBe('OS')
  })

  it('doesn’t change the hand number, multiplier, passes or doublers', () => {
    const before = addOneToNextMultiplier(buildSampleGame())
    const after = setNextDealer(before, 'CU')
    expect(statusBar(after).hand).toBe('Hand 7')
    expect(statusBar(after).multiplier).toBe('x2 DOUBLER')
    expect(after.currentPasses).toBe(before.currentPasses)
    expect(after.doublersLeft).toBe(before.doublersLeft)
    expect(after.entries).toBe(before.entries)
  })

  it('can be changed again, and picking the usual next dealer clears the choice', () => {
    let g = setNextDealer(buildSampleGame(), 'NI')
    g = setNextDealer(g, 'CU')
    expect(currentDealer(g)).toBe('CU')
    g = setNextDealer(g, 'BP') // Big P is next by the usual rotation
    expect(g.nextDealerId).toBeUndefined()
    expect(currentDealer(g)).toBe('BP')
  })

  it('works before the first hand too', () => {
    const g = setNextDealer(newGame(), 'OS')
    const h = draftNextHand(g)
    expect(h.dealerId).toBe('OS')
    expect(sitters(h)).toEqual(['ST', 'OS']) // 6 and the one behind
    expect(currentDealer(scoreNext(g))).toBe('BP')
  })

  it('a player who left can’t be chosen', () => {
    const g = leaveGame(buildSampleGame(), 'ST')
    expect(() => setNextDealer(g, 'ST')).toThrow('Steph has left the game and can’t deal')
    expect(() => setNextDealer(g, 'XX')).toThrow('That player is not in this game')
  })

  it('if the chosen dealer leaves, the choice is dropped (back to the usual rotation)', () => {
    let g = setNextDealer(buildSampleGame(), 'NI')
    g = leaveGame(g, 'NI')
    expect(g.nextDealerId).toBeUndefined()
    expect(currentDealer(g)).toBe('BP')
    g = rejoinGame(g, 'NI')
    expect(currentDealer(g)).toBe('BP')
  })

  it('someone else leaving keeps the choice', () => {
    const g = leaveGame(setNextDealer(buildSampleGame(), 'NI'), 'ST')
    expect(currentDealer(g)).toBe('NI')
  })
})

describe('full names, not nicknames', () => {
  // Nicknames differ from names here so the test can tell them apart.
  const players: Player[] = SAMPLE_PLAYERS.map((p) => ({ ...p, nickname: `${p.nickname}X` }))
  const game = () => createGame(players, '2026-12-04')

  it('status bar: "Dealer: Big P"', () => {
    const g = setNextDealer(game(), 'BP')
    expect(statusBar(g).dealer).toBe('Dealer: Big P')
  })

  it('leave/rejoin rows: "Big P left", "Big P rejoined"', () => {
    const g = rejoinGame(leaveGame(game(), 'BP'), 'BP')
    expect(scoreGrid(g).map((r) => r.note)).toEqual(['Big P left', 'Big P rejoined'])
  })
})
