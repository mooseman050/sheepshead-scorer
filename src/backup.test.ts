import { describe, expect, it } from 'vitest'
import { BACKUP_VERSION, backupFileName, backupToText, createBackup, describeBackup, parseBackup, type BackupFile } from './backup'
import { buildSampleGame } from './engine/sampleGame'
import { formatDaysAgo } from './format'
import type { AllData } from './storage'

const DEC_4_EVENING = new Date(2026, 11, 4, 21, 30)

/** A group with a past game, a game in progress, and last players. */
function busyData(): AllData {
  return {
    currentGame: buildSampleGame(),
    lastPlayers: buildSampleGame().players,
    pastGames: [buildSampleGame()],
    roster: [{ id: 'p1', name: 'Commy', nickname: 'CO', venmo: 'commy-v', archived: false }],
    celebrations: [
      { id: 'starter-1', kind: 'phrase', text: 'Damn {picker}! You suck at this game!', createdAt: 1 },
      { id: 'c-clip', kind: 'clip', name: 'Boo', audio: 'UklGRg==', durationMs: 1200, createdAt: 2 },
    ],
  }
}

const EMPTY: AllData = { currentGame: null, lastPlayers: null, pastGames: [] }

/** Export, then import the file's text: what an import would see. */
function roundTrip(data: AllData): BackupFile {
  const result = parseBackup(backupToText(createBackup(DEC_4_EVENING, data)))
  if (!result.ok) throw new Error(result.error)
  return result.backup
}

describe('export backup', () => {
  it('file name uses the phone’s date', () => {
    expect(backupFileName(DEC_4_EVENING)).toBe('sheepshead-backup-2026-12-04.json')
    expect(backupFileName(new Date(2027, 0, 9, 8))).toBe('sheepshead-backup-2027-01-09.json')
  })

  it('has the app name, version number, time saved and all data', () => {
    const backup = createBackup(DEC_4_EVENING, busyData())
    expect(backup.app).toBe('sheepshead-scorer')
    expect(backup.backupVersion).toBe(BACKUP_VERSION)
    expect(backup.savedAt).toBe(DEC_4_EVENING.toISOString())
    expect(backup.data).toEqual(busyData())
  })

  it('an empty group exports an empty backup', () => {
    expect(createBackup(DEC_4_EVENING, EMPTY).data).toEqual(EMPTY)
  })
})

describe('import backup', () => {
  it('exported then read back gives the same data', () => {
    expect(roundTrip(busyData()).data).toEqual(busyData())
  })

  it('describes what’s in it', () => {
    expect(describeBackup(roundTrip(busyData()))).toBe(
      '1 game in progress (Thu, Dec 3 · 7 players · hand 7), 1 past game, 1 player profile, 2 bump celebration items. Backup saved Fri, Dec 4.',
    )
    expect(describeBackup(roundTrip(EMPTY))).toBe('No game in progress. Backup saved Fri, Dec 4.')
  })

  it('refuses files that aren’t backups', () => {
    for (const text of ['', 'hello', '[]', '{"app":"other"}', 'null']) {
      expect(parseBackup(text)).toEqual({ ok: false, error: 'This file isn’t a Sheepshead Scorer backup.' })
    }
  })

  it('refuses damaged backups', () => {
    const good = createBackup(DEC_4_EVENING, busyData())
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
    const newer = { ...createBackup(DEC_4_EVENING, busyData()), backupVersion: BACKUP_VERSION + 1 }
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
    expect(result.ok && result.backup.data).toEqual({ currentGame: null, lastPlayers: null, pastGames: [], roster: [], celebrations: [] })
  })

  it('a version 1 backup (from before profiles) is upgraded: an empty roster', () => {
    const v1 = { app: 'sheepshead-scorer', backupVersion: 1, savedAt: DEC_4_EVENING.toISOString(), data: { pastGames: [buildSampleGame()] } }
    const result = parseBackup(JSON.stringify(v1))
    expect(result.ok && result.backup.backupVersion).toBe(3)
    expect(result.ok && result.backup.data.roster).toEqual([])
    expect(result.ok && result.backup.data.celebrations).toEqual([])
    expect(result.ok && result.backup.data.pastGames).toHaveLength(1)
  })

  it('a version 2 backup (from before the bump celebration) is upgraded: an empty list', () => {
    const v2 = { app: 'sheepshead-scorer', backupVersion: 2, savedAt: DEC_4_EVENING.toISOString(), data: { roster: [] } }
    const result = parseBackup(JSON.stringify(v2))
    expect(result.ok && result.backup.data.celebrations).toEqual([])
  })

  it('a damaged bump celebration list is refused', () => {
    const bad = createBackup(DEC_4_EVENING, { ...busyData(), celebrations: [{ id: 'x', kind: 'phrase', text: '', createdAt: 1 }] })
    expect(parseBackup(backupToText(bad)).ok).toBe(false)
  })

  it('a damaged roster is refused', () => {
    const bad = { ...createBackup(DEC_4_EVENING, busyData()) }
    bad.data = { ...bad.data, roster: [{ id: 'x', name: 'No nickname' }] as never }
    expect(parseBackup(JSON.stringify(bad))).toEqual({ ok: false, error: 'This backup file is damaged and can’t be read.' })
  })
})

describe('last backup', () => {
  it('shows as Never, today, yesterday or N days ago', () => {
    const now = new Date(2026, 11, 4, 9, 0)
    expect(formatDaysAgo(null, now)).toBe('Never')
    expect(formatDaysAgo(new Date(2026, 11, 4, 1, 0).toISOString(), now)).toBe('today')
    expect(formatDaysAgo(new Date(2026, 11, 3, 23, 50).toISOString(), now)).toBe('yesterday')
    expect(formatDaysAgo(new Date(2026, 11, 1, 12, 0).toISOString(), now)).toBe('3 days ago')
    expect(formatDaysAgo(new Date(2026, 10, 4, 12, 0).toISOString(), now)).toBe('30 days ago')
  })
})
