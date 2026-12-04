// The score view grid (SPEC 5.3) and the helpers for editing a past hand.
// Screens only draw what these functions return; no math happens in the screens.
import { entryCode } from './game'
import { shortDate } from './settling'
import { currentHandNumber } from './seating'
import { scoreHand } from './scoring'
import { CENTS_PER_POINT, entryChanges, formatMoney, runningTotals } from './totals'
import type { Entry, Game, HandEntry, Player, PlayerId, PlayerStatusEntry } from './types'

/**
 * A cell's colour: `up` = gained points (green), `down` = lost points (red),
 * `out` = sitting out or had left the game (gray), `even` = played, no change.
 */
export type CellTone = 'up' | 'down' | 'out' | 'even'

export interface GridCell {
  /** Running total after this row. */
  total: number
  /** Points gained or lost on this row. */
  change: number
  tone: CellTone
  dealer: boolean
  picker: boolean
  partner: boolean
}

export interface GridRow {
  /** Position of this row's entry in `game.entries` (used to open it for editing). */
  index: number
  /** `leave` / `rejoin` rows are slim notes ("Steph left") with no scores. */
  kind: 'hand' | 'payment' | 'leave' | 'rejoin'
  /** The hand number, or null for a payment. */
  handNumber: number | null
  /** The code column, e.g. "x2 B NS", or "$" for a payment. */
  code: string
  /**
   * For payments: who paid whom and how much, e.g. "BP → CO $2.00".
   * For leave/rejoin rows: "Steph left" or "Steph rejoined".
   */
  note: string | null
  /** Every player's cell. Empty for leave/rejoin rows, which show only the note. */
  cells: Record<PlayerId, GridCell>
}

/**
 * Who was still in the game (not left) at each entry, worked out from the
 * leave/rejoin markers. Index i = just after entry i.
 */
export function activeByEntry(game: Game): Record<PlayerId, boolean>[] {
  const now: Record<PlayerId, boolean> = {}
  for (const p of game.players) now[p.id] = p.active
  const result: Record<PlayerId, boolean>[] = new Array(game.entries.length)
  // Walk backwards from today, undoing each leave/rejoin as we pass it.
  for (let i = game.entries.length - 1; i >= 0; i--) {
    result[i] = { ...now }
    const e = game.entries[i]
    if (e.kind === 'leave') now[e.playerId] = true
    if (e.kind === 'rejoin') now[e.playerId] = false
  }
  return result
}

/**
 * "BP → CO $2.00" (nicknames, and the amount in dollars). A payment recorded
 * on a past game also says when: "BP → CO $2.00 · paid Dec 6" (SPEC 5.7).
 */
export function paymentNote(entry: Extract<Entry, { kind: 'payment' }>, players: Player[]): string {
  const nick = (id: PlayerId) => players.find((p) => p.id === id)?.nickname ?? '?'
  const note = `${nick(entry.fromId)} → ${nick(entry.toId)} ${formatMoney(entry.amountCents / CENTS_PER_POINT)}`
  return entry.paidOn ? `${note} · paid ${shortDate(entry.paidOn)}` : note
}

/** "Steph left" / "Steph rejoined" for a leave/rejoin row. */
export function statusNote(entry: PlayerStatusEntry, players: Player[]): string {
  const name = players.find((p) => p.id === entry.playerId)?.name ?? '?'
  return `${name} ${entry.kind === 'leave' ? 'left' : 'rejoined'}`
}

/**
 * One row per hand or payment, oldest first (SPEC 5.3), plus a slim note row
 * where someone left or rejoined.
 */
export function scoreGrid(game: Game): GridRow[] {
  const active = activeByEntry(game)
  const rows: GridRow[] = []
  for (const row of runningTotals(game)) {
    const { entry, index } = row
    if (entry.kind === 'leave' || entry.kind === 'rejoin') {
      rows.push({
        index,
        kind: entry.kind,
        handNumber: null,
        code: '',
        note: statusNote(entry, game.players),
        cells: {},
      })
      continue
    }
    const cells: Record<PlayerId, GridCell> = {}
    for (const p of game.players) {
      const change = row.changes[p.id]
      const role = entry.kind === 'hand' ? (entry.roles[p.id] ?? 'sitting') : null
      const out = role === 'sitting' || !active[index][p.id]
      cells[p.id] = {
        total: row.totals[p.id],
        change,
        tone: change > 0 ? 'up' : change < 0 ? 'down' : out ? 'out' : 'even',
        dealer: entry.kind === 'hand' && entry.dealerId === p.id,
        picker: role === 'picker',
        partner: role === 'partner',
      }
    }
    rows.push({
      index,
      kind: entry.kind,
      handNumber: entry.kind === 'hand' ? entry.handNumber : null,
      code: entryCode(entry),
      note: entry.kind === 'payment' ? paymentNote(entry, game.players) : null,
      cells,
    })
  }
  return rows
}

// ---- Editing a past hand (SPEC 5.3 "Editing") --------------------------------

/** Each player's total just before entry `index` (0 for everyone before the first). */
export function totalsBefore(game: Game, index: number): Record<PlayerId, number> {
  const totals: Record<PlayerId, number> = {}
  for (const p of game.players) totals[p.id] = 0
  game.entries.slice(0, index).forEach((entry) => {
    const changes = entryChanges(entry)
    for (const p of game.players) totals[p.id] += changes[p.id] ?? 0
  })
  return totals
}

/**
 * The players at the table for the hand at `index`, in today's seat order:
 * someone who left later is included (as they were then), someone added later
 * is not. `active` is set to whether they were still in the game then.
 */
export function playersAtHand(game: Game, index: number): Player[] {
  const entry = game.entries[index]
  if (!entry || entry.kind !== 'hand') throw new Error('That row is not a hand')
  const active = activeByEntry(game)[index]
  return game.players
    .filter((p) => p.id in entry.roles)
    .map((p) => ({ ...p, active: active[p.id] }))
}

/** Everything the hand scoring screen needs to edit the hand at `index`. */
export function handForEdit(
  game: Game,
  index: number,
): { hand: HandEntry; players: Player[]; scoresBefore: Record<PlayerId, number> } {
  const players = playersAtHand(game, index)
  return {
    hand: game.entries[index] as HandEntry,
    players,
    scoresBefore: totalsBefore(game, index),
  }
}

/** Would saving `edited` in place of `original` change anyone's points? */
export function editChangesPoints(original: HandEntry, edited: HandEntry): boolean {
  const before = scoreHand(original)
  const after = scoreHand(edited)
  const ids = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...ids].some((id) => (before[id] ?? 0) !== (after[id] ?? 0))
}

// ---- Upcoming doublers (SPEC 3.7) ------------------------------------------

/** A blank row for a scheduled doubler hand that hasn't been played yet. */
export interface UpcomingRow {
  handNumber: number
  /** Always "x2": each scheduled doubler hand starts at x2. */
  code: string
}

/**
 * One blank row per doubler left, after the last scored hand, numbered with the
 * hands still to come. Each scored hand fills the next one (the count goes down).
 */
export function upcomingDoublerRows(game: Game): UpcomingRow[] {
  const next = currentHandNumber(game)
  return Array.from({ length: game.doublersLeft }, (_, i) => ({ handNumber: next + i, code: 'x2' }))
}
