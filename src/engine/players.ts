// Player rules: names, nicknames, seat order, player count (SPEC 3.1, 5.2, 5.5).
import { createGame, MAX_PLAYERS, MIN_PLAYERS } from './game'
import type { Check, Game, Player, PlayerId } from './types'

/** Longest name allowed, so names fit on a phone screen. */
export const NAME_MAX_LENGTH = 24

/** A new, unique player ID. */
export function newPlayerId(): PlayerId {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** The default nickname: the first two letters of the name, in capitals. "Big P" → "BI". */
export function defaultNickname(name: string): string {
  const letters = name.match(/\p{L}/gu) ?? []
  return letters.slice(0, 2).join('').toLocaleUpperCase()
}

/** Anyone with a name and nickname: a player in a game, or a roster profile. */
export type NamedPerson = Pick<Player, 'id' | 'name' | 'nickname'>

/** Longest nickname allowed (SPEC 3.1). */
export const NICKNAME_MAX_LENGTH = 4

/** Tidies a typed nickname: no spaces, capitals. */
export function cleanNickname(nickname: string): string {
  return nickname.replace(/\s+/g, '').toLocaleUpperCase()
}

/** Tidies a typed name: no spaces at the ends, single spaces inside. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

export function checkName(name: string): Check {
  const n = cleanName(name)
  if (n === '') return { ok: false, reason: 'Type a name' }
  if (n.length > NAME_MAX_LENGTH) {
    return { ok: false, reason: `Names can be up to ${NAME_MAX_LENGTH} letters` }
  }
  return { ok: true }
}

/**
 * A nickname is 1 to 4 letters or numbers, not used by anyone else in the game.
 * `exceptId` is the player being edited, who may keep their own nickname.
 */
export function checkNickname(nickname: string, players: NamedPerson[], exceptId?: PlayerId): Check {
  const nick = cleanNickname(nickname)
  if (!/^[\p{L}\p{N}]{1,4}$/u.test(nick)) {
    return { ok: false, reason: `Nicknames are 1 to ${NICKNAME_MAX_LENGTH} letters or numbers` }
  }
  const taken = players.find((p) => p.id !== exceptId && cleanNickname(p.nickname) === nick)
  if (taken) return { ok: false, reason: `${nick} is already ${taken.name}’s nickname` }
  return { ok: true }
}

/** Can another player be added? The most is 9. */
export function checkRoomForPlayer(players: Player[]): Check {
  if (players.length >= MAX_PLAYERS) {
    return { ok: false, reason: `${MAX_PLAYERS} players is the most for one game` }
  }
  return { ok: true }
}

/** Checks a new player's name and nickname, and that there is room for them. */
export function checkNewPlayer(name: string, nickname: string, players: Player[]): Check {
  for (const check of [
    checkRoomForPlayer(players),
    checkName(name),
    checkNickname(nickname, players),
  ]) {
    if (!check.ok) return check
  }
  return { ok: true }
}

/** Checks a name and nickname change for an existing player. */
export function checkPlayerEdit(
  playerId: PlayerId,
  name: string,
  nickname: string,
  players: Player[],
): Check {
  const nameCheck = checkName(name)
  if (!nameCheck.ok) return nameCheck
  return checkNickname(nickname, players, playerId)
}

function assertOk(check: Check): void {
  if (!check.ok) throw new Error(check.reason)
}

/** Makes a new active player with a tidied name and nickname (and its roster profile, if it has one). */
export function makePlayer(name: string, nickname: string, id: PlayerId = newPlayerId(), profileId?: string): Player {
  const player: Player = { id, name: cleanName(name), nickname: cleanNickname(nickname), active: true }
  if (profileId) player.profileId = profileId
  return player
}

/** Adds a player to the last seat of a list (used during setup). */
export function addPlayerToList(players: Player[], name: string, nickname: string): Player[] {
  assertOk(checkNewPlayer(name, nickname, players))
  return [...players, makePlayer(name, nickname)]
}

/** Removes a player from a list (used during setup). */
export function removePlayerFromList(players: Player[], playerId: PlayerId): Player[] {
  return players.filter((p) => p.id !== playerId)
}

/** Moves the player at seat position `from` to position `to` (0-based). */
export function moveSeat<T>(players: T[], from: number, to: number): T[] {
  if (from < 0 || from >= players.length || to < 0 || to >= players.length) return players
  const list = [...players]
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved)
  return list
}

/** Is the player count OK to start? 5 to 9 players (SPEC 3.1, 5.2). */
export function checkPlayerCount(players: Player[]): Check {
  const n = players.length
  if (n < MIN_PLAYERS) {
    const more = MIN_PLAYERS - n
    return { ok: false, reason: `Add ${more} more player${more === 1 ? '' : 's'} — you need at least ${MIN_PLAYERS}` }
  }
  if (n > MAX_PLAYERS) {
    return { ok: false, reason: `${n} players is too many — ${MAX_PLAYERS} is the most` }
  }
  return { ok: true }
}

/** Can a game start with these players? Right count, and every nickname valid and unique. */
export function checkNewGame(players: Player[]): Check {
  const count = checkPlayerCount(players)
  if (!count.ok) return count
  for (const p of players) {
    const check = checkPlayerEdit(p.id, p.name, p.nickname, players)
    if (!check.ok) return { ok: false, reason: `${p.name || 'A player'}: ${check.reason}` }
  }
  return { ok: true }
}

/**
 * Starts a new game. Everyone starts at 0 and is active; seat 1 deals first.
 * The players' IDs are kept, so the same person can be followed across games.
 */
export function startNewGame(players: Player[], date: string): Game {
  assertOk(checkNewGame(players))
  return createGame(
    players.map((p) => makePlayer(p.name, p.nickname, p.id, p.profileId)),
    date,
  )
}

/** The players to offer for a new game, from an earlier game: same order, all active. */
export function playersForNewGame(players: Player[]): Player[] {
  return players.map((p) => makePlayer(p.name, p.nickname, p.id, p.profileId))
}

// ---- During a game (Players screen, SPEC 5.5) ------------------------------

/** Adds a player to the last seat during a game. They start at 0. */
export function addPlayerToGame(game: Game, name: string, nickname: string): Game {
  return { ...game, players: addPlayerToList(game.players, name, nickname) }
}

/** Changes a player's name and nickname. Scores are unchanged. */
export function editPlayer(game: Game, playerId: PlayerId, name: string, nickname: string): Game {
  if (!game.players.some((p) => p.id === playerId)) throw new Error('That player is not in this game')
  assertOk(checkPlayerEdit(playerId, name, nickname, game.players))
  return {
    ...game,
    players: game.players.map((p) =>
      p.id === playerId ? { ...p, name: cleanName(name), nickname: cleanNickname(nickname) } : p,
    ),
  }
}

/**
 * Moves a player to a new seat during a game. Past hands don't change; future
 * dealer rotation follows the new order (SPEC 5.5).
 */
export function moveSeatInGame(game: Game, from: number, to: number): Game {
  return { ...game, players: moveSeat(game.players, from, to) }
}
