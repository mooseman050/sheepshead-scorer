// Player profiles in a group (SPEC 5.11): converting the group's existing
// games, the shared roster, and "Who's scoring on this phone?".
import { describe, expect, it } from 'vitest'
import { playerFromProfile, startNewGame, withProfiles, type Game, type Profile } from '../engine'
import { buildSampleGame, SAMPLE_PLAYERS } from '../engine/sampleGame'
import type { KeyValueStore } from '../storage'
import { pastGameId, planImport } from './actions'
import { createMemoryBackend } from './memoryBackend'
import { newScorer } from './scorer'
import { GroupSession } from './session'

const ID = 'K7QM3XWP9TRB'
const PRACTICE_ID = '222222222222'
const INFO = { name: 'Thursday', practice: false }

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

const open = (backend: ReturnType<typeof createMemoryBackend>, id = ID, store = memoryStore()) => {
  const s = new GroupSession(backend, id, INFO, { store, now: () => 1_000_000, timers: false })
  s.start()
  return s
}

/** A group as it was before profiles: two past games and a game in progress, scored by phone A. */
async function oldGroup(id = ID) {
  const a = createMemoryBackend('phone-A')
  await a.createGroup(id, INFO)
  const older = startNewGame(SAMPLE_PLAYERS, '2026-11-20')
  const renamed = startNewGame(
    [{ id: 'x', name: 'commy', nickname: 'CO', active: true }, ...SAMPLE_PLAYERS.slice(2, 6), { id: 'j', name: 'Joe', nickname: 'NA', active: true }],
    '2026-11-27',
  )
  await a.addPastGame(id, { id: pastGameId(older), game: older, source: 'replaced' })
  await a.addPastGame(id, { id: pastGameId(renamed), game: renamed, source: 'replaced' })
  await a.startGame(id, buildSampleGame(), null, newScorer('phone-A', 'Mike', 0), 1)
  return a
}

const roster = (s: GroupSession) => s.getSnapshot().roster ?? []
const linked = (game: Game) => game.players.every((p) => p.profileId)

describe('converting a group’s existing games (SPEC 5.11)', () => {
  it('the first phone to open the group converts its past games and says what it did', async () => {
    const a = await oldGroup()
    const B = open(a.otherPhone('phone-B')) // a phone that isn't scoring
    await settle()
    const names = roster(B).map((p) => `${p.name} ${p.nickname}`).sort()
    expect(names).toEqual(['Big P BP', 'Commy CO', 'Curran CU', 'Joe NA2', 'Nacho NA', 'Nicki NI', 'Other Steph OS', 'Steph ST'])
    const past = await a.listPastGames(ID)
    expect(past.every((p) => linked(p.game))).toBe(true)
    // Past games keep their IDs (so a re-import of an old backup still finds them).
    expect(past.map((p) => p.source)).toEqual(['replaced', 'replaced'])
    // "commy" in one game and "Commy" in another: one person.
    const commyIds = new Set(past.map((p) => p.game.players.find((pl) => pl.nickname === 'CO')!.profileId))
    expect(commyIds.size).toBe(1)
    expect(B.getSnapshot().notes).toEqual([
      {
        title: 'Player profiles',
        message:
          '2 games were linked to player profiles. 8 players were added to the roster: Big P (BP), Commy (CO), Curran (CU), Joe (NA2), Nacho (NA), Nicki (NI), Other Steph (OS), Steph (ST). Nickname changed to keep them unique: Joe NA → NA2.',
      },
    ])
    // Only the scorer's phone may change the game in progress: not linked yet.
    expect(linked(B.getSnapshot().state!.game!)).toBe(false)
  })

  it('the scorer’s phone links the game in progress; scores are unchanged', async () => {
    const a = await oldGroup()
    const B = open(a.otherPhone('phone-B'))
    await settle()
    const A = open(a)
    await settle()
    const game = A.getSnapshot().state!.game!
    expect(linked(game)).toBe(true)
    expect(game.entries).toEqual(buildSampleGame().entries)
    expect(A.getSnapshot().notes.map((n) => n.message)).toEqual(['1 game was linked to player profiles.'])
    expect(linked(B.getSnapshot().state!.game!)).toBe(true)
    expect(roster(A)).toHaveLength(8) // no duplicates
  })

  it('a second phone finds nothing left to convert: no duplicates, no note', async () => {
    const a = await oldGroup()
    open(a)
    await settle()
    const C = open(a.otherPhone('phone-C'))
    await settle()
    expect(roster(C)).toHaveLength(8)
    expect(C.getSnapshot().notes).toEqual([])
  })

  it('two phones converting at the same moment make the same profiles, not two copies', async () => {
    const a = await oldGroup()
    open(a.otherPhone('phone-B'))
    open(a.otherPhone('phone-C'))
    await settle()
    const D = open(a.otherPhone('phone-D'))
    await settle()
    expect(roster(D)).toHaveLength(8)
  })

  it('the Practice group is converted the same way, separately', async () => {
    const a = await oldGroup(PRACTICE_ID)
    const P = open(a, PRACTICE_ID)
    await settle()
    expect(roster(P)).toHaveLength(8)
  })

  it('renaming a profile renames them in past games too', async () => {
    const a = await oldGroup()
    const B = open(a.otherPhone('phone-B'))
    await settle()
    const commy = roster(B).find((p) => p.name === 'Commy')!
    B.saveProfile({ ...commy, name: 'Commodore', nickname: 'CMDR' })
    await settle()
    const past = await a.listPastGames(ID)
    const shown = past.map((p) => withProfiles(p.game, roster(B)).players[0])
    expect(shown.map((p) => `${p.name} ${p.nickname}`)).toEqual(['Commodore CMDR', 'Commodore CMDR'])
  })
})

describe('the roster and the scorer (SPEC 5.11, 5.14)', () => {
  const mike: Profile = { id: 'p-mike', name: 'Mike', nickname: 'MI', venmo: '', archived: false }

  it('"Who’s scoring on this phone?" is a profile; its name follows renames', async () => {
    const a = createMemoryBackend('phone-A')
    await a.createGroup(ID, INFO)
    const A = open(a)
    await settle()
    A.saveProfile(mike)
    A.setScorerProfile('p-mike')
    expect(A.getSnapshot().scorerName).toBe('Mike')
    A.saveProfile({ ...mike, name: 'Michael' })
    await settle()
    expect(A.getSnapshot().scorerName).toBe('Michael')
    A.startGame(startNewGame([mike, ...['A', 'B', 'C', 'D'].map((n) => ({ ...mike, id: n, name: n, nickname: n }))].map(playerFromProfile), '2026-12-04'))
    expect(A.getSnapshot().state?.scorer?.name).toBe('Michael')
  })

  it('a phone that had a typed scorer name is linked to the profile with that name', async () => {
    const a = createMemoryBackend('phone-A')
    await a.createGroup(ID, INFO)
    await a.saveProfile(ID, mike)
    const store = memoryStore()
    store.setItem('sheepshead.scorerName', JSON.stringify({ version: 1, data: 'mike' }))
    const A = open(a, ID, store)
    await settle()
    expect(A.getSnapshot().scorerProfileId).toBe('p-mike')
    expect(A.getSnapshot().scorerName).toBe('Mike')
  })

  it('archiving keeps the profile (and its history); deleting removes it', async () => {
    const a = createMemoryBackend('phone-A')
    await a.createGroup(ID, INFO)
    const A = open(a)
    await settle()
    A.saveProfile(mike)
    A.saveProfile({ ...mike, archived: true })
    await settle()
    const B = open(a.otherPhone('phone-B'))
    await settle()
    expect(roster(B)).toEqual([{ ...mike, archived: true }])
    A.deleteProfile('p-mike')
    await settle()
    expect(roster(A)).toEqual([])
  })
})

describe('backups with the roster', () => {
  it('an import adds the profiles the group doesn’t have, renumbering a clashing nickname', () => {
    const state = { game: null, lastPlayers: null, scorer: null, rev: 0 }
    const theirs: Profile[] = [
      { id: 'p1', name: 'Commy', nickname: 'CO', venmo: '', archived: false },
      { id: 'p2', name: 'Cora', nickname: 'CO', venmo: '', archived: false },
    ]
    const ours: Profile[] = [{ id: 'p1', name: 'Commy', nickname: 'CO', venmo: '', archived: false }]
    const plan = planImport({ currentGame: null, lastPlayers: null, pastGames: [], roster: theirs }, state, [], ours)
    expect(plan.addProfiles).toEqual([{ ...theirs[1], nickname: 'CO2' }])
  })

  it('a converted past game isn’t imported again from a backup made after converting', () => {
    const state = { game: null, lastPlayers: null, scorer: null, rev: 0 }
    const original = buildSampleGame()
    const converted = { ...original, players: original.players.map((p) => ({ ...p, profileId: `p-${p.id}` })) }
    const existing = [{ id: pastGameId(original), game: converted }]
    const plan = planImport({ currentGame: null, lastPlayers: null, pastGames: [converted, original] }, state, existing)
    expect(plan.addPast).toEqual([])
    expect(plan.alreadyThere).toBe(2)
  })
})
