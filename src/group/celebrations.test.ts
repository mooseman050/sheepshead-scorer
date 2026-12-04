// The shared bump celebration list (SPEC 5.8) with two phones on the pretend database.
import { describe, expect, it } from 'vitest'
import { STARTER_PHRASES, type CelebrationItem } from '../celebration/items'
import type { KeyValueStore } from '../storage'
import { describeImportPlan, groupBackupData, planImport } from './actions'
import { createMemoryBackend } from './memoryBackend'
import { GroupSession } from './session'

const ID = 'K7QM3XWP9TRB'
const INFO = { name: 'Thursday', practice: false }

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

async function twoPhones() {
  const a = createMemoryBackend('phone-A')
  const b = a.otherPhone('phone-B')
  await a.createGroup(ID, INFO)
  const open = (backend: typeof a) => {
    const s = new GroupSession(backend, ID, INFO, { store: memoryStore(), timers: false })
    s.start()
    return s
  }
  const A = open(a)
  const B = open(b)
  await settle()
  return { a, b, A, B }
}

const ids = (s: GroupSession) => (s.getSnapshot().celebrations ?? []).map((c) => c.id)
const clip: CelebrationItem = { id: 'c-clip', kind: 'clip', name: 'Boo', audio: 'UklGRg==', durationMs: 1500, createdAt: 99 }

describe('shared bump celebration list', () => {
  it('a group with no list gets the starting phrases, once, on every phone', async () => {
    const { A, B } = await twoPhones()
    expect(ids(A)).toEqual(STARTER_PHRASES.map((p) => p.id))
    expect(ids(B)).toEqual(ids(A))
  })

  it('a phrase added or a clip recorded on one phone shows on the other', async () => {
    const { A, B } = await twoPhones()
    A.saveCelebration({ id: 'c-new', kind: 'phrase', text: 'Yikes {picker}', createdAt: 50 })
    B.saveCelebration(clip)
    await settle()
    expect(ids(B)).toContain('c-new')
    expect(ids(A)).toContain('c-clip')
    expect(A.getSnapshot().celebrations?.find((c) => c.id === 'c-clip')).toEqual(clip)
  })

  it('edits and deletes reach every phone', async () => {
    const { A, B } = await twoPhones()
    A.saveCelebration({ ...STARTER_PHRASES[0], text: 'Changed {picker}' })
    B.deleteCelebration('starter-2')
    await settle()
    const textOf = (s: GroupSession) => s.getSnapshot().celebrations?.find((c) => c.id === 'starter-1')
    expect(textOf(B)).toMatchObject({ text: 'Changed {picker}' })
    expect(ids(A)).not.toContain('starter-2')
  })

  it('deleted starters don’t come back while the list isn’t empty', async () => {
    const { a, A } = await twoPhones()
    A.deleteCelebration('starter-1')
    await settle()
    const C = new GroupSession(a.otherPhone('phone-C'), ID, INFO, { store: memoryStore(), timers: false })
    C.start()
    await settle()
    expect(ids(C)).not.toContain('starter-1')
  })

  it('the database refuses a clip that is too big, like the security rules', async () => {
    const { a } = await twoPhones()
    await expect(a.saveCelebration(ID, { ...clip, audio: 'A'.repeat(200_000) })).rejects.toMatchObject({
      code: 'permission-denied',
    })
  })
})

describe('backups with the list', () => {
  const phrase: CelebrationItem = { id: 'c-1', kind: 'phrase', text: 'Hi {picker}', createdAt: 3 }
  const empty = { game: null, lastPlayers: null, scorer: null, rev: 0 }

  it('the backup has the list, oldest first', () => {
    expect(groupBackupData(empty, [], [], [clip, phrase]).celebrations?.map((c) => c.id)).toEqual(['c-1', 'c-clip'])
  })

  it('import adds only items the group doesn’t have; twice adds nothing', () => {
    const data = { currentGame: null, lastPlayers: null, pastGames: [], celebrations: [phrase, clip] }
    const plan = planImport(data, empty, [], [], [phrase])
    expect(plan.addCelebrations?.map((c) => c.id)).toEqual(['c-clip'])
    expect(describeImportPlan(plan, 'Thursday')).toContain('1 bump celebration item')
    expect(planImport(data, empty, [], [], [phrase, clip]).addCelebrations).toBeUndefined()
  })
})
