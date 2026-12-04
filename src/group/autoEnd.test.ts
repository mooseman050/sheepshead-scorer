// End game and auto-end (SPEC 5.1, 5.7): whole stories with phones on the
// pretend database, which follows the same rules as firestore.rules.
import { describe, expect, it } from 'vitest'
import { recordHand, startNewGame, type Game, type PlayerId } from '../engine'
import { nextHand, SAMPLE_PLAYERS } from '../engine/sampleGame'
import type { KeyValueStore } from '../storage'
import { pastGameId } from './actions'
import { AUTO_END_AFTER_MS, lastActivity, staleForAnyone, staleForScorer } from './autoEnd'
import { createMemoryBackend } from './memoryBackend'
import { newScorer, stateWriteAllowed } from './scorer'
import { GroupSession } from './session'
import type { GroupState } from './types'

const ID = 'K7QM3XWP9TRB'
const INFO = { name: 'Thursday', practice: false }
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

/** Phones in one group on the pretend database, with one clock. Each phone keeps its own storage. */
async function group() {
  const a = createMemoryBackend('phone-A')
  await a.createGroup(ID, INFO)
  const clock = { now: 1000 * DAY }
  a.clock.now = clock.now
  const stores = new Map<string, KeyValueStore>()
  /** Opens the app on a phone (again: same storage, like reopening the app). */
  const open = (backend: typeof a, name: string) => {
    if (!stores.has(backend.uid)) stores.set(backend.uid, memoryStore())
    const s = new GroupSession(backend, ID, INFO, { store: stores.get(backend.uid)!, now: () => clock.now, timers: false })
    s.setScorerName(name)
    const stop = s.start()
    return Object.assign(s, { stop })
  }
  const wait = (ms: number) => {
    clock.now += ms
    a.clock.now = clock.now
  }
  return { a, open, wait, clock }
}

const gameOf = (s: GroupSession): Game | null => s.getSnapshot().state?.game ?? null

function score(s: GroupSession, picker: PlayerId, partner: PlayerId | null) {
  const game = gameOf(s)!
  s.saveGame(recordHand(game, nextHand(game, picker, partner, 'normal', false)))
}

const handsIn = (game: Game) => game.entries.filter((e) => e.kind === 'hand').length

describe('auto-end rules (plain functions)', () => {
  const game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
  const scorer = { ...newScorer('A', 'Mike', 0), lastActive: 5 * HOUR }
  const state: GroupState = { game, lastPlayers: game.players, scorer, rev: 3, updatedAt: 4 * HOUR }

  it('last activity: the latest change or take-over', () => {
    expect(lastActivity(state)).toBe(5 * HOUR)
    expect(lastActivity({ ...state, scorer: null })).toBe(4 * HOUR)
    expect(lastActivity({ ...state, scorer: null, updatedAt: null })).toBeNull()
  })

  it('the scorer’s phone ends it 24 hours after the last activity it knows of', () => {
    expect(staleForScorer(state, 5 * HOUR + DAY - 1)).toBe(false)
    expect(staleForScorer(state, 5 * HOUR + DAY)).toBe(true)
    expect(staleForScorer({ ...state, game: null }, 10 * DAY)).toBe(false)
  })

  it('any other phone goes by the database’s "last changed" time only', () => {
    expect(staleForAnyone(state, 4 * HOUR + DAY)).toBe(true)
    expect(staleForAnyone({ ...state, updatedAt: null }, 10 * DAY)).toBe(false)
  })

  it('security rules: any phone may end a stale game, and only clear the game', () => {
    const ended = { ...state, game: null, rev: 4 }
    const at = 4 * HOUR
    expect(stateWriteAllowed(state, ended, 'B', at + DAY - 1)).toBe(false) // not 24 hours yet
    expect(stateWriteAllowed(state, ended, 'B', at + AUTO_END_AFTER_MS)).toBe(true)
    // It must still be the next version…
    expect(stateWriteAllowed(state, { ...ended, rev: 5 }, 'B', at + DAY)).toBe(false)
    // …and may not change anything else (e.g. make itself the scorer, or change the last players).
    expect(stateWriteAllowed(state, { ...ended, scorer: newScorer('B', 'Nacho', 0) }, 'B', at + DAY)).toBe(false)
    expect(stateWriteAllowed(state, { ...ended, lastPlayers: [] }, 'B', at + DAY)).toBe(false)
    // A stale game can't be replaced by another phone's game this way either.
    expect(stateWriteAllowed(state, { ...ended, game: startNewGame(SAMPLE_PLAYERS, '2026-12-05') }, 'B', at + DAY)).toBe(false)
  })

  it('security rules: the scorer may end the game at any time', () => {
    expect(stateWriteAllowed(state, { ...state, game: null, rev: 4 }, 'A', 5 * HOUR)).toBe(true)
    expect(stateWriteAllowed(state, { ...state, game: null, rev: 4 }, 'B', 5 * HOUR)).toBe(false)
  })
})

describe('End game (SPEC 5.1)', () => {
  it('the game moves to Past Games, with its final hands, and the group has no game in progress', async () => {
    const { a, open } = await group()
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    const A = open(a, 'Mike')
    await settle()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    score(A, 'CU', 'OS')
    const final = A.endGame()
    expect(final && handsIn(final)).toBe(2)
    await settle()
    expect(gameOf(A)).toBeNull()
    expect(gameOf(B)).toBeNull()
    const past = await a.listPastGames(ID)
    expect(past).toHaveLength(1)
    expect(past[0]).toMatchObject({ id: pastGameId(final!), source: 'ended' })
    expect(handsIn(past[0].game)).toBe(2)
    // The last players are still offered for the next game.
    expect(A.getSnapshot().state?.lastPlayers).toHaveLength(7)
    expect(A.getSnapshot().lost).toBeNull()
  })

  it('only the scorer’s phone can end the game', async () => {
    const { a, open } = await group()
    const A = open(a, 'Mike')
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    await settle()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    await settle()
    expect(B.endGame()).toBeNull()
    expect(gameOf(B)).not.toBeNull()
    expect(await a.listPastGames(ID)).toEqual([])
  })
})

describe('auto-end after 24 hours with no activity (SPEC 5.1)', () => {
  it('the scorer’s phone ends it the next time the app opens, with a note', async () => {
    const { a, open, wait } = await group()
    const A = open(a, 'Mike')
    await settle()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    A.stop()
    wait(DAY + MIN)
    const again = open(a, 'Mike')
    await settle()
    expect(gameOf(again)).toBeNull()
    const past = await a.listPastGames(ID)
    expect(past.map((p) => p.source)).toEqual(['auto-ended'])
    expect(again.getSnapshot().notes).toEqual([
      {
        title: 'Game ended automatically',
        message: 'Your game from Fri, Dec 4 was ended automatically after 24 hours with no activity, and moved to Past Games.',
      },
    ])
  })

  it('not before 24 hours: a game left for 23 hours carries on', async () => {
    const { a, open, wait } = await group()
    const A = open(a, 'Mike')
    await settle()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    wait(23 * HOUR)
    A.tick()
    await settle()
    expect(gameOf(A)).not.toBeNull()
    // Scoring a hand is activity: the 24 hours start again.
    score(A, 'CU', 'OS')
    wait(23 * HOUR)
    A.tick()
    expect(gameOf(A)).not.toBeNull()
    wait(HOUR)
    A.tick()
    await settle()
    expect(gameOf(A)).toBeNull()
  })

  it('point 10: offline, the scorer’s phone still ends it; it’s sent as a finished game when back online', async () => {
    const { a, open, wait } = await group()
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    const A = open(a, 'Mike')
    await settle()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    await settle()
    a.offline = true
    score(A, 'CU', 'OS') // scored offline: only on this phone so far
    wait(DAY + MIN)
    A.tick() // the app opens (or wakes) a day later, still offline
    expect(gameOf(A)).toBeNull()
    expect(A.getSnapshot().notes.filter((n) => n.title === 'Game ended automatically')).toHaveLength(1)
    expect(await a.otherPhone('phone-C').listPastGames(ID)).toEqual([]) // not sent yet
    a.offline = false
    await settle()
    const past = await a.listPastGames(ID)
    expect(past.map((p) => [p.source, handsIn(p.game)])).toEqual([['auto-ended', 2]])
    expect(gameOf(B)).toBeNull()
    expect(A.getSnapshot().lost).toBeNull()
  })

  it('point 11: the scorer’s phone died; ANY phone in the group ends the stale game', async () => {
    const { a, open, wait } = await group()
    const A = open(a, 'Mike')
    await settle()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    await settle()
    A.stop() // Mike's battery dies
    wait(DAY + MIN)
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    await settle()
    await settle()
    expect(gameOf(B)).toBeNull()
    expect((await a.listPastGames(ID)).map((p) => p.source)).toEqual(['auto-ended'])
    expect(B.getSnapshot().notes.map((n) => n.title)).toEqual(['Game ended automatically'])
    // Later, on Mike's phone: nothing to send, no lost changes, and a note too.
    const again = open(a, 'Mike')
    await settle()
    await settle()
    expect(gameOf(again)).toBeNull()
    expect(again.getSnapshot().lost).toBeNull()
    expect(again.getSnapshot().notes.map((n) => n.title)).toEqual(['Game ended automatically'])
  })

  it('point 11: another phone can’t end a game that had activity in the last 24 hours', async () => {
    const { a, open, wait } = await group()
    const A = open(a, 'Mike')
    await settle()
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    wait(23 * HOUR)
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    await settle()
    expect(gameOf(B)).not.toBeNull()
    // Even if B's clock were wrong, the database (its own clock) refuses:
    const state = B.getSnapshot().state!
    const game = state.game!
    await expect(a.otherPhone('phone-B').endGame(ID, { id: pastGameId(game), game }, state.rev + 1)).rejects.toMatchObject({
      code: 'permission-denied',
    })
    expect(await a.listPastGames(ID)).toEqual([])
  })
})

describe('a game started offline (SPEC 5.7)', () => {
  it('stays on the phone, then becomes the group’s game when back online; labeled "Started offline"', async () => {
    const { a, open } = await group()
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    const A = open(a, 'Mike')
    await settle()
    a.offline = true
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    expect(A.scoring).toBe(true)
    expect(gameOf(A)?.startedOffline).toBe(true)
    a.offline = false
    await settle()
    expect(gameOf(B) && handsIn(gameOf(B)!)).toBe(1)
    expect(B.getSnapshot().state?.scorer?.name).toBe('Mike')
    score(A, 'CU', 'OS') // scoring carries on as normal
    await settle()
    expect(handsIn(gameOf(B)!)).toBe(2)
    expect(A.getSnapshot().lost).toBeNull()
  })

  it('point 9: ended before it ever synced, it never becomes the group’s game: straight to Past Games', async () => {
    const { a, open } = await group()
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    const A = open(a, 'Mike')
    await settle()
    const seen: (Game | null)[] = []
    B.subscribe(() => seen.push(gameOf(B)))
    a.offline = true
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    A.endGame()
    expect(gameOf(A)).toBeNull()
    a.offline = false
    await settle()
    expect(seen.every((g) => g === null)).toBe(true) // B never saw it as a game in progress
    const past = await a.listPastGames(ID)
    expect(past.map((p) => [p.source, p.game.startedOffline, handsIn(p.game)])).toEqual([['ended', true, 1]])
  })

  it('point 9/10: auto-ended while still offline, it goes straight to Past Games too', async () => {
    const { a, open, wait } = await group()
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    let A = open(a, 'Mike')
    await settle()
    a.offline = true
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    A.stop()
    wait(DAY + MIN)
    A = open(a, 'Mike') // the app opens a day later, still offline
    await settle()
    expect(gameOf(A)).toBeNull()
    expect(A.getSnapshot().notes.map((n) => n.title)).toEqual(['Game ended automatically'])
    a.offline = false
    await settle()
    expect(gameOf(B)).toBeNull()
    const past = await a.listPastGames(ID)
    expect(past.map((p) => [p.source, p.game.startedOffline])).toEqual([['auto-ended', true]])
  })

  it('if another phone started a game meanwhile, the offline game goes to Past Games and never replaces it', async () => {
    const { a, open } = await group()
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    const A = open(a, 'Mike')
    await settle()
    a.offline = true
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    score(A, 'NA', 'NI')
    B.startGame(startNewGame(SAMPLE_PLAYERS.slice(0, 5), '2026-12-04'))
    score(B, 'CO', null)
    a.offline = false
    await settle()
    expect(gameOf(A)?.players).toHaveLength(5) // B's game, untouched
    expect(gameOf(B)?.players).toHaveLength(5)
    expect(A.scoring).toBe(false)
    const past = await a.listPastGames(ID)
    expect(past.map((p) => [p.source, p.game.startedOffline, handsIn(p.game)])).toEqual([['started-offline', true, 1]])
    expect(A.getSnapshot().notes[0].message).toContain('Nacho started another game')
    expect(A.getSnapshot().lost).toBeNull()
  })

  it('a stale game in the way is ended first; then the offline game takes its place', async () => {
    const { a, open, wait } = await group()
    const B = open(a.otherPhone('phone-B'), 'Nacho')
    await settle()
    B.startGame(startNewGame(SAMPLE_PLAYERS.slice(0, 5), '2026-12-03'))
    score(B, 'CO', null)
    B.stop()
    wait(DAY + MIN)
    const A = open(a, 'Mike')
    a.offline = true
    await settle()
    // A's copy still shows B's old game, so A can't start one offline yet: it's B's game.
    expect(A.scoring).toBe(false)
    a.offline = false
    await settle()
    await settle()
    expect(gameOf(A)).toBeNull() // B's stale game was ended by A's phone
    a.offline = true
    A.startGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    a.offline = false
    await settle()
    const C = open(a.otherPhone('phone-C'), 'C')
    await settle()
    expect(gameOf(C)?.date).toBe('2026-12-04')
  })
})
