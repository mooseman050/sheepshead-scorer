import { describe, expect, it } from 'vitest'
import {
  CODE_ALPHABET,
  formatCode,
  formatCodeInput,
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

describe('join code box formatting (SPEC 5.13)', () => {
  /** Types `code` one character at a time, like a person would. */
  const typeIn = (code: string) => [...code].reduce((box, ch) => formatCodeInput(box + ch, box), '')

  it('capitals and dashes while typing: K7QM-3XWP-9TRB', () => {
    expect(typeIn('k7qm3xwp9trb')).toBe('K7QM-3XWP-9TRB')
  })

  it('the dash shows as soon as the 4th and 8th characters are typed', () => {
    expect(typeIn('k7qm')).toBe('K7QM-')
    expect(typeIn('k7qm3xwp')).toBe('K7QM-3XWP-')
    expect(typeIn('k7q')).toBe('K7Q')
  })

  it('Backspace over a dash works (the dash isn’t put straight back)', () => {
    expect(formatCodeInput('K7QM', 'K7QM-')).toBe('K7QM')
    expect(formatCodeInput('K7Q', 'K7QM')).toBe('K7Q')
    expect(formatCodeInput('K7QM-3XW', 'K7QM-3XWP')).toBe('K7QM-3XW')
  })

  it('a pasted code without dashes (or with spaces) is tidied, and still works', () => {
    expect(formatCodeInput('k7qm3xwp9trb')).toBe('K7QM-3XWP-9TRB')
    expect(formatCodeInput('K7QM 3XWP 9TRB')).toBe('K7QM-3XWP-9TRB')
    expect(parseInvite(formatCodeInput('k7qm3xwp9trb'))).toBe('K7QM3XWP9TRB')
  })

  it('a pasted invite link is left exactly as it is', () => {
    const link = 'https://mooseman050.github.io/sheepshead-scorer/#join=K7QM3XWP9TRB'
    expect(formatCodeInput(link)).toBe(link)
    expect(formatCodeInput(`Join us! ${link}`)).toBe(`Join us! ${link}`)
  })

  it('more than 12 characters is left alone (not a code)', () => {
    expect(formatCodeInput('K7QM3XWP9TRBX')).toBe('K7QM3XWP9TRBX')
  })
})
