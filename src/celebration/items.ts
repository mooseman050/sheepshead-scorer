// The bump celebration's list (SPEC 5.8): spoken phrases and recorded clips,
// shared by the whole group. Plain functions with no screens and no database,
// so they're easy to test: filling in names, picking one at random, the
// "not again within a few seconds" rule, and what a valid item looks like
// (the same limits as the security rules in firestore.rules).

/** A phrase the phone's built-in voice says. `{picker}` and `{partner}` become that hand's names. */
export interface PhraseItem {
  id: string
  kind: 'phrase'
  text: string
  /** When it was added (this phone's clock, milliseconds), for keeping the list in order. */
  createdAt: number
}

/** A clip recorded in the app: a small sound file stored as text (base64) right in the database. */
export interface ClipItem {
  id: string
  kind: 'clip'
  name: string
  /** The sound: a WAV file (8-bit µ-law, mono), as base64 text. See wav.ts. */
  audio: string
  durationMs: number
  createdAt: number
}

export type CelebrationItem = PhraseItem | ClipItem

/** Longest phrase, in characters. */
export const MAX_PHRASE = 200
/** Longest clip name, in characters. */
export const MAX_CLIP_NAME = 40
/** Longest recording. */
export const MAX_CLIP_MS = 10_000
/**
 * Largest clip, as base64 text. 10 seconds is about 147,000 characters, so
 * this leaves a little room. The database allows about a million per record.
 */
export const MAX_AUDIO_CHARS = 160_000
/** Checking Bump again within this time doesn't celebrate again (SPEC 5.8). */
export const COOLDOWN_MS = 5_000

/** The list a group starts with (fixed IDs, so two phones starting it at once make the same items). */
export const STARTER_PHRASES: PhraseItem[] = [
  'Damn {picker}! You suck at this game!',
  'Bumped! {picker}, hand over the money.',
  '{picker} and {partner}. That was embarrassing.',
  'Somebody call a doctor. {picker} just got bumped.',
].map((text, i) => ({ id: `starter-${i + 1}`, kind: 'phrase', text, createdAt: i + 1 }))

const PICKER = /\{\s*picker\s*\}/gi
const PARTNER = /\{\s*partner\s*\}/gi

/** True if the phrase names the partner. */
export function needsPartner(text: string): boolean {
  return new RegExp(PARTNER.source, 'i').test(text)
}

/**
 * Fills in the names: "Damn {picker}!" → "Damn Nacho!". With no partner (the
 * picker went alone), `{partner}` becomes "nobody".
 */
export function fillPhrase(text: string, names: { picker: string; partner: string | null }): string {
  return text.replace(PICKER, names.picker).replace(PARTNER, names.partner ?? 'nobody')
}

/**
 * Picks one item at random. Phrases that name the partner are skipped when
 * the picker went alone (unless nothing else is left), and the item played
 * last time is skipped when there's another choice.
 * `random` is a number from 0 up to (not including) 1, like Math.random().
 */
export function pickCelebration(
  items: CelebrationItem[],
  options: { hasPartner: boolean; lastId?: string | null; random?: number },
): CelebrationItem | null {
  if (items.length === 0) return null
  let choices = options.hasPartner ? items : items.filter((i) => i.kind !== 'phrase' || !needsPartner(i.text))
  if (choices.length === 0) choices = items
  if (choices.length > 1 && options.lastId) {
    const others = choices.filter((i) => i.id !== options.lastId)
    if (others.length > 0) choices = others
  }
  const r = options.random ?? Math.random()
  return choices[Math.min(choices.length - 1, Math.floor(r * choices.length))]
}

/** Checking Bump celebrates unless it already did within the last few seconds. */
export function canCelebrate(lastAt: number | null, now: number): boolean {
  return lastAt === null || now - lastAt >= COOLDOWN_MS || now < lastAt
}

/** The list in the order it's shown: oldest first. */
export function sortItems(items: CelebrationItem[]): CelebrationItem[] {
  return [...items].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
}

/** A new item's ID: random, so phones never clash. */
export function newItemId(random: () => number = Math.random): string {
  let id = 'c-'
  for (let i = 0; i < 12; i++) id += Math.floor(random() * 36).toString(36)
  return id
}

/** What's wrong with an item, in plain English, or null if it's fine. Same limits as firestore.rules. */
export function checkItem(item: CelebrationItem): string | null {
  if (!item.id || item.id.length > 64) return 'Something went wrong with this item’s ID.'
  if (item.kind === 'phrase') {
    const text = item.text.trim()
    if (!text) return 'Type a phrase.'
    if (item.text.length > MAX_PHRASE) return `Phrases can be up to ${MAX_PHRASE} characters.`
    return null
  }
  if (!item.name.trim()) return 'Give the clip a name.'
  if (item.name.length > MAX_CLIP_NAME) return `Clip names can be up to ${MAX_CLIP_NAME} characters.`
  if (!item.audio) return 'Record something first.'
  if (item.audio.length > MAX_AUDIO_CHARS) return 'This clip is too big to save. Record a shorter one.'
  if (!(item.durationMs > 0) || item.durationMs > MAX_CLIP_MS + 500) return 'Clips can be up to 10 seconds.'
  return null
}

/** True if a value read from the database (or a backup) is a valid item. */
export function isCelebrationItem(v: unknown): v is CelebrationItem {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  if (typeof o.id !== 'string' || typeof o.createdAt !== 'number') return false
  if (o.kind === 'phrase') return typeof o.text === 'string' && checkItem(o as unknown as PhraseItem) === null
  if (o.kind === 'clip') {
    return (
      typeof o.name === 'string' &&
      typeof o.audio === 'string' &&
      typeof o.durationMs === 'number' &&
      checkItem(o as unknown as ClipItem) === null
    )
  }
  return false
}

export function isCelebrationList(v: unknown): v is CelebrationItem[] {
  return Array.isArray(v) && v.every(isCelebrationItem)
}

/** Only the fields that belong to the item (drops anything extra, e.g. from the database). */
export function cleanItem(item: CelebrationItem): CelebrationItem {
  return item.kind === 'phrase'
    ? { id: item.id, kind: 'phrase', text: item.text, createdAt: item.createdAt }
    : { id: item.id, kind: 'clip', name: item.name, audio: item.audio, durationMs: item.durationMs, createdAt: item.createdAt }
}
