// Whole stories with two phones on the pretend database (SPEC 5.14):
// offline scoring, taking over, presence, and never overwriting.
import { describe, expect, it } from 'vitest'
import { recordHand, recordPayment, startNewGame, type Game, type PlayerId } from '../engine'
import { nextHand, SAMPLE_PLAYERS } from '../engine/sampleGame'
import type { KeyValueStore } from '../storage'
import { createMemoryBackend } from './memoryBackend'
import { scorerChanged, scorerLooksOffline } from './scorer'
import { GroupSession } from './session'

const ID = 'K7QM3XWP9TRB'
const INFO = { name: 'Thursday', practice: false }
const MIN = 60_000

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

/** Lets waiting promises finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

/** Phone A (Mike) and phone B (Nacho) in the same group, with one clock. */
async function twoPhones() {
  const a = createMemoryBackend('phone-A')
  const b = a.otherPhone('phone-B')
  await a.createGroup(ID, INFO)
  const clock = { now: 100 * MIN }
  a.clock.now = clock.now
  const open = (backend: typeof a, name: string) => {
    const s = new GroupSession(backend, ID, INFO, { store: memoryStore(), now: () => clock.now, timers: false })
    s.setScorerName(name)
    s.start()
    return s
  }
  const A = open(a, 'Mike')
  const B = open(b, 'Nacho')
  await settle()
  /** Moves both the phones' and the database's clocks forward. */
  const wait = (ms: number) => {
    clock.now += ms
    a.clock.now = clock.now
  }
  return { a, b, A, B, wait, clock }
}

const gameOf = (s: GroupSession): Game => s.getSnapshot().state!.game!

/** Scores the next hand on a phone, with the default dealer and sitters. */
function score(s: GroupSession, picker: PlayerId, partner: PlayerId | null, bump = false) {
  const game = gameOf(s)
  s.saveGame(recordHand(game, nextHand(game, picker, partner, 'normal', bump)))
}

const handsIn = (game: Game) => game.entries.filter((e) => e.kind === 'hand').length

describe('phone A scoring offline, phone B takes over and scores online, phone A reconnects', () => {
  it('B’s hands are unchanged, A switches to view-only and is shown its unsaved hands', async () => {
    const { a, A, B, wait, clock } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI') // hand 1, saved online
    await settle()
    expect(handsIn(gameOf(B))).toBe(1)

    // A loses signal and keeps scoring.
    a.offline = true
    score(A, 'CU', 'OS') // hand 2 (A's)
    score(A, 'CO', 'NI') // hand 3 (A's)
    expect(handsIn(gameOf(A))).toBe(3)
    expect(A.getSnapshot().sync).toBe('pending')
    expect(handsIn(gameOf(B))).toBe(1) // B can't see them

    // A minute later B sees A's phone as offline, and takes over.
    wait(5 * MIN)
    const scorer = B.getSnapshot().state!.scorer!
    expect(scorerLooksOffline(scorer, B.getSnapshot().presence, clock.now)).toBe(true)
    expect(await B.takeOver()).toBe('ok')
    expect(B.scoring).toBe(true)
    score(B, 'NI', 'ST') // hand 2 (B's)
    score(B, 'ST', null, true) // hand 3 (B's)
    await settle()
    const bGame = gameOf(B)
    expect(handsIn(bGame)).toBe(3)

    // A reconnects: its offline changes are refused, nothing is overwritten.
    a.offline = false
    await settle()
    expect(gameOf(B)).toEqual(bGame)
    expect(gameOf(A)).toEqual(bGame)
    expect(A.scoring).toBe(false)
    expect(A.getSnapshot().state?.scorer?.name).toBe('Nacho')
    const lost = A.getSnapshot().lost
    expect(lost?.takenBy).toBe('Nacho')
    expect(lost?.items).toHaveLength(2)
    expect(lost?.items[0]).toMatch(/^Hand 2: Curran picked with Other Steph · Won, Normal · x1 · Dealer: Nacho · /)
    expect(lost?.items[1]).toMatch(/^Hand 3: Commy picked with Nicki · Won, Normal · x1 · Dealer: Curran · /)

    // The list stays until it's read.
    A.dismissLost()
    expect(A.getSnapshot().lost).toBeNull()
  })

  it('A’s offline payment isn’t lost either', async () => {
    const { a, A, B, wait } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    a.offline = true
    A.saveGame(recordPayment(gameOf(A), 'CU', 'NA', 100))
    wait(5 * MIN)
    expect(await B.takeOver()).toBe('ok')
    a.offline = false
    await settle()
    expect(A.getSnapshot().lost?.items).toEqual(['Payment: Curran paid Nacho $1.00'])
    expect(gameOf(B).entries).toHaveLength(1)
  })
})

describe('the scorer can keep scoring offline when nobody takes over (SPEC 5.14)', () => {
  it('the hands sync normally when it reconnects; nothing is reported lost', async () => {
    const { a, A, B } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    a.offline = true
    score(A, 'CU', 'OS')
    score(A, 'CO', 'NI')
    a.offline = false
    await settle()
    expect(handsIn(gameOf(B))).toBe(3)
    expect(gameOf(B)).toEqual(gameOf(A))
    expect(A.scoring).toBe(true)
    expect(A.getSnapshot().lost).toBeNull()
  })
})

describe('taking over needs a live connection', () => {
  it('offline, take-over is refused and nothing changes', async () => {
    const { b, A, B } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    await settle()
    b.offline = true
    expect(await B.takeOver()).toBe('offline')
    expect(B.scoring).toBe(false)
    b.offline = false
    await settle()
    expect(A.scoring).toBe(true)
  })

  it('the original bug: a phone that was offline can’t take back scoring and overwrite', async () => {
    const { a, A, B, wait } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    wait(5 * MIN)
    expect(await B.takeOver()).toBe('ok') // B takes over online
    a.offline = true
    // A, offline, tries to take scoring back: refused (no connection)…
    expect(await A.takeOver()).toBe('offline')
    // …so it can't score either.
    score(A, 'CU', 'OS')
    expect(handsIn(gameOf(A))).toBe(1)
    // Even a change sent straight to the database, built on A's old copy, is refused.
    const stale = recordHand(gameOf(A), nextHand(gameOf(A), 'CU', 'OS', 'normal', false))
    const write = a.saveGame(ID, stale, { uid: 'phone-A', name: 'Mike', since: 0, lastActive: 0 }, 3)
    score(B, 'NI', 'ST') // B scores online meanwhile
    await settle()
    const bGame = gameOf(B)
    a.offline = false
    await expect(write).rejects.toMatchObject({ code: 'permission-denied' })
    await settle()
    expect(gameOf(B)).toEqual(bGame)
    expect(gameOf(A)).toEqual(bGame)
  })

  it('if someone else took over first, it says so and changes nothing', async () => {
    const { b, A } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    await settle()
    // The database finds a different scorer than the one B's screen showed.
    const racing = { ...b, takeOver: async () => Promise.reject(scorerChanged()) }
    const B = new GroupSession(racing, ID, INFO, { store: memoryStore(), timers: false })
    B.setScorerName('Nacho')
    B.start()
    await settle()
    expect(await B.takeOver()).toBe('changed')
    expect(B.scoring).toBe(false)
    expect(A.scoring).toBe(true)
  })
})

describe('presence: the scorer’s phone checks in while online (SPEC 5.14)', () => {
  it('online scorer: seen recently, so take-over is the normal one, and A switches to view-only at once', async () => {
    const { A, B, wait, clock } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    await settle()
    for (let i = 0; i < 4; i++) {
      wait(30_000)
      A.tick()
    }
    await settle()
    const { state, presence } = B.getSnapshot()
    expect(presence).toEqual({ uid: 'phone-A', lastSeen: clock.now })
    expect(scorerLooksOffline(state!.scorer!, presence, clock.now + 30_000)).toBe(false)
    expect(await B.takeOver()).toBe('ok')
    expect(A.scoring).toBe(false)
    expect(A.getSnapshot().state?.scorer?.name).toBe('Nacho')
  })

  it('a scorer not seen for over a minute looks offline', async () => {
    const { a, A, B, wait, clock } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    await settle()
    A.tick(true)
    await settle()
    a.offline = true
    for (let i = 0; i < 3; i++) {
      wait(30_000)
      A.tick() // offline: no check-in
    }
    const { state, presence } = B.getSnapshot()
    expect(scorerLooksOffline(state!.scorer!, presence, clock.now)).toBe(true)
  })

  it('check-ins don’t change the game’s version, so they never block the scorer’s changes', async () => {
    const { A } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    await settle()
    const rev = A.getSnapshot().state!.rev
    A.tick(true)
    await settle()
    expect(A.getSnapshot().state!.rev).toBe(rev)
    score(A, 'NA', 'NI')
    await settle()
    expect(A.getSnapshot().state!.rev).toBe(rev + 1)
    expect(A.getSnapshot().lost).toBeNull()
  })

  it('a phone that isn’t the scorer never checks in', async () => {
    const { A, B, wait } = await twoPhones()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    await settle()
    const before = B.getSnapshot().presence // A checked in when it started the game
    expect(before?.uid).toBe('phone-A')
    wait(MIN)
    B.tick(true)
    await settle()
    expect(B.getSnapshot().presence).toEqual(before)
  })
})
