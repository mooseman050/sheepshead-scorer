// What this phone keeps for itself, in the browser's storage (SPEC 2, 5.13).
//
// Since Phase 6b-1 the games live in the group's shared online database
// (src/group). The phone itself only remembers:
//   - which group it's in (and that group's name, to show it while offline),
//   - when it last exported a backup,
//   - and, from before groups existed, any games it saved on its own
//     ("old phone-only data"), so they can be copied into a group once.
// Everything is saved as text (JSON) under a few fixed names ("keys").
import type { Game, Player } from './engine'

/** Where games were saved on the phone before groups (Phases 2–6a). Only read now. */
export const LEGACY_KEYS = {
  current: 'sheepshead.currentGame',
  lastPlayers: 'sheepshead.lastPlayers',
  past: 'sheepshead.pastGames',
}

const GROUP_KEY = 'sheepshead.group'
const LAST_BACKUP_KEY = 'sheepshead.lastBackupAt'
const LEGACY_DONE_KEY = 'sheepshead.legacyCopiedTo'

/** Bump this if the saved format changes, so old saves can be upgraded. */
const FORMAT_VERSION = 1

/** The bits of the browser's storage we use. Tests pass in a pretend one. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function defaultStore(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null // some browsers block storage in private mode
  }
}

function read<T>(store: KeyValueStore | null, key: string, isValid: (v: unknown) => v is T): T | null {
  if (!store) return null
  try {
    const text = store.getItem(key)
    if (text === null) return null
    const saved = JSON.parse(text) as { version?: number; data?: unknown }
    if (saved.version !== FORMAT_VERSION || !isValid(saved.data)) return null
    return saved.data
  } catch {
    return null // damaged save: treat as nothing saved rather than crash
  }
}

function write(store: KeyValueStore | null, key: string, data: unknown): void {
  if (!store) return
  try {
    store.setItem(key, JSON.stringify({ version: FORMAT_VERSION, data }))
  } catch {
    // Storage full or blocked. Nothing more we can do here.
  }
}

// ---- Checking that saved data has the right shape ----

export function isPlayerList(v: unknown): v is Player[] {
  return (
    Array.isArray(v) &&
    v.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.nickname === 'string')
  )
}

export function isGame(v: unknown): v is Game {
  const g = v as Game
  return (
    !!g &&
    typeof g.date === 'string' &&
    isPlayerList(g.players) &&
    Array.isArray(g.entries) &&
    typeof g.currentPasses === 'number' &&
    typeof g.doublersLeft === 'number'
  )
}

export function isGameList(v: unknown): v is Game[] {
  return Array.isArray(v) && v.every(isGame)
}

// ---- Which group this phone is in ----

/** The group this phone is in. The name and practice flag are a copy, for showing offline. */
export interface Membership {
  id: string
  name: string
  practice: boolean
}

function isMembership(v: unknown): v is Membership {
  const m = v as Membership
  return !!m && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.practice === 'boolean'
}

export function loadMembership(store = defaultStore()): Membership | null {
  return read(store, GROUP_KEY, isMembership)
}

export function saveMembership(membership: Membership, store = defaultStore()): void {
  write(store, GROUP_KEY, membership)
}

/** This phone leaves its group (the group's games stay in the group). */
export function clearMembership(store = defaultStore()): void {
  store?.removeItem(GROUP_KEY)
}

// ---- All of a group's data at once (for backups) ----

/** Everything in a backup: a game in progress, the last players, and past games. */
export interface AllData {
  currentGame: Game | null
  lastPlayers: Player[] | null
  pastGames: Game[]
}

// ---- Old phone-only data (from before groups) ----

/** Games this phone saved on its own before groups, or null if there are none. */
export function loadLegacyData(store = defaultStore()): AllData | null {
  const data: AllData = {
    currentGame: read(store, LEGACY_KEYS.current, isGame),
    lastPlayers: read(store, LEGACY_KEYS.lastPlayers, isPlayerList),
    pastGames: read(store, LEGACY_KEYS.past, isGameList) ?? [],
  }
  return data.currentGame || data.pastGames.length > 0 ? data : null
}

const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string')

/** True once the old phone-only data was copied into (or declined for) this group. */
export function isLegacyHandled(groupId: string, store = defaultStore()): boolean {
  return (read(store, LEGACY_DONE_KEY, isStringList) ?? []).includes(groupId)
}

export function markLegacyHandled(groupId: string, store = defaultStore()): void {
  const done = read(store, LEGACY_DONE_KEY, isStringList) ?? []
  if (!done.includes(groupId)) write(store, LEGACY_DONE_KEY, [...done, groupId])
}

// ---- Last backup (per group, on this phone; not app data, so not in the backup itself) ----

/** When this phone last exported a backup of the group (an ISO time), or null. */
export function loadLastBackupTime(groupId: string, store = defaultStore()): string | null {
  return read(store, `${LAST_BACKUP_KEY}.${groupId}`, (v): v is string => typeof v === 'string')
}

export function saveLastBackupTime(groupId: string, time: string, store = defaultStore()): void {
  write(store, `${LAST_BACKUP_KEY}.${groupId}`, time)
}
