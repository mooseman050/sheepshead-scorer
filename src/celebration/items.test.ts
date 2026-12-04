// The bump celebration list (SPEC 5.8): names, random pick, the 5-second rule, limits.
import { describe, expect, it } from 'vitest'
import {
  canCelebrate,
  checkItem,
  fillPhrase,
  isCelebrationItem,
  MAX_AUDIO_CHARS,
  needsPartner,
  newItemId,
  pickCelebration,
  sortItems,
  STARTER_PHRASES,
  type CelebrationItem,
} from './items'

const phrase = (id: string, text: string, createdAt = 1): CelebrationItem => ({ id, kind: 'phrase', text, createdAt })
const clip = (id: string, audio = 'UklGRg=='): CelebrationItem => ({ id, kind: 'clip', name: 'Boo', audio, durationMs: 2000, createdAt: 5 })

describe('filling in names', () => {
  it('replaces {picker} and {partner}', () => {
    expect(fillPhrase('Damn {picker}! You suck at this game!', { picker: 'Nacho', partner: 'Curran' })).toBe(
      'Damn Nacho! You suck at this game!',
    )
    expect(fillPhrase('{picker} and {partner}, ouch', { picker: 'Nacho', partner: 'Curran' })).toBe('Nacho and Curran, ouch')
  })

  it('ignores capitals and spaces inside the braces, and fills every one', () => {
    expect(fillPhrase('{Picker}! { PICKER }!', { picker: 'Big P', partner: null })).toBe('Big P! Big P!')
  })

  it('no partner (picker alone) → "nobody"', () => {
    expect(fillPhrase('{partner} helped', { picker: 'OS', partner: null })).toBe('nobody helped')
  })

  it('knows which phrases name the partner', () => {
    expect(needsPartner('Ha {partner}')).toBe(true)
    expect(needsPartner('Ha {picker}')).toBe(false)
  })
})

describe('starting list', () => {
  it('includes the classic and is valid', () => {
    expect(STARTER_PHRASES.map((p) => p.text)).toContain('Damn {picker}! You suck at this game!')
    expect(STARTER_PHRASES.every((p) => checkItem(p) === null)).toBe(true)
  })
})

describe('picking one at random', () => {
  const items = [phrase('a', 'Damn {picker}'), phrase('b', '{picker} and {partner}'), clip('c')]

  it('uses the random number to choose', () => {
    expect(pickCelebration(items, { hasPartner: true, random: 0 })?.id).toBe('a')
    expect(pickCelebration(items, { hasPartner: true, random: 0.5 })?.id).toBe('b')
    expect(pickCelebration(items, { hasPartner: true, random: 0.99 })?.id).toBe('c')
  })

  it('skips partner phrases when the picker went alone', () => {
    const picks = [0, 0.4, 0.6, 0.99].map((random) => pickCelebration(items, { hasPartner: false, random })?.id)
    expect(picks).not.toContain('b')
  })

  it('uses a partner phrase anyway if nothing else is left', () => {
    expect(pickCelebration([phrase('b', 'Ha {partner}')], { hasPartner: false, random: 0 })?.id).toBe('b')
  })

  it('doesn’t repeat the last one when there is a choice', () => {
    for (const random of [0, 0.5, 0.99]) {
      expect(pickCelebration(items, { hasPartner: true, lastId: 'a', random })?.id).not.toBe('a')
    }
    expect(pickCelebration([phrase('a', 'x')], { hasPartner: true, lastId: 'a', random: 0 })?.id).toBe('a')
  })

  it('an empty list gives nothing', () => {
    expect(pickCelebration([], { hasPartner: true })).toBeNull()
  })
})

describe('not again within a few seconds', () => {
  it('first time always', () => expect(canCelebrate(null, 1000)).toBe(true))
  it('unchecked and checked again 2 seconds later: no', () => expect(canCelebrate(1000, 3000)).toBe(false))
  it('5 seconds later: yes', () => expect(canCelebrate(1000, 6000)).toBe(true))
})

describe('checking items (same limits as the security rules)', () => {
  it('phrases need text, up to 200 characters', () => {
    expect(checkItem(phrase('a', '  '))).toBe('Type a phrase.')
    expect(checkItem(phrase('a', 'x'.repeat(201)))).toMatch(/200/)
    expect(checkItem(phrase('a', 'x'.repeat(200)))).toBeNull()
  })

  it('clips need a name, a sound, at most 10 seconds and a size limit', () => {
    expect(checkItem(clip('c'))).toBeNull()
    expect(checkItem({ ...clip('c'), name: '' } as CelebrationItem)).toMatch(/name/)
    expect(checkItem(clip('c', 'A'.repeat(MAX_AUDIO_CHARS + 1)))).toMatch(/too big/)
    expect(checkItem({ ...clip('c'), durationMs: 12_000 } as CelebrationItem)).toMatch(/10 seconds/)
  })

  it('recognises valid items from the database', () => {
    expect(isCelebrationItem(phrase('a', 'hi'))).toBe(true)
    expect(isCelebrationItem({ id: 'a', kind: 'song', createdAt: 1 })).toBe(false)
    expect(isCelebrationItem({ id: 'a', kind: 'clip', name: 'x', createdAt: 1 })).toBe(false)
  })
})

describe('order and IDs', () => {
  it('oldest first', () => {
    expect(sortItems([phrase('b', 'x', 9), phrase('a', 'y', 2)]).map((i) => i.id)).toEqual(['a', 'b'])
  })

  it('new IDs look like c-xxxxxxxxxxxx and differ', () => {
    expect(newItemId()).toMatch(/^c-[0-9a-z]{12}$/)
    expect(newItemId()).not.toBe(newItemId())
  })
})
