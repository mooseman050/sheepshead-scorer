import { describe, expect, it } from 'vitest'
import {
  CODE_ALPHABET,
  formatCode,
  inviteLink,
  isGroupId,
  joinIdFromHash,
  makeGroupId,
  parseInvite,
} from './code'

const APP = 'https://mooseman050.github.io/sheepshead-scorer/'

describe('group codes', () => {
  it('are 12 characters, with no look-alikes (0, O, 1, I, L)', () => {
    expect(CODE_ALPHABET).toHaveLength(31)
    expect(CODE_ALPHABET).not.toMatch(/[01ILO]/)
    for (let i = 0; i < 200; i++) {
      const id = makeGroupId()
      expect(id).toHaveLength(12)
      expect(isGroupId(id)).toBe(true)
    }
  })

  it('are random: 200 new codes are all different', () => {
    expect(new Set(Array.from({ length: 200 }, () => makeGroupId())).size).toBe(200)
  })

  it('skips random bytes that would make some characters more likely', () => {
    let calls = 0
    const bytes = (n: number) => new Uint8Array(n).fill(calls++ === 0 ? 255 : 0)
    expect(makeGroupId(bytes)).toBe('222222222222')
  })

  it('show in groups of 4', () => {
    expect(formatCode('K7QM3XWP9TRB')).toBe('K7QM-3XWP-9TRB')
  })
})

describe('invite links and typed codes', () => {
  it('the link puts the code after #join= on the app’s own page (works on GitHub Pages)', () => {
    expect(inviteLink('K7QM3XWP9TRB', APP)).toBe(`${APP}#join=K7QM3XWP9TRB`)
  })

  it('finds the code in a pasted link, even with other words around it', () => {
    expect(parseInvite(`${APP}#join=K7QM3XWP9TRB`)).toBe('K7QM3XWP9TRB')
    expect(parseInvite(`Join “Thursday” on Sheepshead Scorer: ${APP}#join=K7QM3XWP9TRB `)).toBe('K7QM3XWP9TRB')
  })

  it('accepts a typed code with or without dashes or spaces, in any letter case', () => {
    expect(parseInvite('K7QM-3XWP-9TRB')).toBe('K7QM3XWP9TRB')
    expect(parseInvite(' k7qm 3xwp 9trb ')).toBe('K7QM3XWP9TRB')
  })

  it('refuses anything else', () => {
    for (const text of ['', 'hello', 'K7QM-3XWP', 'K7QM-3XWP-9TRB-2', 'O7QM3XWP9TRB', `${APP}#join=abc`]) {
      expect(parseInvite(text)).toBeNull()
    }
  })

  it('reads the code from the address when the app is opened from a link', () => {
    expect(joinIdFromHash('#join=K7QM3XWP9TRB')).toBe('K7QM3XWP9TRB')
    expect(joinIdFromHash('')).toBeNull()
    expect(joinIdFromHash('#other')).toBeNull()
  })
})
