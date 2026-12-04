// Player profiles: the group's roster (SPEC 5.11).
//
// A profile is one person: name, nickname and (for later) a Venmo username.
// Players in a game point to their profile (`Player.profileId`), so stats can
// follow the same person across nights, and renaming a profile renames them
// everywhere, past games included: screens show games through
// `withProfiles`, which puts each profile's current name and nickname on its
// players.
import { MAX_PLAYERS } from './game'
import { checkName, checkNickname, cleanName, cleanNickname, newPlayerId } from './players'
import type { Check, Game, Player } from './types'

export type ProfileId = string

export interface Profile {
  id: ProfileId
  name: string
  /** 1–4 letters or numbers, unique in the roster (archived profiles included). */
  nickname: string
  /** Venmo username without the @, or '' (used in a later phase). */
  venmo: string
  /** Archived: hidden from the pickers, but kept with all its history. */
  archived: boolean
  /**
   * A guest (this game only, SPEC 5.11): plays and scores normally and stays
   * in that game's history and in "Who owes what", but isn't offered for
   * future games and is left out of lifetime stats. Missing = not a guest.
   */
  guest?: boolean
}

/** The fields typed into the profile form. */
export interface ProfileFields {
  name: string
  nickname: string
  venmo?: string
  /** "Guest (this game only)" instead of "Save to roster". */
  guest?: boolean
}

/** Longest Venmo username. */
export const VENMO_MAX_LENGTH = 30

/** Tidies a typed Venmo username: no spaces, no leading @. */
export function cleanVenmo(venmo: string): string {
  return venmo.replace(/\s+/g, '').replace(/^@+/, '')
}

/** A Venmo username is optional; if given, letters, numbers, - and _ only. */
export function checkVenmo(venmo: string): Check {
  const v = cleanVenmo(venmo)
  if (v === '') return { ok: true }
  if (!/^[A-Za-z0-9_-]+$/.test(v) || v.length > VENMO_MAX_LENGTH) {
    return { ok: false, reason: `Venmo usernames are letters, numbers, - and _ (up to ${VENMO_MAX_LENGTH})` }
  }
  return { ok: true }
}

/**
 * Checks a new or edited profile: a name, a nickname that no other profile
 * has (archived ones included, so old score grids never show two people with
 * the same nickname), and an optional Venmo username.
 * `exceptId` = the profile being edited, which may keep its own nickname.
 */
export function checkProfile(
  fields: ProfileFields,
  roster: Profile[],
  exceptId?: ProfileId,
): Check {
  for (const check of [
    checkName(fields.name),
    checkNickname(fields.nickname, roster, exceptId),
    checkVenmo(fields.venmo ?? ''),
  ]) {
    if (!check.ok) return check
  }
  return { ok: true }
}

/** A new profile with tidied fields. */
export function makeProfile(fields: ProfileFields, id: ProfileId = newPlayerId()): Profile {
  const profile: Profile = {
    id,
    name: cleanName(fields.name),
    nickname: cleanNickname(fields.nickname),
    venmo: cleanVenmo(fields.venmo ?? ''),
    archived: false,
  }
  if (fields.guest) profile.guest = true
  return profile
}

/** True for a guest (this game only). */
export function isGuest(profile: Profile): boolean {
  return profile.guest === true
}

/** A guest added to the roster (SPEC 5.11): same profile, so they keep their history. */
export function addGuestToRoster(profile: Profile): Profile {
  const { guest: _guest, ...rest } = profile
  return rest
}

/** Guests, A to Z (shown apart from the roster). */
export function guestProfiles(roster: Profile[]): Profile[] {
  return roster.filter(isGuest).sort((a, b) => a.name.localeCompare(b.name))
}

/** Profiles that count in lifetime stats: everyone but guests (SPEC 5.11). */
export function statsProfiles(roster: Profile[]): Profile[] {
  return roster.filter((p) => !isGuest(p))
}

/** A profile with edited name, nickname and Venmo (checked first; throws the reason if not allowed). */
export function editProfile(
  profile: Profile,
  fields: ProfileFields,
  roster: Profile[],
): Profile {
  const check = checkProfile(fields, roster, profile.id)
  if (!check.ok) throw new Error(check.reason)
  return { ...makeProfile({ ...fields, guest: profile.guest }, profile.id), archived: profile.archived }
}

/** Profiles to pick from for a game (not archived, not guests), A to Z. */
export function pickableProfiles(roster: Profile[]): Profile[] {
  return roster.filter((p) => !p.archived && !isGuest(p)).sort((a, b) => a.name.localeCompare(b.name))
}

/** The roster A to Z, archived ones last. Guests aren't in the roster (see guestProfiles). */
export function sortedRoster(roster: Profile[]): Profile[] {
  return roster
    .filter((p) => !isGuest(p))
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name))
}

/** A new player in a game, for a profile. Their ID in the game is the profile's ID. */
export function playerFromProfile(profile: Profile): Player {
  return { id: profile.id, profileId: profile.id, name: profile.name, nickname: profile.nickname, active: true }
}

/**
 * The game with each player's current name and nickname from their profile,
 * so a renamed profile shows its new name everywhere (SPEC 5.11). Players
 * with no profile keep what the game has.
 */
export function withProfiles(game: Game, roster: Profile[] | null): Game {
  if (!roster || roster.length === 0) return game
  const byId = new Map(roster.map((p) => [p.id, p]))
  let changed = false
  const players = game.players.map((player) => {
    const profile = player.profileId ? byId.get(player.profileId) : undefined
    if (!profile || (profile.name === player.name && profile.nickname === player.nickname)) return player
    changed = true
    return { ...player, name: profile.name, nickname: profile.nickname }
  })
  return changed ? { ...game, players } : game
}

/** True if the profile is one of the game's players. */
export function inGame(game: Game, profileId: ProfileId): boolean {
  return game.players.some((p) => p.profileId === profileId || p.id === profileId)
}

/** Can this profile join the game in progress? Room left, not already playing, nickname free. */
export function checkAddProfile(game: Game, profile: Profile): Check {
  if (game.players.length >= MAX_PLAYERS) {
    return { ok: false, reason: `${MAX_PLAYERS} players is the most for one game` }
  }
  if (inGame(game, profile.id)) return { ok: false, reason: `${profile.name} is already in this game` }
  return checkNickname(profile.nickname, game.players)
}

/** Adds a profile to the last seat of the game in progress; they start at 0 (SPEC 5.5). */
export function addProfileToGame(game: Game, profile: Profile): Game {
  const check = checkAddProfile(game, profile)
  if (!check.ok) throw new Error(check.reason)
  return { ...game, players: [...game.players, playerFromProfile(profile)] }
}

/** A name compared without capitals or extra spaces: "big  p" matches "Big P". */
export function sameName(a: string, b: string): boolean {
  return cleanName(a).toLocaleLowerCase() === cleanName(b).toLocaleLowerCase()
}

/**
 * "Same as last game" (SPEC 5.2): the last game's players as profiles, in
 * their seat order. A player is found by their profile, or by name for games
 * from before profiles. Archived, guest and unknown players are left out.
 */
export function profilesFromLastGame(lastPlayers: Player[] | null, roster: Profile[]): Profile[] {
  if (!lastPlayers) return []
  const found: Profile[] = []
  for (const player of lastPlayers) {
    const profile =
      roster.find((p) => p.id === player.profileId) ??
      roster.find((p) => !p.archived && !isGuest(p) && sameName(p.name, player.name))
    if (profile && !profile.archived && !isGuest(profile) && !found.includes(profile)) found.push(profile)
  }
  return found
}

/** True if the profile played in any of these games (then it can only be archived, never deleted). */
export function profilePlayed(profileId: ProfileId, games: Game[]): boolean {
  return games.some((g) => g.players.some((p) => p.profileId === profileId))
}

/**
 * A nickname nobody in the roster has yet: the one asked for, or else it with
 * a number on the end (ST → ST2, ST3 …; BIGP → BIG2).
 */
export function freeNickname(nickname: string, roster: { nickname: string }[]): string {
  const nick = cleanNickname(nickname)
  const taken = new Set(roster.map((p) => cleanNickname(p.nickname)))
  if (!taken.has(nick)) return nick
  for (let n = 2; n < 1000; n++) {
    const suffix = String(n)
    const candidate = nick.slice(0, 4 - suffix.length) + suffix
    if (!taken.has(candidate)) return candidate
  }
  return nick // 1000 clashes: can't happen with 9-player games
}
