// Converting games from before profiles (SPEC 5.11, Phase 6c).
//
// Games saved before the roster existed have players with just a name and a
// nickname. Converting links each of them to a roster profile, matching by
// name (capitals and extra spaces don't matter): every game with a "Commy"
// points to the same Commy profile. Anyone not in the roster yet gets a new
// profile. Plain functions, no database, so they're easy to test.
//
// A new profile's ID comes from the name ("n-" + a fingerprint of it), so two
// phones converting the same games at the same moment create the same
// profiles instead of two copies of each person.
import { cleanName, freeNickname, sameName, type Game, type Player, type Profile } from '../engine'
import { hash } from './actions'

/** The ID a converted player's new profile gets: the same name always gives the same ID. */
export function convertedProfileId(name: string, extra = ''): string {
  return `n-${hash(cleanName(name).toLocaleLowerCase() + extra)}`
}

/** True if any player in the game has no profile yet. */
export function needsConversion(game: Game): boolean {
  return game.players.some((p) => !p.profileId)
}

export interface ConversionItem<K> {
  /** Which game (e.g. its ID in Past Games, or "current"). */
  key: K
  game: Game
}

export interface Conversion<K> {
  /** New roster profiles. */
  profiles: Profile[]
  /** The converted games: only those that changed. */
  games: ConversionItem<K>[]
  /** Nicknames changed to keep them unique in the roster, e.g. Stephen: ST → ST2. */
  nicknameChanges: { name: string; from: string; to: string }[]
}

/**
 * Links every player without a profile to one (SPEC 5.11). Games are done in
 * the order given (oldest first, so the first person to use a nickname keeps
 * it). A player matches a profile with the same name, preferring one that
 * isn't archived; in one game, two players are never the same profile. With
 * no match, a new profile is made with the player's name and nickname; if
 * someone else already has that nickname, it gets a number (ST → ST2).
 */
export function planConversion<K>(roster: Profile[], items: ConversionItem<K>[]): Conversion<K> {
  const all = [...roster]
  const result: Conversion<K> = { profiles: [], games: [], nicknameChanges: [] }

  for (const { key, game } of items) {
    if (!needsConversion(game)) continue
    const used = new Set(game.players.map((p) => p.profileId).filter((id): id is string => !!id))
    const players = game.players.map((player): Player => {
      if (player.profileId) return player
      const matches = all.filter((p) => sameName(p.name, player.name) && !used.has(p.id))
      const match = matches.find((p) => !p.archived) ?? matches[0]
      const profile = match ?? newProfileFor(player, all, result)
      used.add(profile.id)
      return { ...player, profileId: profile.id }
    })
    result.games.push({ key, game: { ...game, players } })
  }
  return result
}

function newProfileFor<K>(player: Player, all: Profile[], result: Conversion<K>): Profile {
  // Two people with the same name in one game (rare): the second gets an ID from name + nickname.
  let id = convertedProfileId(player.name)
  for (let n = 1; all.some((p) => p.id === id); n++) id = convertedProfileId(player.name, `|${player.nickname}|${n}`)
  const nickname = freeNickname(player.nickname, all)
  const profile: Profile = { id, name: cleanName(player.name), nickname, venmo: '', archived: false }
  if (nickname !== player.nickname) result.nicknameChanges.push({ name: profile.name, from: player.nickname, to: nickname })
  all.push(profile)
  result.profiles.push(profile)
  return profile
}

/**
 * What was converted, in plain English, e.g. "3 games were converted. 7 players
 * were added to the roster: Big P, Commy, …. Nickname changed to keep them
 * unique: Stephen ST → ST2." Null if nothing changed.
 */
export function describeConversion<K>(conversion: Conversion<K>): string | null {
  const { profiles, games, nicknameChanges } = conversion
  if (games.length === 0 && profiles.length === 0) return null
  const parts: string[] = []
  parts.push(`${games.length} game${games.length === 1 ? ' was' : 's were'} linked to player profiles.`)
  if (profiles.length > 0) {
    const names = profiles.map((p) => `${p.name} (${p.nickname})`).sort((a, b) => a.localeCompare(b))
    parts.push(
      `${profiles.length} player${profiles.length === 1 ? ' was' : 's were'} added to the roster: ${names.join(', ')}.`,
    )
  }
  if (nicknameChanges.length > 0) {
    const changes = nicknameChanges.map((c) => `${c.name} ${c.from} → ${c.to}`).join(', ')
    parts.push(`Nickname${nicknameChanges.length === 1 ? '' : 's'} changed to keep them unique: ${changes}.`)
  }
  return parts.join(' ')
}
