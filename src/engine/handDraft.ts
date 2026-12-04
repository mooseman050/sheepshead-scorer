// Changing a hand on the hand scoring screen before it is saved (SPEC 5.4).
// Every function returns a NEW hand and leaves the old one unchanged.
import { scoreHand } from './scoring'
import type { Check, HandEntry, HandResult, Player, PlayerId, Role } from './types'
import { checkHand } from './validation'

/** The results in the order the selector shows them, left to right. */
export const RESULTS: HandResult[] = ['normal', 'noSchneider', 'trickless']

/** Full names for the result selector. */
export const RESULT_LABELS: Record<HandResult, string> = {
  normal: 'Normal',
  noSchneider: 'No Schneider',
  trickless: 'Trickless',
}

/**
 * Gives `playerId` a role. Only one Picker and one Partner at a time, so giving
 * someone Picker (or Partner) turns whoever had it before into a Defender.
 */
export function setRole(hand: HandEntry, playerId: PlayerId, role: Role): HandEntry {
  const roles = { ...hand.roles }
  if (role === 'picker' || role === 'partner') {
    for (const id of Object.keys(roles)) {
      if (id !== playerId && roles[id] === role) roles[id] = 'defender'
    }
  }
  roles[playerId] = role
  return { ...hand, roles }
}

/** The P button: makes the player Picker, or back to Defender if they already are. */
export function togglePicker(hand: HandEntry, playerId: PlayerId): HandEntry {
  return setRole(hand, playerId, hand.roles[playerId] === 'picker' ? 'defender' : 'picker')
}

/** The ★ button: makes the player Partner, or back to Defender if they already are. */
export function togglePartner(hand: HandEntry, playerId: PlayerId): HandEntry {
  return setRole(hand, playerId, hand.roles[playerId] === 'partner' ? 'defender' : 'partner')
}

/**
 * The 🪑 button: marks the player as Sitting, or back in as a Defender if they
 * were sitting. (Tapping P or ★ on a sitting player puts them in with that role.)
 */
export function toggleSitting(hand: HandEntry, playerId: PlayerId): HandEntry {
  return setRole(hand, playerId, hand.roles[playerId] === 'sitting' ? 'defender' : 'sitting')
}

/**
 * "Make dealer": moves the dealer marker only. Who sits is NOT worked out
 * again; the scorekeeper changes sitters by hand (press and hold → Sitting).
 * The next new hand still works out its dealer and sitters from this hand's dealer.
 */
export function setDealer(hand: HandEntry, dealerId: PlayerId): HandEntry {
  return { ...hand, dealerId }
}

export function setResult(hand: HandEntry, result: HandResult): HandEntry {
  return { ...hand, result }
}

/**
 * The result one step left (-1) or right (+1) of `result`, for swiping.
 * Stops at the ends: Normal and Trickless.
 */
export function stepResult(result: HandResult, step: -1 | 1): HandResult {
  const i = RESULTS.indexOf(result) + step
  return RESULTS[Math.min(RESULTS.length - 1, Math.max(0, i))]
}

export function setBump(hand: HandEntry, bump: boolean): HandEntry {
  return { ...hand, bump }
}

/** A multiplier must be a whole number, 1 or more. */
export function checkMultiplier(multiplier: number): Check {
  if (!Number.isInteger(multiplier) || multiplier < 1) {
    return { ok: false, reason: 'The multiplier must be a whole number, x1 or more' }
  }
  return { ok: true }
}

/** Sets the multiplier to any whole number 1 or more. */
export function setMultiplier(hand: HandEntry, multiplier: number): HandEntry {
  const check = checkMultiplier(multiplier)
  if (!check.ok) throw new Error(check.reason)
  return { ...hand, multiplier }
}

/** The multiplier button: each tap adds one. */
export function addOneToMultiplier(hand: HandEntry): HandEntry {
  return setMultiplier(hand, hand.multiplier + 1)
}

/**
 * The score preview: each player's +/− for this hand. `null` while the hand
 * can't be scored yet (no picker, or not exactly 5 players in), because the
 * numbers wouldn't mean anything.
 */
export function previewHand(hand: HandEntry): Record<PlayerId, number> | null {
  return checkHand(hand).ok ? scoreHand(hand) : null
}

/** The person who picked, if one is chosen. */
export function pickerOf(hand: HandEntry): PlayerId | undefined {
  return Object.keys(hand.roles).find((id) => hand.roles[id] === 'picker')
}

/** The partner, if there is one. */
export function partnerOf(hand: HandEntry): PlayerId | undefined {
  return Object.keys(hand.roles).find((id) => hand.roles[id] === 'partner')
}

/**
 * A one-line summary of a scored hand for the game screen, e.g.
 * "Nacho picked with Nicki · Won" or "Big P picked alone · Bumped".
 */
export function describeHand(hand: HandEntry, players: Player[]): string {
  const name = (id: PlayerId | undefined) => players.find((p) => p.id === id)?.name ?? '?'
  const partner = partnerOf(hand)
  const who = `${name(pickerOf(hand))} picked ${partner ? `with ${name(partner)}` : 'alone'}`
  return `${who} · ${hand.bump ? 'Bumped' : 'Won'}`
}
