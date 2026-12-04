import { describe, expect, it } from 'vitest'
import { startNewGame } from './engine'
import { buildSampleGame, SAMPLE_PLAYERS } from './engine/sampleGame'
import {
  clearMembership,
  isLegacyHandled,
  type KeyValueStore,
  LEGACY_KEYS,
  loadLastBackupTime,
  loadLegacyData,
  loadMembership,
  markLegacyHandled,
  saveLastBackupTime,
  saveMembership,
  loadScorerName,
  saveScorerName,
  loadOutbox,
  saveOutbox,
  loadLostChanges,
  saveLostChanges,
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

/** Saves something the way the app did before groups (Phases 2–6a). */
function saveOldStyle(store: KeyValueStore, key: string, data: unknown) {
  store.setItem(key, JSON.stringify({ version: 1, data }))
}

describe('which group this phone is in', () => {
  it('none at first; remembered once joined; forgotten when it leaves', () => {
    const store = memoryStore()
    expect(loadMembership(store)).toBeNull()
    const group = { id: 'K7QM3XWP9TRB', name: 'Thursday', practice: false }
    saveMembership(group, store)
    expect(loadMembership(store)).toEqual(group)
    clearMembership(store)
    expect(loadMembership(store)).toBeNull()
  })

  it('a damaged save is ignored instead of crashing', () => {
    const store = memoryStore()
    store.setItem('sheepshead.group', '{not json')
    expect(loadMembership(store)).toBeNull()
    saveOldStyle(store, 'sheepshead.group', { id: 5 })
    expect(loadMembership(store)).toBeNull()
  })

  it('works (does nothing) when the browser blocks storage', () => {
    expect(loadMembership(null)).toBeNull()
    expect(() => saveMembership({ id: 'X', name: 'X', practice: true }, null)).not.toThrow()
  })
})

describe('games saved on the phone before groups', () => {
  it('none → null', () => {
    expect(loadLegacyData(memoryStore())).toBeNull()
  })

  it('reads the old game in progress, last players and past games', () => {
    const store = memoryStore()
    saveOldStyle(store, LEGACY_KEYS.current, buildSampleGame())
    saveOldStyle(store, LEGACY_KEYS.lastPlayers, SAMPLE_PLAYERS)
    saveOldStyle(store, LEGACY_KEYS.past, [startNewGame(SAMPLE_PLAYERS, '2026-11-01')])
    expect(loadLegacyData(store)).toEqual({
      currentGame: buildSampleGame(),
      lastPlayers: SAMPLE_PLAYERS,
      pastGames: [startNewGame(SAMPLE_PLAYERS, '2026-11-01')],
    })
  })

  it('only last players (no games) counts as nothing to copy', () => {
    const store = memoryStore()
    saveOldStyle(store, LEGACY_KEYS.lastPlayers, SAMPLE_PLAYERS)
    expect(loadLegacyData(store)).toBeNull()
  })

  it('the copy offer is remembered per group', () => {
    const store = memoryStore()
    expect(isLegacyHandled('AAA', store)).toBe(false)
    markLegacyHandled('AAA', store)
    markLegacyHandled('AAA', store)
    expect(isLegacyHandled('AAA', store)).toBe(true)
    expect(isLegacyHandled('BBB', store)).toBe(false)
  })
})

describe('last backup', () => {
  it('is remembered per group on this phone', () => {
    const store = memoryStore()
    expect(loadLastBackupTime('AAA', store)).toBeNull()
    saveLastBackupTime('AAA', '2026-12-04T21:30:00.000Z', store)
    expect(loadLastBackupTime('AAA', store)).toBe('2026-12-04T21:30:00.000Z')
    expect(loadLastBackupTime('BBB', store)).toBeNull()
  })
})

describe('scorer role on this phone (SPEC 5.14)', () => {
  it('remembers the scorer name', () => {
    const store = memoryStore()
    expect(loadScorerName(store)).toBeNull()
    saveScorerName('Mike', store)
    expect(loadScorerName(store)).toBe('Mike')
  })

  it('keeps unconfirmed changes per group until cleared', () => {
    const store = memoryStore()
    const outbox = { base: null, mine: buildSampleGame() }
    saveOutbox('G1', outbox, store)
    expect(loadOutbox('G1', store)).toEqual(outbox)
    expect(loadOutbox('G2', store)).toBeNull()
    saveOutbox('G1', null, store)
    expect(loadOutbox('G1', store)).toBeNull()
  })

  it('keeps the list of changes that didn’t save until it’s read', () => {
    const store = memoryStore()
    const lost = { takenBy: 'Nacho', items: ['Payment: Big P paid Commy $2.00'] }
    saveLostChanges('G1', lost, store)
    expect(loadLostChanges('G1', store)).toEqual(lost)
    saveLostChanges('G1', null, store)
    expect(loadLostChanges('G1', store)).toBeNull()
  })
})
