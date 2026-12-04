// Backup and restore (SPEC 5.9): all app data in one JSON file.
//
// The file looks like:
//   { "app": "sheepshead-scorer", "backupVersion": 1, "savedAt": "2026-12-04T21:30:00.000Z",
//     "data": { "currentGame": …, "lastPlayers": …, "pastGames": [ … ], "roster": [ … ],
//               "celebrations": [ … ] } }
//
// Since Phase 6b-1 the data is the group's (from the shared database), and an
// import adds to the group instead of replacing anything (see planImport in
// group/actions.ts). The file format didn't change, so old phone-only backups
// still import.
//
// Version 2 (Phase 6c) added the roster; version 3 (Phase 6d-1) the bump
// celebration phrases and clips. When the format changes again, raise
// BACKUP_VERSION and add a step to UPGRADES that turns the old "data" into the
// new one. Older backups then still import.
import { isCelebrationList } from './celebration/items'
import { gameStatus } from './engine'
import { formatDate } from './format'
import { type AllData, isGame, isGameList, isPlayerList, isProfileList } from './storage'

export const BACKUP_APP = 'sheepshead-scorer'
/** 2 (Phase 6c): adds the roster of player profiles. 3 (Phase 6d-1): adds the bump celebration list. */
export const BACKUP_VERSION = 3

export interface BackupFile {
  app: typeof BACKUP_APP
  backupVersion: number
  /** When the backup was made, as an ISO time. */
  savedAt: string
  data: AllData
}

/**
 * Upgrade steps: UPGRADES[n] turns version n data into version n + 1 data.
 */
const UPGRADES: Record<number, (data: Record<string, unknown>) => Record<string, unknown>> = {
  // Version 1 had no roster: an empty one. Its games' players are linked to
  // profiles (matched by name) after the import, like any game from before profiles.
  1: (data) => ({ ...data, roster: [] }),
  // Version 2 had no bump celebration list: an empty one.
  2: (data) => ({ ...data, celebrations: [] }),
}

/** Makes a backup of the given data (all of a group's games). */
export function createBackup(now: Date, data: AllData): BackupFile {
  return { app: BACKUP_APP, backupVersion: BACKUP_VERSION, savedAt: now.toISOString(), data }
}

/** The backup as the text that goes into the file. */
export function backupToText(backup: BackupFile): string {
  return JSON.stringify(backup, null, 1)
}

/** "sheepshead-backup-2026-12-04.json" (the phone's local date). */
export function backupFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `sheepshead-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string }

const NOT_A_BACKUP = 'This file isn’t a Sheepshead Scorer backup.'
const DAMAGED = 'This backup file is damaged and can’t be read.'

/** Reads a backup file's text. Never throws: a bad file gives a plain-English error. */
export function parseBackup(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: NOT_A_BACKUP }
  }
  if (!raw || typeof raw !== 'object') return { ok: false, error: NOT_A_BACKUP }
  const file = raw as Record<string, unknown>
  if (file.app !== BACKUP_APP) return { ok: false, error: NOT_A_BACKUP }

  const version = file.backupVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { ok: false, error: DAMAGED }
  if (version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup is from a newer version of the app. Update the app, then try again.' }
  }
  if (typeof file.savedAt !== 'string' || Number.isNaN(new Date(file.savedAt).getTime())) {
    return { ok: false, error: DAMAGED }
  }
  if (!file.data || typeof file.data !== 'object') return { ok: false, error: DAMAGED }

  let data = file.data as Record<string, unknown>
  for (let v = version; v < BACKUP_VERSION; v++) data = UPGRADES[v](data)

  const currentGame = data.currentGame ?? null
  const lastPlayers = data.lastPlayers ?? null
  const pastGames = data.pastGames ?? []
  const roster = data.roster ?? []
  const celebrations = data.celebrations ?? []
  if (
    (currentGame !== null && !isGame(currentGame)) ||
    (lastPlayers !== null && !isPlayerList(lastPlayers)) ||
    !isGameList(pastGames) ||
    !isProfileList(roster) ||
    !isCelebrationList(celebrations)
  ) {
    return { ok: false, error: DAMAGED }
  }

  return {
    ok: true,
    backup: {
      app: BACKUP_APP,
      backupVersion: BACKUP_VERSION,
      savedAt: file.savedAt,
      data: { currentGame, lastPlayers, pastGames, roster, celebrations },
    },
  }
}

/** The local date of an ISO time, as "2026-12-04". */
function localISODate(time: string): string {
  const d = new Date(time)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * What's in a backup, in plain English, e.g.
 * "1 game in progress (Fri, Dec 4 · 7 players · hand 12), 2 past games. Backup saved Fri, Dec 4."
 */
export function describeBackup(backup: BackupFile): string {
  const { currentGame, pastGames } = backup.data
  const parts: string[] = []
  if (currentGame) {
    const hand = gameStatus(currentGame).handNumber
    parts.push(`1 game in progress (${formatDate(currentGame.date)} · ${currentGame.players.length} players · hand ${hand})`)
  } else {
    parts.push('No game in progress')
  }
  if (pastGames.length > 0) parts.push(`${pastGames.length} past game${pastGames.length === 1 ? '' : 's'}`)
  const roster = backup.data.roster?.length ?? 0
  if (roster > 0) parts.push(`${roster} player profile${roster === 1 ? '' : 's'}`)
  const bumps = backup.data.celebrations?.length ?? 0
  if (bumps > 0) parts.push(`${bumps} bump celebration item${bumps === 1 ? '' : 's'}`)
  return `${parts.join(', ')}. Backup saved ${formatDate(localISODate(backup.savedAt))}.`
}
