// One scorer at a time (SPEC 5.14): who is scoring the game in progress, and
// who may change what. Plain functions, no database, so they're easy to test.
//
// `stateWriteAllowed` says the same thing as the security rules in
// firestore.rules. The pretend database used in tests (memoryBackend.ts)
// follows it, so the tests check the rules' logic too.
import type { Game, Player } from '../engine'

/** Who is scoring the game in progress. Kept next to the game (not inside it). */
export interface Scorer {
  /** The scoring phone's ID: its anonymous sign-in ID. */
  uid: string
  /** The name typed on that phone, e.g. "Mike". */
  name: string
  /** When this phone became the scorer (milliseconds since 1970). */
  since: number
  /** When the scorer last changed the game, or took over (milliseconds since 1970). */
  lastActive: number
}

/** The longest scorer name. */
export const SCORER_NAME_MAX = 24

export function cleanScorerName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, SCORER_NAME_MAX)
}

export function isScorerRecord(v: unknown): v is Scorer {
  const s = v as Scorer
  return (
    !!s &&
    typeof s.uid === 'string' &&
    typeof s.name === 'string' &&
    s.name.length > 0 &&
    s.name.length <= SCORER_NAME_MAX &&
    typeof s.since === 'number' &&
    typeof s.lastActive === 'number'
  )
}

/** A phone becomes the scorer. */
export function newScorer(uid: string, name: string, now: number): Scorer {
  return { uid, name: cleanScorerName(name), since: now, lastActive: now }
}

/** The scorer after changing the game: same phone, latest name, active now. */
export function activeScorer(scorer: Scorer, name: string, now: number): Scorer {
  return { ...scorer, name: cleanScorerName(name) || scorer.name, lastActive: now }
}

/** True if this phone is the one scoring. */
export function isMe(scorer: Scorer | null | undefined, myId: string | null): boolean {
  return !!scorer && !!myId && scorer.uid === myId
}

/** The group's "current" record in the database, as the rules see it. */
export interface StateDoc {
  game: Game | null
  lastPlayers: Player[] | null
  scorer: Scorer | null
  /** The record's version number (see GroupState.rev). */
  rev: number
  /** The database's clock when the record last changed (milliseconds), or null if unknown. */
  updatedAt?: number | null
}

/** A game with no activity for this long ends automatically (SPEC 5.1). */
export const AUTO_END_AFTER_MS = 24 * 60 * 60 * 1000

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * May the phone `uid` change the group's state from `before` (what the
 * database has now; null = nothing saved yet) to `after`? The same rules as
 * firestore.rules. Every change must be exactly one version newer than what
 * the database has, so nothing made on an out-of-date copy can overwrite. Then:
 * 1. Take over scoring: anyone may change only the scorer, to themselves.
 * 2. The scorer the database has now may change anything, staying the scorer.
 * 3. With no game in progress, anyone may start one (and becomes its scorer).
 * 4. A stale game (nothing changed for 24 hours by the database's clock `now`)
 *    may be ended by anyone: only the game is cleared (SPEC 5.1, auto-end).
 */
export function stateWriteAllowed(before: StateDoc | null, after: StateDoc, uid: string, now = 0): boolean {
  const meAfter = isScorerRecord(after.scorer) && after.scorer.uid === uid
  if (after.rev !== (before?.rev ?? 0) + 1) return false
  if (!before) return after.game === null || meAfter
  const onlyScorerChanged = same(before.game, after.game) && same(before.lastPlayers, after.lastPlayers)
  if (onlyScorerChanged && meAfter) return true
  if (isScorerRecord(before.scorer) && before.scorer.uid === uid && meAfter) return true
  if (before.game === null) return after.game === null || meAfter
  const stale = typeof before.updatedAt === 'number' && now - before.updatedAt >= AUTO_END_AFTER_MS
  if (stale && after.game === null && same(before.lastPlayers, after.lastPlayers) && same(before.scorer, after.scorer)) {
    return true
  }
  return false
}

/** The error a refused change gives (the same code Firestore uses). */
export function refused(): Error & { code: string } {
  return Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })
}

/** The error when the database can't be reached (the same code Firestore uses). */
export function unavailable(): Error & { code: string } {
  return Object.assign(new Error('offline'), { code: 'unavailable' })
}

/** The error when someone else took over between showing the question and the take-over. */
export function scorerChanged(): Error & { code: string } {
  return Object.assign(new Error('Someone else took over scoring.'), { code: 'scorer-changed' })
}

// ---- Presence: is the scorer's phone online? (SPEC 5.14) ----

/** How often the scorer's phone checks in while online. */
export const PRESENCE_EVERY_MS = 30_000
/** Not seen for longer than this = the scorer's phone looks offline. */
export const OFFLINE_AFTER_MS = 60_000

/**
 * When the scorer's phone was last seen: its last check-in, if it's from
 * that phone, or else when it became the scorer or last changed the game.
 */
export function scorerLastSeen(scorer: Scorer, presence: { uid: string; lastSeen: number } | null): number {
  const own = presence && presence.uid === scorer.uid ? presence.lastSeen : 0
  return Math.max(own, scorer.since, scorer.lastActive)
}

/** True if the scorer's phone hasn't been seen for over a minute. */
export function scorerLooksOffline(
  scorer: Scorer,
  presence: { uid: string; lastSeen: number } | null,
  now: number,
): boolean {
  return now - scorerLastSeen(scorer, presence) > OFFLINE_AFTER_MS
}

/** Shown instead of taking over when this phone is offline. */
export const NEED_CONNECTION = 'You need a connection to take over scoring.'

/** The warning before taking over from a scorer whose phone looks offline (SPEC 5.14). */
export function offlineWarning(scorer: Scorer, lastSeen: number, now: number): string {
  return `${scorer.name}’s phone is offline (last seen ${formatAgo(lastSeen, now)}). If you take over, any hands ${scorer.name} enters while offline won’t be saved.`
}

/** The second question after the offline warning. */
export function offlineConfirmMessage(scorer: Scorer): string {
  return `Take over scoring from ${scorer.name}? ${scorer.name}’s phone will switch to view-only when it’s back online, and show what didn’t save.`
}

/** "just now", "2 min ago", "1 hr ago", "3 days ago". */
export function formatAgo(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

/** The take-over question (SPEC 5.14). */
export function takeOverMessage(scorer: Scorer | null, now: number): string {
  if (!scorer) return 'Nobody is scoring this game right now. Score it on this phone?'
  return `${scorer.name} is scoring (last active ${formatAgo(scorer.lastActive, now)}). Take over? ${scorer.name}’s phone will switch to view-only.`
}

/** What the scorer was in the middle of when someone took over, if anything. */
export type Interrupted = 'hand' | 'edit' | 'payment' | 'players' | null

const INTERRUPTED: Record<Exclude<Interrupted, null>, string> = {
  hand: 'The hand you were entering wasn’t saved.',
  edit: 'The change you were making to that hand wasn’t saved.',
  payment: 'The payment you were entering wasn’t saved.',
  players: 'Anything you hadn’t finished on the Players screen wasn’t saved.',
}

/** What the old scorer's phone says when someone takes over (SPEC 5.14). */
export function takenOverMessage(newScorer: Scorer, interrupted: Interrupted): string {
  const lost = interrupted ? ` ${INTERRUPTED[interrupted]}` : ''
  return `${newScorer.name} took over scoring.${lost}`
}
