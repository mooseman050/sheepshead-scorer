// Past games with two phones on the pretend database (SPEC 5.7, 5.13, 5.15):
// payments on past games, the Trash, and invite links with the member list.
import { describe, expect, it } from 'vitest'
import { addLatePayment, removeLatePayment, settledLabel, type Game, type PaymentEntry } from '../engine'
import { buildSampleGame } from '../engine/sampleGame'
import { loadMemberFlag, type KeyValueStore } from '../storage'
import { createMemoryBackend } from './memoryBackend'
import { GroupSession, TRASH_DAYS } from './session'

const ID = 'K7QM3XWP9TRB'
const INFO = { name: 'Thursday', practice: false }
const DAY = 24 * 60 * 60 * 1000
const START = Date.UTC(2026, 11, 4)

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
}
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}
const pay = (fromId: string, toId: string, amountCents: number): PaymentEntry => ({ kind: 'payment', fromId, toId, amountCents })

type Backend = ReturnType<typeof createMemoryBackend>

function openOn(backend: Backend, store = memoryStore(), now = () => backend.clock.now ?? START) {
  const s = new GroupSession(backend, ID, INFO, { store, now, timers: false })
  s.start()
  return s
}

/** Phone A made the group; one past game (SPEC 6.1, $6.50 still owed). Phones A and B have it open. */
async function twoPhones() {
  const a = createMemoryBackend('phone-A')
  a.clock.now = START
  const b = a.otherPhone('phone-B')
  await a.createGroup(ID, INFO)
  await a.addPastGame(ID, { id: 'g-dec4', game: buildSampleGame(), source: 'ended' })
  const A = openOn(a)
  const B = openOn(b)
  await settle()
  return { a, b, A, B }
}

const pastOf = (s: GroupSession, id = 'g-dec4') => s.getSnapshot().past?.find((p) => p.id === id)
const gameOf = (s: GroupSession): Game => pastOf(s)!.game

describe('payments on past games (SPEC 5.7)', () => {
  it('any phone can record one, and every phone sees it, dated', async () => {
    const { A, B } = await twoPhones()
    expect(settledLabel(gameOf(A))).toBe('$6.50 still owed')
    // B isn't the scorer and was never the scorer: anyone in the group can.
    const problem = await B.changePastGame('g-dec4', (g) => addLatePayment(g, pay('BP', 'CU', 100), '2026-12-06'))
    expect(problem).toBeNull()
    await settle()
    const last = gameOf(A).entries.at(-1)
    expect(last).toEqual({ kind: 'payment', fromId: 'BP', toId: 'CU', amountCents: 100, paidOn: '2026-12-06' })
    expect(settledLabel(gameOf(A))).toBe('$5.50 still owed')
  })

  it('two phones recording payments at the same moment both count (one doesn’t overwrite the other)', async () => {
    const { A, B } = await twoPhones()
    await Promise.all([
      A.changePastGame('g-dec4', (g) => addLatePayment(g, pay('BP', 'NA', 325), '2026-12-06')),
      B.changePastGame('g-dec4', (g) => addLatePayment(g, pay('ST', 'CO', 50), '2026-12-06')),
    ])
    await settle()
    expect(gameOf(B).entries.slice(-2).map((e) => e.kind === 'payment' && e.fromId)).toEqual(['BP', 'ST'])
    expect(settledLabel(gameOf(B))).toBe('$2.75 still owed')
  })

  it('needs a connection: offline it says so and changes nothing', async () => {
    const { a, A } = await twoPhones()
    a.offline = true
    const problem = await A.changePastGame('g-dec4', (g) => addLatePayment(g, pay('BP', 'NA', 550), '2026-12-06'))
    expect(problem).toMatch(/needs a connection/)
    a.offline = false
    await settle()
    expect(settledLabel(gameOf(A))).toBe('$6.50 still owed')
  })

  it('a late payment can be removed again; the game’s own rows can’t', async () => {
    const { A } = await twoPhones()
    await A.changePastGame('g-dec4', (g) => addLatePayment(g, pay('BP', 'NA', 550), '2026-12-06'))
    await settle()
    const index = gameOf(A).entries.length - 1
    expect(await A.changePastGame('g-dec4', (g) => removeLatePayment(g, index))).toBeNull()
    await settle()
    expect(gameOf(A).entries).toEqual(buildSampleGame().entries)
    expect(await A.changePastGame('g-dec4', (g) => removeLatePayment(g, 0))).toMatch(/Something went wrong|after the game/)
  })
})

describe('soft delete: the Trash (SPEC 5.7)', () => {
  it('Delete moves a past game to the Trash for every phone; Restore brings it back', async () => {
    const { A, B } = await twoPhones()
    A.deletePastGame('g-dec4')
    await settle()
    expect(pastOf(B)?.deletedAt).toBe(START)
    // It's still there (restorable), just in the Trash.
    expect(B.getSnapshot().past).toHaveLength(1)
    B.restorePastGame('g-dec4')
    await settle()
    expect(pastOf(A)?.deletedAt).toBeNull()
  })

  it('backups leave out games in the Trash', async () => {
    const { A } = await twoPhones()
    expect((await A.loadData()).pastGames).toHaveLength(1)
    A.deletePastGame('g-dec4')
    await settle()
    expect((await A.loadData()).pastGames).toHaveLength(0)
  })

  it('the database refuses to delete a game for good before its 30 days are up', async () => {
    const { a, A } = await twoPhones()
    A.deletePastGame('g-dec4')
    await settle()
    await expect(a.deletePastGame(ID, 'g-dec4')).rejects.toThrow()
    expect(await a.listPastGames(ID)).toHaveLength(1)
  })

  it(`after ${TRASH_DAYS} days in the Trash it’s deleted for good, by the next phone that opens the group`, async () => {
    const { a, A } = await twoPhones()
    A.deletePastGame('g-dec4')
    await settle()
    a.clock.now = START + 29 * DAY
    const early = openOn(a.otherPhone('phone-C'))
    await settle()
    expect(early.getSnapshot().past).toHaveLength(1)
    a.clock.now = START + TRASH_DAYS * DAY
    const later = openOn(a.otherPhone('phone-D'))
    await settle()
    expect(await a.listPastGames(ID)).toEqual([])
    expect(later.getSnapshot().past).toEqual([])
  })
})

describe('invite links and the member list (SPEC 5.13)', () => {
  it('a phone from before the member list adds itself, and remembers it', async () => {
    const a = createMemoryBackend('phone-A')
    await a.createGroup(ID, INFO)
    const store = memoryStore()
    const old = openOn(a.otherPhone('phone-OLD'), store)
    await settle()
    expect(old.getSnapshot().locked).toBe(false)
    expect(old.getSnapshot().inviteCode).toBe(ID)
    expect(loadMemberFlag(ID, store)).toBe(true)
  })

  it('“Make a new invite link”: the new code works, the old one stops, phones already in stay in', async () => {
    const { a, A, B } = await twoPhones()
    const result = await A.newInvite()
    expect(result.ok).toBe(true)
    const code = result.ok ? result.code : ''
    expect(code).not.toBe(ID)
    await settle()
    // Every phone shows the new code in Group settings.
    expect(B.getSnapshot().inviteCode).toBe(code)

    // The old link: replaced.
    const newcomer = a.otherPhone('phone-NEW')
    expect(await newcomer.lookupInvite(ID)).toEqual({ kind: 'replaced' })
    await expect(newcomer.joinGroup(ID, ID)).rejects.toThrow()
    // The new one: works.
    expect(await newcomer.lookupInvite(code)).toMatchObject({ kind: 'found', groupId: ID })
    await newcomer.joinGroup(ID, code)
    const N = openOn(newcomer)
    await settle()
    expect(N.getSnapshot().locked).toBe(false)
    expect(N.getSnapshot().past).toHaveLength(1)

    // B was already in: still fine.
    expect(pastOf(B)).toBeDefined()
  })

  it('making another new link retires the previous new one too', async () => {
    const { a, A } = await twoPhones()
    const first = await A.newInvite()
    const second = await A.newInvite()
    const firstCode = first.ok ? first.code : ''
    expect(second.ok && second.code !== firstCode).toBe(true)
    expect((await a.otherPhone('phone-X').lookupInvite(firstCode)).kind).toBe('none')
  })

  it('a phone that never registered, after a new link: locked out until it gets the new link', async () => {
    const { a, A } = await twoPhones()
    await A.newInvite()
    const stray = openOn(a.otherPhone('phone-STRAY'))
    await settle()
    expect(stray.getSnapshot().locked).toBe(true)
    expect(stray.getSnapshot().past).toBeNull()
  })

  it('making a new link needs a connection', async () => {
    const { a, A } = await twoPhones()
    a.offline = true
    expect(await A.newInvite()).toEqual({ ok: false, reason: 'offline' })
  })

  it('leaving takes the phone off the member list, so after a new link it can’t get back in with the old one', async () => {
    const { b, A, B } = await twoPhones()
    B.leave()
    await settle()
    const result = await A.newInvite()
    expect(result.ok).toBe(true)
    await expect(b.joinGroup(ID, ID)).rejects.toThrow()
    if (result.ok) await b.joinGroup(ID, result.code)
  })
})
