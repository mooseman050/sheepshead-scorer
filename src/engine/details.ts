// Plain-English details of a recorded entry: for a hand's read-only details
// (view-only phones, SPEC 5.14) and for changes that couldn't be saved.
import { RESULT_LABELS, partnerOf, pickerOf } from './handDraft'
import { scoreHand } from './scoring'
import { CENTS_PER_POINT, formatMoney } from './totals'
import type { Entry, HandEntry, Player, PlayerId } from './types'

const nameOf = (players: Player[], id: PlayerId | undefined) => players.find((p) => p.id === id)?.name ?? '?'

export interface HandDetails {
  /** "Hand 9" */
  title: string
  /** "Dealer: Nicki", "Picker: Nacho", … one fact per line. */
  lines: string[]
  /** Each player in the hand (not sitting) with their points for this hand, in seat order. */
  changes: { player: Player; change: number }[]
}

/** Everything about one scored hand. `players` = the game's players (for names and seat order). */
export function handDetails(hand: HandEntry, players: Player[]): HandDetails {
  const partner = partnerOf(hand)
  const sitting = players.filter((p) => p.id in hand.roles && hand.roles[p.id] === 'sitting').map((p) => p.name)
  const changes = scoreHand(hand)
  const lines = [
    `Dealer: ${nameOf(players, hand.dealerId)}`,
    `Picker: ${nameOf(players, pickerOf(hand))}`,
    `Partner: ${partner ? nameOf(players, partner) : 'none (picked alone)'}`,
    `Result: ${hand.bump ? 'Bumped' : 'Won'}, ${RESULT_LABELS[hand.result]}`,
    `Multiplier: x${hand.multiplier}`,
  ]
  if (sitting.length > 0) lines.push(`Sitting: ${sitting.join(', ')}`)
  return {
    title: `Hand ${hand.handNumber}`,
    lines,
    changes: players
      .filter((p) => p.id in hand.roles && hand.roles[p.id] !== 'sitting')
      .map((p) => ({ player: p, change: changes[p.id] ?? 0 })),
  }
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

/**
 * One entry on one line, with enough detail to enter it again, e.g.
 * "Hand 9: Nacho picked with Curran · Won, No Schneider · x2 · Dealer: Nicki · Nacho +8, Curran +4, …"
 * "Payment: Big P paid Commy $2.00", "Steph left".
 */
export function describeEntry(entry: Entry, players: Player[]): string {
  if (entry.kind === 'payment') {
    const amount = formatMoney(entry.amountCents / CENTS_PER_POINT)
    return `Payment: ${nameOf(players, entry.fromId)} paid ${nameOf(players, entry.toId)} ${amount}`
  }
  if (entry.kind !== 'hand') return `${nameOf(players, entry.playerId)} ${entry.kind === 'leave' ? 'left' : 'rejoined'}`
  const partner = partnerOf(entry)
  const who = `${nameOf(players, pickerOf(entry))} picked ${partner ? `with ${nameOf(players, partner)}` : 'alone'}`
  const d = handDetails(entry, players)
  const points = d.changes.map((c) => `${c.player.name} ${signed(c.change)}`).join(', ')
  return `Hand ${entry.handNumber}: ${who} · ${entry.bump ? 'Bumped' : 'Won'}, ${RESULT_LABELS[entry.result]} · x${entry.multiplier} · Dealer: ${nameOf(players, entry.dealerId)} · ${points}`
}
