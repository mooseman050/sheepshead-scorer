// Saves games on this phone, in the browser's storage (SPEC 2).
// Everything is saved as text (JSON) under a few fixed names ("keys").
import type { Game, Player } from './engine'

const KEYS = {
  current: 'sheepshead.currentGame',
  lastPlayers: 'sheepshead.lastPlayers',
  past: 'sheepshead.pastGames',
}

/** Bump this if the saved format changes, so old saves can be upgraded. */
const FORMAT_VERSION = 1

/** The bits of the browser's storage we use. Tests pass in a pretend one. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function defaultStore(): KeyValueStore | null {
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

function isPlayerList(v: unknown): v is Player[] {
  return (
    Array.isArray(v) &&
    v.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.nickname === 'string')
  )
}

function isGame(v: unknown): v is Game {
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

function isGameList(v: unknown): v is Game[] {
  return Array.isArray(v) && v.every(isGame)
}

/** The game in progress, or null if there isn't one. */
export function loadCurrentGame(store = defaultStore()): Game | null {
  return read(store, KEYS.current, isGame)
}

/** Saves the game in progress, and remembers its players for the next game. */
export function saveCurrentGame(game: Game, store = defaultStore()): void {
  write(store, KEYS.current, game)
  write(store, KEYS.lastPlayers, game.players)
}

/** The players from the most recent game, in seat order, or null. */
export function loadLastPlayers(store = defaultStore()): Player[] | null {
  return read(store, KEYS.lastPlayers, isPlayerList)
}

/** Finished or replaced games, oldest first. Shown on the Past Games screen later. */
export function loadPastGames(store = defaultStore()): Game[] {
  return read(store, KEYS.past, isGameList) ?? []
}

/**
 * Starts a new game. A game already in progress is kept in past games, not
 * thrown away (unless nothing was ever scored in it).
 */
export function replaceCurrentGame(game: Game, store = defaultStore()): void {
  const old = loadCurrentGame(store)
  if (old && old.entries.length > 0) write(store, KEYS.past, [...loadPastGames(store), old])
  saveCurrentGame(game, store)
}
