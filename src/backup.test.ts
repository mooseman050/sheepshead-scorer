import { describe, expect, it } from 'vitest'
import {
  BACKUP_VERSION,
  backupFileName,
  backupToText,
  createBackup,
  describeBackup,
  parseBackup,
  restoreBackup,
  type BackupFile,
} from './backup'
import { startNewGame } from './engine'
import { buildSampleGame, SAMPLE_PLAYERS } from './engine/sampleGame'
import { formatDaysAgo } from './format'
import {
  KEYS,
  type KeyValueStore,
  loadCurrentGame,
  loadLastBackupTime,
  loadLastPlayers,
  loadPastGames,
  replaceCurrentGame,
  saveCurrentGame,
  saveLastBackupTime,
} from './storage'

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const DEC_4_EVENING = new Date(2026, 11, 4, 21, 30)

/** A phone with a past game, a game in progress, and last players. */
function busyStore() {
  const store = memoryStore()
  saveCurrentGame(buildSampleGame(), store)
  replaceCurrentGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'), store) // sample game → past games
  saveCurrentGame(buildSampleGame(), store)
  return store
}

/** Export, then import the file's text: what an import would see. */
function roundTrip(store: KeyValueStore): BackupFile {
  const result = parseBackup(backupToText(createBackup(DEC_4_EVENING, store)))
  if (!result.ok) throw new Error(result.error)
  return result.backup
}

describe('export backup', () => {
  it('file name uses the phone’s date', () => {
    expect(backupFileName(DEC_4_EVENING)).toBe('sheepshead-backup-2026-12-04.json')
    expect(backupFileName(new Date(2027, 0, 9, 8))).toBe('sheepshead-backup-2027-01-09.json')
  })

  it('has the app name, version number, time saved and all data', () => {
    const store = busyStore()
    const backup = createBackup(DEC_4_EVENING, store)
    expect(backup.app).toBe('sheepshead-scorer')
    expect(backup.backupVersion).toBe(BACKUP_VERSION)
    expect(backup.savedAt).toBe(DEC_4_EVENING.toISOString())
    expect(backup.data.currentGame).toEqual(buildSampleGame())
    expect(backup.data.pastGames).toEqual([buildSampleGame()])
    expect(backup.data.lastPlayers).toEqual(buildSampleGame().players)
  })

  it('includes every kind of saved app data (add new data to the backup too!)', () => {
    const backup = createBackup(DEC_4_EVENING, busyStore())
    const keyToField: Record<string, keyof BackupFile['data']> = {
      [KEYS.current]: 'currentGame',
      [KEYS.lastPlayers]: 'lastPlayers',
      [KEYS.past]: 'pastGames',
    }
    expect(Object.values(KEYS).sort()).toEqual(Object.keys(keyToField).sort())
    expect(Object.keys(backup.data).sort()).toEqual(Object.values(keyToField).sort())
  })

  it('an empty phone exports an empty backup', () => {
    const backup = createBackup(DEC_4_EVENING, memoryStore())
    expect(backup.data).toEqual({ currentGame: null, lastPlayers: null, pastGames: [] })
  })
})

describe('import backup', () => {
  it('exported then imported on another phone gives the same data', () => {
    const backup = roundTrip(busyStore())
    const otherPhone = memoryStore()
    saveCurrentGame(startNewGame(SAMPLE_PLAYERS, '2026-11-01'), otherPhone)
    restoreBackup(backup, otherPhone)
    expect(loadCurrentGame(otherPhone)).toEqual(buildSampleGame())
    expect(loadPastGames(otherPhone)).toEqual([buildSampleGame()])
    expect(loadLastPlayers(otherPhone)).toEqual(buildSampleGame().players)
  })

  it('replaces everything: an empty backup clears the current game and past games', () => {
    const empty = roundTrip(memoryStore())
    const store = busyStore()
    restoreBackup(empty, store)
    expect(loadCurrentGame(store)).toBeNull()
    expect(loadPastGames(store)).toEqual([])
    expect(loadLastPlayers(store)).toBeNull()
  })

  it('describes what’s in it', () => {
    expect(describeBackup(roundTrip(busyStore()))).toBe(
      '1 game in progress (Thu, Dec 3 · 7 players · hand 7), 1 past game. Backup saved Fri, Dec 4.',
    )
    expect(describeBackup(roundTrip(memoryStore()))).toBe('No game in progress. Backup saved Fri, Dec 4.')
  })

  it('refuses files that aren’t backups', () => {
    for (const text of ['', 'hello', '[]', '{"app":"other"}', 'null']) {
      expect(parseBackup(text)).toEqual({ ok: false, error: 'This file isn’t a Sheepshead Scorer backup.' })
    }
  })

  it('refuses damaged backups', () => {
    const good = createBackup(DEC_4_EVENING, busyStore())
    const damaged = [
      { ...good, backupVersion: 'one' },
      { ...good, savedAt: 'yesterday' },
      { ...good, data: null },
      { ...good, data: { ...good.data, currentGame: { date: 5 } } },
      { ...good, data: { ...good.data, pastGames: [{}] } },
    ]
    for (const file of damaged) {
      expect(parseBackup(JSON.stringify(file))).toEqual({ ok: false, error: 'This backup file is damaged and can’t be read.' })
    }
  })

  it('refuses a backup from a newer version of the app', () => {
    const newer = { ...createBackup(DEC_4_EVENING, busyStore()), backupVersion: BACKUP_VERSION + 1 }
    const result = parseBackup(JSON.stringify(newer))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('newer version')
  })

  it('reads a version 1 backup written by hand (older backups keep working)', () => {
    const v1 = JSON.stringify({
      app: 'sheepshead-scorer',
      backupVersion: 1,
      savedAt: '2026-12-01T03:00:00.000Z',
      data: { currentGame: buildSampleGame(), lastPlayers: null, pastGames: [] },
    })
    const result = parseBackup(v1)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.backup.data.currentGame).toEqual(buildSampleGame())
  })

  it('a missing part counts as empty', () => {
    const result = parseBackup(JSON.stringify({ app: 'sheepshead-scorer', backupVersion: 1, savedAt: DEC_4_EVENING.toISOString(), data: {} }))
    expect(result.ok && result.backup.data).toEqual({ currentGame: null, lastPlayers: null, pastGames: [] })
  })
})

describe('last backup', () => {
  it('is remembered on the phone, but not put into backups', () => {
    const store = memoryStore()
    expect(loadLastBackupTime(store)).toBeNull()
    saveLastBackupTime(DEC_4_EVENING.toISOString(), store)
    expect(loadLastBackupTime(store)).toBe(DEC_4_EVENING.toISOString())
    expect(JSON.stringify(createBackup(DEC_4_EVENING, store))).not.toContain('lastBackup')
  })

  it('shows as Never, today, yesterday or N days ago', () => {
    const now = new Date(2026, 11, 4, 9, 0)
    expect(formatDaysAgo(null, now)).toBe('Never')
    expect(formatDaysAgo(new Date(2026, 11, 4, 1, 0).toISOString(), now)).toBe('today')
    expect(formatDaysAgo(new Date(2026, 11, 3, 23, 50).toISOString(), now)).toBe('yesterday')
    expect(formatDaysAgo(new Date(2026, 11, 1, 12, 0).toISOString(), now)).toBe('3 days ago')
    expect(formatDaysAgo(new Date(2026, 10, 4, 12, 0).toISOString(), now)).toBe('30 days ago')
  })
})
