// Decisions about the group's games that aren't scoring rules: which game is
// kept when a new one starts, and what a backup import adds (SPEC 5.1, 5.9).
// Plain functions, no database, so they're easy to test.
import { cleanItem, sortItems, type CelebrationItem } from '../celebration/items'
import { freeNickname, type Game, type Profile } from '../engine'
import type { AllData } from '../storage'
import type { GroupState, ImportPlan, PastGame } from './types'

/**
 * The same data always gives the same text, whatever order its fields are in
 * (the database may hand them back in a different order). Missing and
 * `undefined` fields count as the same.
 */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    const parts = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    return `{${parts.join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** A short "fingerprint" of a text (the cyrb53 hash): equal texts always give equal fingerprints. */
export function hash(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/**
 * A past game's ID in the database comes from its contents, so the same game
 * always lands in the same place. That's what stops an import from adding a
 * game twice.
 */
export function pastGameId(game: Game): string {
  return `g-${hash(stableStringify(game))}`
}

export function sameGame(a: Game, b: Game): boolean {
  return stableStringify(a) === stableStringify(b)
}

/**
 * When a new game starts, the game in progress is kept for Past Games, unless
 * nothing was ever recorded in it (SPEC 5.1). Discarding a game is the only
 * way to throw one away.
 */
export function gameToKeep(current: Game | null): PastGame | null {
  return current && current.entries.length > 0 ? { id: pastGameId(current), game: current } : null
}

/**
 * What importing a backup adds to the group. An import never deletes or
 * replaces anything in the group:
 * - past games are added, skipping any the group already has;
 * - the backup's game in progress becomes the group's game in progress if the
 *   group has none; otherwise it's added to past games;
 * - the last players are only filled in if the group has none.
 * Importing the same backup a second time adds nothing.
 */
export function planImport(
  data: AllData,
  state: GroupState,
  existing: PastGame[],
  roster: Profile[] = [],
  celebrations: CelebrationItem[] = [],
): ImportPlan {
  // A past game is known by its ID, and by its contents (a game converted to
  // profiles keeps its old ID, but a backup made since has the new contents).
  const known = new Set([...existing.map((p) => p.id), ...existing.map((p) => pastGameId(p.game))])
  if (state.game) known.add(pastGameId(state.game))
  const plan: ImportPlan = { setGame: null, setLastPlayers: null, addPast: [], currentToPast: false, alreadyThere: 0 }

  // Roster profiles the group doesn't have yet. A clashing nickname gets a number (ST → ST2).
  const all = [...roster]
  for (const profile of data.roster ?? []) {
    if (all.some((p) => p.id === profile.id)) continue
    const added = { ...profile, nickname: freeNickname(profile.nickname, all) }
    all.push(added)
    ;(plan.addProfiles ??= []).push(added)
  }

  // Bump celebration phrases and clips the group doesn't have yet.
  const haveItems = new Set(celebrations.map((c) => c.id))
  for (const item of data.celebrations ?? []) {
    if (haveItems.has(item.id)) continue
    haveItems.add(item.id)
    ;(plan.addCelebrations ??= []).push(cleanItem(item))
  }

  const addPast = (game: Game) => {
    const id = pastGameId(game)
    if (known.has(id)) {
      plan.alreadyThere++
      return false
    }
    known.add(id)
    plan.addPast.push({ id, game })
    return true
  }

  for (const game of data.pastGames) addPast(game)

  const incoming = data.currentGame
  if (incoming) {
    if (known.has(pastGameId(incoming))) plan.alreadyThere++
    else if (!state.game) plan.setGame = incoming
    else if (incoming.entries.length > 0) plan.currentToPast = addPast(incoming)
  }

  if (!plan.setGame && !state.lastPlayers && data.lastPlayers) plan.setLastPlayers = data.lastPlayers
  return plan
}

/** True if the import would add nothing at all. */
export function isEmptyImport(plan: ImportPlan): boolean {
  return !plan.setGame && !plan.setLastPlayers && plan.addPast.length === 0 && !plan.addProfiles?.length && !plan.addCelebrations?.length
}

const games = (n: number) => `${n} past game${n === 1 ? '' : 's'}`

/**
 * What an import will do, in plain English, e.g.
 * "Adds to “Thursday Night”: the game in progress, and 2 past games. 1 game is already there and is skipped."
 */
export function describeImportPlan(plan: ImportPlan, groupName: string): string {
  const skipped =
    plan.alreadyThere > 0
      ? ` ${plan.alreadyThere} game${plan.alreadyThere === 1 ? ' is' : 's are'} already there and ${plan.alreadyThere === 1 ? 'is' : 'are'} skipped.`
      : ''
  if (isEmptyImport(plan)) return `Everything in this backup is already in “${groupName}”. Nothing to import.`

  const parts: string[] = []
  if (plan.setGame) parts.push('the game in progress')
  if (plan.addPast.length > 0) parts.push(games(plan.addPast.length))
  const profiles = plan.addProfiles?.length ?? 0
  if (profiles > 0) parts.push(`${profiles} player profile${profiles === 1 ? '' : 's'}`)
  const bumps = plan.addCelebrations?.length ?? 0
  if (bumps > 0) parts.push(`${bumps} bump celebration item${bumps === 1 ? '' : 's'}`)
  if (parts.length === 0) parts.push('the players from the last game')
  const note = plan.currentToPast
    ? ` The backup’s game in progress goes to past games, because “${groupName}” already has a game in progress.`
    : ''
  return `Adds to “${groupName}”: ${parts.join(', and ')}.${note}${skipped} Nothing in the group is deleted.`
}

/** The group's data in the shape of a backup file (SPEC 5.9). */
export function groupBackupData(
  state: GroupState,
  past: PastGame[],
  roster: Profile[] = [],
  celebrations: CelebrationItem[] = [],
): AllData {
  return {
    currentGame: state.game,
    lastPlayers: state.lastPlayers,
    pastGames: past.map((p) => p.game).sort((a, b) => a.date.localeCompare(b.date)),
    roster: [...roster].sort((a, b) => a.name.localeCompare(b.name)),
    celebrations: sortItems(celebrations).map(cleanItem),
  }
}
