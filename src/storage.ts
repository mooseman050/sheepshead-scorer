// What this phone keeps for itself, in the browser's storage (SPEC 2, 5.13).
//
// Since Phase 6b-1 the games live in the group's shared online database
// (src/group). The phone itself only remembers:
//   - which group it's in (and that group's name, to show it while offline),
//   - when it last exported a backup,
//   - the name of whoever scores on this phone (SPEC 5.14),
//   - which roster profile scores on this phone (per group, SPEC 5.14),
//   - changes it made as the scorer that the database hasn't confirmed yet,
//     and any that were refused because someone else took over scoring,
//   - a game started with no connection, until it reaches the group (SPEC 5.7),
//   - the game in progress it last saw, to say if it was ended automatically,
//   - and, from before groups existed, any games it saved on its own
//     ("old phone-only data"), so they can be copied into a group once.
// Everything is saved as text (JSON) under a few fixed names ("keys").
import type { CelebrationItem } from './celebration/items'
import type { Game, Player, Profile } from './engine'
import type { Scorer } from './group/scorer'
import { isScorerRecord } from './group/scorer'
import type { LostChanges, Outbox } from './group/unsaved'

/** Where games were saved on the phone before groups (Phases 2–6a). Only read now. */
export const LEGACY_KEYS = {
  current: 'sheepshead.currentGame',
  lastPlayers: 'sheepshead.lastPlayers',
  past: 'sheepshead.pastGames',
}

const GROUP_KEY = 'sheepshead.group'
const LAST_BACKUP_KEY = 'sheepshead.lastBackupAt'
const LEGACY_DONE_KEY = 'sheepshead.legacyCopiedTo'
const SCORER_NAME_KEY = 'sheepshead.scorerName'
const OUTBOX_KEY = 'sheepshead.unconfirmed'
const LOST_KEY = 'sheepshead.unsaved'
const SCORER_PROFILE_KEY = 'sheepshead.scorerProfile'
const OFFLINE_GAME_KEY = 'sheepshead.offlineGame'
const MEMBER_KEY = 'sheepshead.member'
const LAST_SEEN_KEY = 'sheepshead.lastSeenGame'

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

export function isProfile(v: unknown): v is Profile {
  const p = v as Profile
  return (
    !!p &&
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.nickname === 'string' &&
    typeof p.venmo === 'string' &&
    typeof p.archived === 'boolean' &&
    (p.guest === undefined || typeof p.guest === 'boolean')
  )
}

export function isProfileList(v: unknown): v is Profile[] {
  return Array.isArray(v) && v.every(isProfile)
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

/** Everything in a backup: a game in progress, the last players, past games and the roster. */
export interface AllData {
  currentGame: Game | null
  lastPlayers: Player[] | null
  pastGames: Game[]
  /** The group's player profiles (backup version 2 and later; missing = none). */
  roster?: Profile[]
  /** The bump celebration phrases and clips (backup version 3 and later; missing = none). */
  celebrations?: CelebrationItem[]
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

// ---- Who scores on this phone (SPEC 5.14) ----

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** The name of whoever scores on this phone, or null if it was never asked. */
export function loadScorerName(store = defaultStore()): string | null {
  return read(store, SCORER_NAME_KEY, isText)
}

export function saveScorerName(name: string, store = defaultStore()): void {
  write(store, SCORER_NAME_KEY, name)
}

/** The roster profile of whoever scores on this phone, in this group, or null if not chosen yet. */
export function loadScorerProfile(groupId: string, store = defaultStore()): string | null {
  return read(store, `${SCORER_PROFILE_KEY}.${groupId}`, isText)
}

export function saveScorerProfile(groupId: string, profileId: string, store = defaultStore()): void {
  write(store, `${SCORER_PROFILE_KEY}.${groupId}`, profileId)
}

// ---- A game started with no connection, until it reaches the group (SPEC 5.7) ----

/** A game started on this phone while offline: it isn't the group's game in progress yet. */
export interface OfflineGame {
  game: Game
  /** This phone as its scorer; `lastActive` = when it last changed (for auto-end). */
  scorer: Scorer
}

function isOfflineGame(v: unknown): v is OfflineGame {
  const o = v as OfflineGame
  return !!o && isGame(o.game) && isScorerRecord(o.scorer)
}

export function loadOfflineGame(groupId: string, store = defaultStore()): OfflineGame | null {
  return read(store, `${OFFLINE_GAME_KEY}.${groupId}`, isOfflineGame)
}

export function saveOfflineGame(groupId: string, game: OfflineGame | null, store = defaultStore()): void {
  if (game) write(store, `${OFFLINE_GAME_KEY}.${groupId}`, game)
  else store?.removeItem(`${OFFLINE_GAME_KEY}.${groupId}`)
}

// ---- The game in progress this phone last saw (to tell if it was auto-ended) ----

/** Its Past Games ID (see pastGameId) and date. */
export interface LastSeenGame {
  pastId: string
  date: string
}

function isLastSeen(v: unknown): v is LastSeenGame {
  const l = v as LastSeenGame
  return !!l && typeof l.pastId === 'string' && typeof l.date === 'string'
}

export function loadLastSeenGame(groupId: string, store = defaultStore()): LastSeenGame | null {
  return read(store, `${LAST_SEEN_KEY}.${groupId}`, isLastSeen)
}

export function saveLastSeenGame(groupId: string, seen: LastSeenGame | null, store = defaultStore()): void {
  if (seen) write(store, `${LAST_SEEN_KEY}.${groupId}`, seen)
  else store?.removeItem(`${LAST_SEEN_KEY}.${groupId}`)
}

// ---- The scorer's changes the database hasn't confirmed yet (per group) ----

function isOutbox(v: unknown): v is Outbox {
  const o = v as Outbox
  return !!o && isGame(o.mine) && (o.base === null || isGame(o.base)) && (o.ended === undefined || typeof o.ended === 'boolean')
}

export function loadOutbox(groupId: string, store = defaultStore()): Outbox | null {
  return read(store, `${OUTBOX_KEY}.${groupId}`, isOutbox)
}

export function saveOutbox(groupId: string, outbox: Outbox | null, store = defaultStore()): void {
  if (outbox) write(store, `${OUTBOX_KEY}.${groupId}`, outbox)
  else store?.removeItem(`${OUTBOX_KEY}.${groupId}`)
}

// ---- Changes refused because someone else took over (kept until "OK") ----

function isLost(v: unknown): v is LostChanges {
  const l = v as LostChanges
  return !!l && (typeof l.takenBy === 'string' || l.takenBy === null) && Array.isArray(l.items) && l.items.every((i) => typeof i === 'string')
}

export function loadLostChanges(groupId: string, store = defaultStore()): LostChanges | null {
  return read(store, `${LOST_KEY}.${groupId}`, isLost)
}

export function saveLostChanges(groupId: string, lost: LostChanges | null, store = defaultStore()): void {
  if (lost) write(store, `${LOST_KEY}.${groupId}`, lost)
  else store?.removeItem(`${LOST_KEY}.${groupId}`)
}

// ---- On the group's member list (SPEC 5.13) ----

/** True once the database confirmed this phone is on the group's member list (no need to check again). */
export function loadMemberFlag(groupId: string, store = defaultStore()): boolean {
  return read(store, `${MEMBER_KEY}.${groupId}`, (v): v is boolean => v === true) === true
}

export function saveMemberFlag(groupId: string, member: boolean, store = defaultStore()): void {
  if (member) write(store, `${MEMBER_KEY}.${groupId}`, true)
  else store?.removeItem(`${MEMBER_KEY}.${groupId}`)
}
