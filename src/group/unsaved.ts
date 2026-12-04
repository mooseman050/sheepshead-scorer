// Changes that couldn't be saved (SPEC 5.14, offline case).
//
// The scoring phone keeps a note (the "outbox") of the game it last saved
// until the database confirms it. If the database refuses it because another
// phone took over scoring in the meantime, those changes are listed in plain
// English, so the new scorer can enter them again. Nothing is lost silently.
import { describeEntry, type Entry, type Game } from '../engine'
import { stableStringify } from './actions'
import { isMe } from './scorer'
import type { GroupState } from './types'

/** The scorer's changes that the database hasn't confirmed yet. */
export interface Outbox {
  /** The game as the database last confirmed it, before these changes (null = none). */
  base: Game | null
  /** The game with this phone's latest changes. */
  mine: Game
  /** True once this phone ended the game (End game or auto-end, SPEC 5.1). */
  ended?: boolean
}

/** Changes the database refused (normally because someone else took over scoring). */
export interface LostChanges {
  /** Who is scoring now, or null if this phone still is (the game changed some other way). */
  takenBy: string | null
  /** One line per change, with its details. */
  items: string[]
}

/** The outbox after saving `game`: keeps the original base until the database confirms. */
export function addToOutbox(outbox: Outbox | null, confirmed: Game | null, game: Game): Outbox {
  return { base: outbox ? outbox.base : confirmed, mine: game }
}

const sameEntry = (a: Entry | undefined, b: Entry | undefined) =>
  a !== undefined && b !== undefined && stableStringify(a) === stableStringify(b)

/** Two copies of the same night's game (not a different, newer game). */
const sameNight = (a: Game | null, b: Game | null): b is Game => !!a && !!b && a.date === b.date

/**
 * What's in `mine` that isn't in `base` (what the database had before), and
 * isn't in `server` either (what the database has now), one line each.
 */
export function unsavedItems(mine: Game, base: Game | null, server: Game | null): string[] {
  const before = sameNight(mine, base) ? base : null
  const now = sameNight(mine, server) ? server : null
  const items: string[] = []

  const list = (players: Game['players']) => players.map((p) => `${p.name} (${p.nickname})`).join(', ')
  if (!before && !now) {
    // A whole new game that never reached the database.
    items.push(`New game (${mine.date}) with ${list(mine.players)}`)
  } else {
    const knownIds = new Set([...(before?.players ?? []), ...(now?.players ?? [])].map((p) => p.id))
    const added = mine.players.filter((p) => !knownIds.has(p.id))
    if (added.length > 0) items.push(`New player${added.length === 1 ? '' : 's'}: ${list(added)}`)
  }

  mine.entries.forEach((entry, i) => {
    if (sameEntry(entry, before?.entries[i]) || sameEntry(entry, now?.entries[i])) return
    const old = before?.entries[i]
    const edited =
      old &&
      old.kind === entry.kind &&
      (entry.kind !== 'hand' || (old.kind === 'hand' && old.handNumber === entry.handNumber))
    items.push(`${edited ? 'Changed: ' : ''}${describeEntry(entry, mine.players)}`)
  })
  return items
}

/**
 * When the database confirms where things stand (`server`, with nothing
 * waiting to be sent from this phone), what to do with the outbox:
 * - the database has this phone's latest game: done, forget the outbox;
 * - otherwise the database refused the changes (someone else took over, or
 *   the game changed elsewhere in the meantime): list them (`lost`, or null
 *   if nothing that matters was refused) and forget the outbox.
 */
export function reconcile(
  outbox: Outbox | null,
  server: GroupState,
  myId: string | null,
): { clear: boolean; lost: LostChanges | null } {
  if (!outbox || !myId) return { clear: false, lost: null }
  if (server.game && stableStringify(server.game) === stableStringify(outbox.mine)) return { clear: true, lost: null }
  // This phone ended the game and the database has no game from that night: the end went through.
  if (outbox.ended && !sameNight(outbox.mine, server.game)) return { clear: true, lost: null }
  const items = unsavedItems(outbox.mine, outbox.base, server.game)
  const takenBy = isMe(server.scorer, myId) ? null : (server.scorer?.name ?? 'Someone else')
  return { clear: true, lost: items.length > 0 ? { takenBy, items } : null }
}
