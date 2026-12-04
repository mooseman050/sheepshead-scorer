// Data shapes for a game (SPEC section 4).
// Scores are never stored: they are always calculated from `entries`.

/** A permanent ID for a player. It never changes, even if seats are reordered. */
export type PlayerId = string

export interface Player {
  id: PlayerId
  name: string
  /** 1–4 letters or numbers, shown in the score grid. */
  nickname: string
  /** false once the player has left the game (SPEC 3.10). */
  active: boolean
  /**
   * The roster profile this player is (SPEC 5.11), so stats can follow the
   * same person across games. Missing only in games from before profiles,
   * until they're converted.
   */
  profileId?: string
}

/** Each player has exactly one role in a hand. Dealer is tracked separately. */
export type Role = 'picker' | 'partner' | 'defender' | 'sitting'

/** Normal, No Schneider (NS) or Trickless (TL). */
export type HandResult = 'normal' | 'noSchneider' | 'trickless'

export interface HandEntry {
  kind: 'hand'
  handNumber: number
  dealerId: PlayerId
  /** Role for every player in the game at the time. A missing player counts as sitting. */
  roles: Record<PlayerId, Role>
  result: HandResult
  /** true = the picker team was bumped (lost). */
  bump: boolean
  /** The multiplier this hand was scored at (x1, x2, x3, ...). */
  multiplier: number
  /** How many times "Nobody picked" happened before this hand was played. */
  passes: number
}

export interface PaymentEntry {
  kind: 'payment'
  fromId: PlayerId
  toId: PlayerId
  /** Amount in cents, so money math has no rounding errors. $2.00 = 200. */
  amountCents: number
  /**
   * Only for a payment recorded on a past game (a late payment, SPEC 5.7):
   * the day it was recorded, e.g. "2026-12-06". Missing for payments made
   * during the game.
   */
  paidOn?: string
}

/** A marker for a player leaving or rejoining. It never changes anyone's score. */
export interface PlayerStatusEntry {
  kind: 'leave' | 'rejoin'
  playerId: PlayerId
}

export type Entry = HandEntry | PaymentEntry | PlayerStatusEntry

export interface Game {
  /** ISO date, e.g. "2026-12-03". */
  date: string
  /** Players in seat order: seat 1 first. */
  players: Player[]
  entries: Entry[]
  /**
   * How much the scorekeeper raised the current hand's multiplier above its
   * starting multiplier (each tap = one "nobody picked" re-deal). Reset to 0
   * when a hand is scored. Can be negative if the multiplier was typed lower.
   */
  currentPasses: number
  /** Scheduled doublers still to come (SPEC 3.7). */
  doublersLeft: number
  /**
   * Who deals the next hand, when the scorekeeper picked someone other than the
   * usual next dealer from the score view (SPEC 5.3). Missing = the usual
   * rotation. Cleared when a hand is scored: that hand records its dealer, and
   * the rotation continues from there.
   */
  nextDealerId?: PlayerId
  /**
   * True if the game was started on a phone with no connection (SPEC 5.7).
   * Shown as "Started offline" in Past Games.
   */
  startedOffline?: boolean
}

/** The answer from a check: either fine, or a plain-English reason why not. */
export type Check = { ok: true } | { ok: false; reason: string }
