import { describe, expect, it } from 'vitest'
import { addPlayerToGame, startNewGame } from './engine'
import { buildSampleGame, SAMPLE_PLAYERS } from './engine/sampleGame'
import {
  type KeyValueStore,
  loadCurrentGame,
  loadLastPlayers,
  loadPastGames,
  replaceCurrentGame,
  saveCurrentGame,
} from './storage'

/** A pretend browser storage that lives in memory. */
function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

describe('saving on the phone', () => {
  it('nothing saved → no game and no last players', () => {
    const store = memoryStore()
    expect(loadCurrentGame(store)).toBeNull()
    expect(loadLastPlayers(store)).toBeNull()
    expect(loadPastGames(store)).toEqual([])
  })

  it('a saved game comes back exactly the same', () => {
    const store = memoryStore()
    const game = buildSampleGame()
    saveCurrentGame(game, store)
    expect(loadCurrentGame(store)).toEqual(game)
  })

  it('saving also remembers the players (with any changes) for the next game', () => {
    const store = memoryStore()
    const game = addPlayerToGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'), 'Dan', 'DA')
    saveCurrentGame(game, store)
    expect(loadLastPlayers(store)?.map((p) => p.nickname)).toEqual(['CO', 'NA', 'CU', 'NI', 'ST', 'OS', 'BP', 'DA'])
  })

  it('a damaged or unknown save is ignored instead of crashing', () => {
    const store = memoryStore()
    store.setItem('sheepshead.currentGame', '{not json')
    expect(loadCurrentGame(store)).toBeNull()
    store.setItem('sheepshead.currentGame', JSON.stringify({ version: 99, data: buildSampleGame() }))
    expect(loadCurrentGame(store)).toBeNull()
    store.setItem('sheepshead.currentGame', JSON.stringify({ version: 1, data: { date: 5 } }))
    expect(loadCurrentGame(store)).toBeNull()
  })

  it('works (does nothing) when the browser blocks storage', () => {
    expect(loadCurrentGame(null)).toBeNull()
    expect(() => saveCurrentGame(buildSampleGame(), null)).not.toThrow()
  })

  it('starting a new game keeps the old one in past games', () => {
    const store = memoryStore()
    saveCurrentGame(buildSampleGame(), store)
    const fresh = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    replaceCurrentGame(fresh, store)
    expect(loadCurrentGame(store)).toEqual(fresh)
    expect(loadPastGames(store)).toEqual([buildSampleGame()])
  })

  it('a game with nothing scored yet isn’t kept in past games', () => {
    const store = memoryStore()
    saveCurrentGame(startNewGame(SAMPLE_PLAYERS, '2026-12-03'), store)
    replaceCurrentGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'), store)
    expect(loadPastGames(store)).toEqual([])
  })
})
