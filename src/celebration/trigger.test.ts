// When the bump celebration plays (SPEC 5.8): only for a newly scored bumped
// hand arriving live, on every phone, never for edits or when a game is opened.
import { describe, expect, it } from 'vitest'
import { createGame, editHand, recordHand, recordPayment, startNewGame, type Game } from '../engine'
import { buildSampleGame, nextHand, SAMPLE_PLAYERS } from '../engine/sampleGame'
import { bumpToCelebrate, handNames, newlyScoredHands, SETTLE_MS } from './trigger'

const LIVE = { enabled: true, hidden: false, msSinceVisible: Infinity }
const start = (): Game => createGame(SAMPLE_PLAYERS, '2026-12-04')
const won = (g: Game) => recordHand(g, nextHand(g, 'NI', 'ST', 'normal', false))
const bumped = (g: Game) => recordHand(g, nextHand(g, 'CU', 'OS', 'normal', true))
const bumpedAlone = (g: Game) => recordHand(g, nextHand(g, 'OS', null, 'normal', true))

describe('bumpToCelebrate', () => {
  it('a bumped hand saved with Score celebrates', () => {
    const before = won(start())
    const after = bumped(before)
    expect(bumpToCelebrate(before, after, LIVE)?.handNumber).toBe(2)
  })

  it('a hand that was not bumped does not', () => {
    const before = start()
    expect(bumpToCelebrate(before, won(before), LIVE)).toBeNull()
  })

  it('editing an old hand to bumped does not', () => {
    const before = won(won(start()))
    const hand = before.entries[0]
    if (hand.kind !== 'hand') throw new Error('expected a hand')
    const after = editHand(before, 0, { ...hand, bump: true })
    expect(bumpToCelebrate(before, after, LIVE)).toBeNull()
  })

  it('opening a game (nothing seen before) does not, even if its last hand was bumped', () => {
    expect(bumpToCelebrate(null, bumped(start()), LIVE)).toBeNull()
  })

  it('the same game arriving again (e.g. the database confirming it) does not', () => {
    const game = bumped(start())
    expect(bumpToCelebrate(game, game, LIVE)).toBeNull()
  })

  it('a payment or other change after a bumped hand does not replay it', () => {
    const before = bumped(start())
    expect(bumpToCelebrate(before, recordPayment(before, 'CU', 'NA', 100), LIVE)).toBeNull()
  })

  it('catching up on several hands at once does not (not live)', () => {
    const before = start()
    expect(bumpToCelebrate(before, bumped(won(before)), LIVE)).toBeNull()
  })

  it('a different game (another day) does not', () => {
    const old = buildSampleGame()
    const fresh = bumped(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    expect(bumpToCelebrate(old, fresh, LIVE)).toBeNull()
  })

  it('a new game on the same day: its first bumped hand does, once it was seen with no hands', () => {
    const empty = start()
    expect(bumpToCelebrate(empty, bumped(empty), LIVE)?.handNumber).toBe(1)
  })

  it('not when the group switched the celebration off', () => {
    const before = start()
    expect(bumpToCelebrate(before, bumped(before), { ...LIVE, enabled: false })).toBeNull()
  })

  it('not while the app is in the background, nor just after it comes back', () => {
    const before = start()
    expect(bumpToCelebrate(before, bumped(before), { ...LIVE, hidden: true })).toBeNull()
    expect(bumpToCelebrate(before, bumped(before), { ...LIVE, msSinceVisible: 500 })).toBeNull()
    expect(bumpToCelebrate(before, bumped(before), { ...LIVE, msSinceVisible: SETTLE_MS })).not.toBeNull()
  })
})

describe('newlyScoredHands', () => {
  it('lists hands numbered after everything seen before', () => {
    const before = won(start())
    expect(newlyScoredHands(before, won(won(before))).map((h) => h.handNumber)).toEqual([2, 3])
  })
  it('none when the game disappears (ended)', () => expect(newlyScoredHands(start(), null)).toEqual([]))
})

describe('handNames', () => {
  it('picker and partner by name', () => {
    const game = bumped(start())
    expect(handNames(game.entries[0] as never, game)).toEqual({ picker: 'Curran', partner: 'Other Steph' })
  })
  it('no partner when the picker went alone', () => {
    const game = bumpedAlone(start())
    expect(handNames(game.entries[0] as never, game)).toEqual({ picker: 'Other Steph', partner: null })
  })
})
