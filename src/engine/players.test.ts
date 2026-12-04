// Player rules (SPEC 3.1, 5.2, 5.5).
import { describe, expect, it } from 'vitest'
import { gameStatus, recordHand } from './game'
import {
  addPlayerToGame,
  addPlayerToList,
  checkNewGame,
  checkNewPlayer,
  checkNickname,
  checkPlayerCount,
  cleanNickname,
  defaultNickname,
  editPlayer,
  moveSeat,
  moveSeatInGame,
  playersForNewGame,
  removePlayerFromList,
  startNewGame,
} from './players'
import { buildSampleGame, nextHand, SAMPLE_PLAYERS } from './sampleGame'
import { defaultPlayingIds } from './seating'
import { currentTotals, runningTotals } from './totals'
import type { Player } from './types'

const people = (n: number): Player[] =>
  ['Commy', 'Nacho', 'Curran', 'Nicki', 'Steph', 'Other Steph', 'Big P', 'Dan', 'Mike', 'Extra']
    .slice(0, n)
    .map((name, i) => ({ id: `id${i}`, name, nickname: `${'ABCDEFGHIJ'[i]}${'ABCDEFGHIJ'[i]}`, active: true }))

describe('nicknames', () => {
  it('default to the first two letters of the name, in capitals', () => {
    expect(defaultNickname('Commy')).toBe('CO')
    expect(defaultNickname('big P')).toBe('BI')
    expect(defaultNickname('  Al')).toBe('AL')
    expect(defaultNickname('J')).toBe('J')
    expect(defaultNickname('')).toBe('')
  })

  it('are tidied to capitals with no spaces', () => {
    expect(cleanNickname(' b p ')).toBe('BP')
  })

  it('are 1 to 4 letters or numbers', () => {
    for (const good of ['C', 'CO', 'bp', 'COM', 'BIGP', 'C1', '22', 'é']) {
      expect(checkNickname(good, [])).toEqual({ ok: true })
    }
    for (const bad of ['', 'COMMY', '!!', 'B-P', 'A.', '12345']) {
      expect(checkNickname(bad, [])).toEqual({
        ok: false,
        reason: 'Nicknames are 1 to 4 letters or numbers',
      })
    }
  })

  it('spaces are removed before checking', () => {
    expect(checkNickname(' big p ', [])).toEqual({ ok: true })
  })

  it('must be unique in the game (ignoring capitals)', () => {
    expect(checkNickname('co', SAMPLE_PLAYERS)).toEqual({
      ok: false,
      reason: 'CO is already Commy’s nickname',
    })
  })

  it('a player being edited may keep their own nickname', () => {
    expect(checkNickname('CO', SAMPLE_PLAYERS, 'CO')).toEqual({ ok: true })
  })
})

describe('adding and removing players during setup', () => {
  it('adds to the last seat with a tidied name and nickname', () => {
    const list = addPlayerToList(people(2), '  Big   P ', 'bp')
    expect(list).toHaveLength(3)
    expect(list[2]).toMatchObject({ name: 'Big P', nickname: 'BP', active: true })
  })

  it('refuses a missing name, a bad or taken nickname, and a 10th player', () => {
    expect(checkNewPlayer('  ', 'ZZ', people(3))).toEqual({ ok: false, reason: 'Type a name' })
    expect(checkNewPlayer('Zed', 'ZEDDY', people(3))).toEqual({
      ok: false,
      reason: 'Nicknames are 1 to 4 letters or numbers',
    })
    expect(checkNewPlayer('Zed', 'aa', people(3))).toEqual({ ok: false, reason: 'AA is already Commy’s nickname' })
    expect(checkNewPlayer('Zed', 'ZZ', people(9))).toEqual({ ok: false, reason: '9 players is the most for one game' })
    expect(checkNewPlayer('x'.repeat(25), 'ZZ', people(3)).ok).toBe(false)
    expect(() => addPlayerToList(people(3), 'Zed', 'AA')).toThrow('AA is already Commy’s nickname')
  })

  it('removes a player', () => {
    expect(removePlayerFromList(people(3), 'id1').map((p) => p.name)).toEqual(['Commy', 'Curran'])
  })
})

describe('seat order', () => {
  const names = (list: Player[]) => list.map((p) => p.name)

  it('moves a player down, up, to the first and last seat', () => {
    const list = people(5)
    expect(names(moveSeat(list, 0, 2))).toEqual(['Nacho', 'Curran', 'Commy', 'Nicki', 'Steph'])
    expect(names(moveSeat(list, 3, 1))).toEqual(['Commy', 'Nicki', 'Nacho', 'Curran', 'Steph'])
    expect(names(moveSeat(list, 4, 0))).toEqual(['Steph', 'Commy', 'Nacho', 'Curran', 'Nicki'])
    expect(names(moveSeat(list, 0, 4))).toEqual(['Nacho', 'Curran', 'Nicki', 'Steph', 'Commy'])
  })

  it('ignores moves off the ends (e.g. "up" on seat 1)', () => {
    const list = people(5)
    expect(moveSeat(list, 0, -1)).toBe(list)
    expect(moveSeat(list, 4, 5)).toBe(list)
  })
})

describe('starting a game (SPEC 5.2)', () => {
  it('needs 5 to 9 players', () => {
    expect(checkPlayerCount(people(3))).toEqual({ ok: false, reason: 'Add 2 more players — you need at least 5' })
    expect(checkPlayerCount(people(4))).toEqual({ ok: false, reason: 'Add 1 more player — you need at least 5' })
    expect(checkPlayerCount(people(5))).toEqual({ ok: true })
    expect(checkPlayerCount(people(9))).toEqual({ ok: true })
    expect(checkPlayerCount(people(10))).toEqual({ ok: false, reason: '10 players is too many — 9 is the most' })
    expect(() => startNewGame(people(4), '2026-12-04')).toThrow('Add 1 more player')
  })

  it('refuses duplicate nicknames', () => {
    const list = people(5)
    list[4] = { ...list[4], nickname: 'AA' }
    expect(checkNewGame(list).ok).toBe(false)
  })

  it('everyone starts at 0, active, and seat 1 deals first', () => {
    const g = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    expect(g.entries).toEqual([])
    expect(Object.values(currentTotals(g))).toEqual([0, 0, 0, 0, 0, 0, 0])
    expect(g.players.every((p) => p.active)).toBe(true)
    expect(gameStatus(g)).toMatchObject({ handNumber: 1, dealerId: 'CO', multiplier: 1, doublersLeft: 0 })
  })

  it('players from the last game keep names, nicknames and seat order, and are all active again', () => {
    const last = SAMPLE_PLAYERS.map((p) => (p.id === 'ST' ? { ...p, active: false } : p))
    const again = playersForNewGame(last)
    expect(again.map((p) => [p.name, p.nickname])).toEqual(SAMPLE_PLAYERS.map((p) => [p.name, p.nickname]))
    expect(again.every((p) => p.active)).toBe(true)
  })
})

describe('players during a game (SPEC 5.5)', () => {
  it('a new player goes to the last seat and starts at 0; nobody else’s score changes', () => {
    const before = buildSampleGame()
    const g = addPlayerToGame(before, 'Dan', 'DA')
    const last = g.players[g.players.length - 1]
    expect(last).toMatchObject({ name: 'Dan', nickname: 'DA', active: true })
    expect(currentTotals(g)[last.id]).toBe(0)
    expect(currentTotals(g)).toMatchObject(currentTotals(before))
  })

  it('a new player is in the rotation from the next hand', () => {
    const g = addPlayerToGame(buildSampleGame(), 'Dan', 'DA')
    // Hand 7: Big P deals; Dan is now in seat 8, right after Big P.
    expect(defaultPlayingIds(g.players, 'BP')[0]).toBe(g.players[7].id)
  })

  it('can’t go past 9 players', () => {
    const g = startNewGame(people(9), '2026-12-04')
    expect(() => addPlayerToGame(g, 'Ten', 'TE')).toThrow('9 players is the most')
  })

  it('editing a name or nickname doesn’t change any score', () => {
    const before = buildSampleGame()
    const g = editPlayer(before, 'BP', 'Big Paul', 'pb')
    expect(g.players.find((p) => p.id === 'BP')).toMatchObject({ name: 'Big Paul', nickname: 'PB' })
    expect(runningTotals(g).map((r) => r.totals)).toEqual(runningTotals(before).map((r) => r.totals))
    expect(() => editPlayer(before, 'BP', 'Big P', 'CO')).toThrow('CO is already Commy’s nickname')
    expect(() => editPlayer(before, 'BP', '', 'BP')).toThrow('Type a name')
  })

  it('reordering seats keeps past hands and changes future dealer rotation', () => {
    const before = buildSampleGame() // next: hand 7, Big P deals; then Commy
    // Move Big P (seat 7) to seat 3.
    let g = moveSeatInGame(before, 6, 2)
    expect(g.players.map((p) => p.id)).toEqual(['CO', 'NA', 'BP', 'CU', 'NI', 'ST', 'OS'])
    expect(runningTotals(g).map((r) => r.totals)).toEqual(runningTotals(before).map((r) => r.totals))
    // OS dealt hand 6 and is now in the last seat, so the deal wraps to seat 1 (Commy).
    expect(gameStatus(g).dealerId).toBe('CO')
    // The default sitters follow the new order.
    expect(defaultPlayingIds(g.players, 'CO')).toEqual(['NA', 'BP', 'CU', 'NI', 'ST'])
    g = recordHand(g, nextHand(g, 'NA', null, 'normal', false))
    expect(gameStatus(g).dealerId).toBe('NA')
  })
})
