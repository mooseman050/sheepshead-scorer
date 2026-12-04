// The hand scoring screen's rules (SPEC 5.4), and SPEC 6.1 hands 1–6 entered
// tap by tap the way the screen does it.
import { describe, expect, it } from 'vitest'
import { createGame, draftNextHand, recordHand } from './game'
import {
  addOneToMultiplier,
  checkMultiplier,
  describeHand,
  previewHand,
  setBump,
  setDealer,
  setMultiplier,
  setResult,
  setRole,
  stepResult,
  togglePartner,
  togglePicker,
  toggleSitting,
} from './handDraft'
import { SAMPLE_PLAYERS } from './sampleGame'
import { currentTotals } from './totals'
import type { Game, HandEntry, PlayerId, Role } from './types'
import { checkHand } from './validation'

const ORDER = SAMPLE_PLAYERS.map((p) => p.id) // CO NA CU NI ST OS BP
const rolesInOrder = (h: HandEntry) => ORDER.map((id) => h.roles[id])
const withRole = (h: HandEntry, role: Role) => ORDER.filter((id) => h.roles[id] === role)
const newGame = () => createGame(SAMPLE_PLAYERS, '2026-12-04')

describe('defaults for a new hand', () => {
  it('hand 1: Commy deals, Commy and Big P sit, everyone else Defender, Normal, no bump, x1', () => {
    const h = draftNextHand(newGame())
    expect(h.dealerId).toBe('CO')
    expect(withRole(h, 'sitting')).toEqual(['CO', 'BP'])
    expect(withRole(h, 'defender')).toEqual(['NA', 'CU', 'NI', 'ST', 'OS'])
    expect(h).toMatchObject({ result: 'normal', bump: false, multiplier: 1 })
    expect(checkHand(h)).toEqual({ ok: false, reason: 'Pick a picker' })
  })
})

describe('P and ★ buttons', () => {
  const start = draftNextHand(newGame())

  it('tap P → Picker; tap it again → back to Defender', () => {
    const once = togglePicker(start, 'NA')
    expect(once.roles.NA).toBe('picker')
    expect(togglePicker(once, 'NA').roles.NA).toBe('defender')
  })

  it('tapping P on someone else moves the Picker to them', () => {
    const h = togglePicker(togglePicker(start, 'NA'), 'CU')
    expect(withRole(h, 'picker')).toEqual(['CU'])
    expect(h.roles.NA).toBe('defender')
  })

  it('★ works the same way for Partner', () => {
    const once = togglePartner(start, 'NI')
    expect(once.roles.NI).toBe('partner')
    expect(togglePartner(once, 'NI').roles.NI).toBe('defender')
    const moved = togglePartner(once, 'ST')
    expect(withRole(moved, 'partner')).toEqual(['ST'])
  })

  it('a Picker and a Partner can be set at the same time', () => {
    const h = togglePartner(togglePicker(start, 'NA'), 'NI')
    expect(withRole(h, 'picker')).toEqual(['NA'])
    expect(withRole(h, 'partner')).toEqual(['NI'])
  })

  it('tapping ★ on the Picker makes them Partner instead (no Picker left)', () => {
    const h = togglePartner(togglePicker(start, 'NA'), 'NA')
    expect(h.roles.NA).toBe('partner')
    expect(withRole(h, 'picker')).toEqual([])
  })

  it('doesn’t change the hand it was given', () => {
    togglePicker(start, 'NA')
    expect(start.roles.NA).toBe('defender')
  })
})

describe('press-and-hold menu', () => {
  const start = draftNextHand(newGame())

  it('Sitting and Defender can be set on anyone', () => {
    const h = setRole(setRole(start, 'NA', 'sitting'), 'BP', 'defender')
    expect(withRole(h, 'sitting')).toEqual(['CO', 'NA'])
    expect(checkHand(h)).toEqual({ ok: false, reason: 'Pick a picker' })
  })

  it('making a sitting player Picker brings them in and moves the Picker role', () => {
    const h = setRole(setRole(start, 'NA', 'picker'), 'BP', 'picker')
    expect(h.roles.BP).toBe('picker')
    expect(h.roles.NA).toBe('defender')
    expect(checkHand(h)).toEqual({ ok: false, reason: '6 players are in — mark one as sitting' })
  })

  it('Make dealer only moves the dealer marker; who sits doesn’t change', () => {
    // Commy deals hand 1 → Commy and Big P sit. Make Nicki dealer: same sitters.
    const h = setDealer(start, 'NI')
    expect(h.dealerId).toBe('NI')
    expect(rolesInOrder(h)).toEqual(rolesInOrder(start))
    expect(withRole(h, 'sitting')).toEqual(['CO', 'BP'])
  })

  it('Make dealer keeps the Picker, Partner and any manual sitting changes', () => {
    const picked = setRole(togglePartner(togglePicker(start, 'NA'), 'NI'), 'CU', 'sitting')
    const h = setDealer(picked, 'CU')
    expect(h.roles).toEqual(picked.roles)
    expect(h.dealerId).toBe('CU')
  })

  it('the next new hand still works out its dealer and sitters from the last hand’s dealer', () => {
    let g = newGame()
    // Hand 1: Commy was due to deal, but Nicki is made dealer. Sitters stay Commy and Big P.
    const h1 = togglePicker(setDealer(draftNextHand(g), 'NI'), 'NA')
    g = recordHand(g, h1)
    const h2 = draftNextHand(g)
    expect(h2.dealerId).toBe('ST') // the seat after Nicki
    expect(withRole(h2, 'sitting')).toEqual(['NI', 'ST']) // Steph deals → Nicki and Steph sit
  })
})

describe('result, bump and multiplier', () => {
  const start = draftNextHand(newGame())

  it('swiping steps between Normal, No Schneider and Trickless and stops at the ends', () => {
    expect(stepResult('normal', 1)).toBe('noSchneider')
    expect(stepResult('noSchneider', 1)).toBe('trickless')
    expect(stepResult('trickless', 1)).toBe('trickless')
    expect(stepResult('trickless', -1)).toBe('noSchneider')
    expect(stepResult('normal', -1)).toBe('normal')
  })

  it('bump checks and unchecks', () => {
    expect(setBump(start, true).bump).toBe(true)
    expect(setBump(setBump(start, true), false).bump).toBe(false)
  })

  it('each tap of the multiplier adds one; the number pad sets any value 1 or more', () => {
    expect(addOneToMultiplier(addOneToMultiplier(start)).multiplier).toBe(3)
    expect(setMultiplier(start, 12).multiplier).toBe(12)
    expect(setMultiplier(setMultiplier(start, 5), 1).multiplier).toBe(1)
  })

  it('refuses a multiplier of 0, below 0, or not a whole number', () => {
    const reason = 'The multiplier must be a whole number, x1 or more'
    for (const bad of [0, -1, 1.5, NaN]) {
      expect(checkMultiplier(bad)).toEqual({ ok: false, reason })
      expect(() => setMultiplier(start, bad)).toThrow(reason)
    }
  })
})

describe('score preview', () => {
  const start = draftNextHand(newGame())

  it('is empty until the hand can be scored', () => {
    expect(previewHand(start)).toBeNull()
    expect(previewHand(setRole(togglePicker(start, 'NA'), 'BP', 'defender'))).toBeNull()
  })

  it('shows each player’s +/− and updates with every change', () => {
    let h = togglePartner(togglePicker(start, 'NA'), 'NI')
    expect(previewHand(h)).toEqual({ CO: 0, NA: 2, CU: -1, NI: 1, ST: -1, OS: -1, BP: 0 })
    h = setBump(h, true)
    expect(previewHand(h)).toEqual({ CO: 0, NA: -4, CU: 2, NI: -2, ST: 2, OS: 2, BP: 0 })
    h = setMultiplier(setResult(h, 'noSchneider'), 2)
    expect(previewHand(h)).toEqual({ CO: 0, NA: -16, CU: 8, NI: -8, ST: 8, OS: 8, BP: 0 })
    h = togglePartner(h, 'NI') // picker alone
    expect(previewHand(h)).toEqual({ CO: 0, NA: -32, CU: 8, NI: 8, ST: 8, OS: 8, BP: 0 })
  })
})

describe('describeHand', () => {
  const start = draftNextHand(newGame())

  it('names the picker and partner, and won or bumped', () => {
    expect(describeHand(togglePartner(togglePicker(start, 'NA'), 'NI'), SAMPLE_PLAYERS)).toBe(
      'Nacho picked with Nicki · Won',
    )
    expect(describeHand(setBump(togglePicker(start, 'OS'), true), SAMPLE_PLAYERS)).toBe(
      'Other Steph picked alone · Bumped',
    )
  })
})

describe('SPEC 6.1 hands 1–6, entered the way the screen does it', () => {
  // Each step: picker, partner, result swipes, bump, multiplier taps → totals after.
  type Step = [PlayerId, PlayerId | null, number, boolean, number, number[]]
  const steps: Step[] = [
    ['NA', 'NI', 0, false, 0, [0, 2, -1, 1, -1, -1, 0]],
    ['CU', 'OS', 0, true, 0, [0, 2, -5, 3, 1, -3, 2]],
    ['CO', 'NI', 1, false, 1, [8, 2, -5, 7, -3, -7, -2]],
    ['OS', null, 0, false, 0, [7, 1, -5, 7, -4, -3, -3]],
    ['BP', null, 0, true, 2, [13, 7, 1, 7, -4, 3, -27]],
    ['NA', 'CU', 2, false, 0, [10, 13, 4, 4, -4, 3, -30]],
  ]

  it('every hand uses the default dealer and sitters and gives the right totals', () => {
    let g: Game = newGame()
    for (const [picker, partner, swipes, bump, taps, totals] of steps) {
      let h = togglePicker(draftNextHand(g), picker)
      if (partner) h = togglePartner(h, partner)
      for (let i = 0; i < swipes; i++) h = setResult(h, stepResult(h.result, 1))
      if (bump) h = setBump(h, true)
      for (let i = 0; i < taps; i++) h = addOneToMultiplier(h)
      expect(checkHand(h)).toEqual({ ok: true })
      g = recordHand(g, h)
      const now = currentTotals(g)
      expect(ORDER.map((id) => now[id])).toEqual(totals)
    }
    // Hand 7: Big P deals; Big P and OS sit.
    const next = draftNextHand(g)
    expect(next.handNumber).toBe(7)
    expect(next.dealerId).toBe('BP')
    expect(withRole(next, 'sitting')).toEqual(['OS', 'BP'])
  })
})

describe('🪑 Sitting button', () => {
  const start = draftNextHand(newGame()) // Commy and Big P sit

  it('tap 🪑 → Sitting; tap it again → back in as a Defender', () => {
    const once = toggleSitting(start, 'NA')
    expect(once.roles.NA).toBe('sitting')
    expect(toggleSitting(once, 'NA').roles.NA).toBe('defender')
    expect(toggleSitting(start, 'CO').roles.CO).toBe('defender')
  })

  it('🪑 on the Picker or Partner makes them sit (roles stay exclusive)', () => {
    const h = togglePartner(togglePicker(start, 'NA'), 'NI')
    expect(toggleSitting(h, 'NA').roles.NA).toBe('sitting')
    expect(toggleSitting(h, 'NI').roles.NI).toBe('sitting')
  })

  it('P or ★ on a sitting player puts them in the hand with that role', () => {
    expect(togglePicker(start, 'CO').roles.CO).toBe('picker')
    expect(togglePartner(start, 'BP').roles.BP).toBe('partner')
  })

  it('swapping who sits: Nacho sits, Commy comes in, and the hand can be scored', () => {
    let h = toggleSitting(toggleSitting(start, 'NA'), 'CO')
    expect(withRole(h, 'sitting')).toEqual(['NA', 'BP'])
    h = togglePicker(h, 'CO')
    expect(checkHand(h)).toEqual({ ok: true })
  })
})
