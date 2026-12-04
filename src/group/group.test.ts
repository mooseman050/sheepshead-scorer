import { describe, expect, it } from 'vitest'
import { addDoublers, startNewGame, type Game } from '../engine'
import { buildSampleGame, SAMPLE_PLAYERS } from '../engine/sampleGame'
import type { AllData } from '../storage'
import {
  describeImportPlan,
  gameToKeep,
  groupBackupData,
  isEmptyImport,
  pastGameId,
  planImport,
  sameGame,
  stableStringify,
} from './actions'
import { createMemoryBackend } from './memoryBackend'
import { newScorer } from './scorer'
import type { GroupBackend, GroupInfo, GroupState, SyncStatus } from './types'

const ID = 'K7QM3XWP9TRB'
const EMPTY_STATE: GroupState = { game: null, lastPlayers: null, scorer: null, rev: 0, updatedAt: null }

/** The next version number for a change (one more than the database has). */
function next(backend: GroupBackend, id = ID): number {
  let rev = 0
  backend.watchGroup(id, { info: () => {}, state: (s) => (rev = s.rev), error: () => {} })()
  return rev + 1
}
/** The phone the tests use ("phone-1"), as the scorer. */
const ME = newScorer('phone-1', 'Mike', 1_000)
const fresh = (date = '2026-12-05') => startNewGame(SAMPLE_PLAYERS, date)

/** A phone watching the group: remembers the latest info and state it was sent. */
function phone(backend: GroupBackend, id = ID) {
  const seen: { info: GroupInfo | null; state: GroupState | null; sync: SyncStatus | null } = {
    info: null,
    state: null,
    sync: null,
  }
  const stop = backend.watchGroup(id, {
    info: (info) => (seen.info = info),
    state: (state, sync) => {
      seen.state = state
      seen.sync = sync
    },
    error: (e) => {
      throw e
    },
  })
  return { seen, stop }
}

async function newGroup(info: GroupInfo = { name: 'Thursday', practice: false }) {
  const backend = createMemoryBackend()
  await backend.createGroup(ID, info)
  return backend
}

describe('a shared group (SPEC 5.13)', () => {
  it('a created group can be found by its code, and has no game yet', async () => {
    const backend = await newGroup()
    expect(await backend.getGroupInfo(ID)).toEqual({ name: 'Thursday', practice: false })
    expect(await backend.getGroupInfo('222222222222')).toBeNull()
    expect(phone(backend).seen.state).toEqual(EMPTY_STATE)
  })

  it('a practice group is marked as practice', async () => {
    const backend = await newGroup({ name: 'Practice', practice: true })
    expect(phone(backend).seen.info).toEqual({ name: 'Practice', practice: true })
  })

  it('every phone in the group sees each change live', async () => {
    const backend = await newGroup()
    const scorer = phone(backend)
    const friend = phone(backend)
    await backend.saveGame(ID, buildSampleGame(), ME, next(backend))
    expect(friend.seen.state?.game).toEqual(buildSampleGame())
    expect(friend.seen.sync).toBe('synced')
    const later = addDoublers(buildSampleGame(), 3)
    await backend.saveGame(ID, later, ME, next(backend))
    expect(friend.seen.state?.game).toEqual(later)
    expect(scorer.seen.state?.game).toEqual(later)
  })

  it('saving the game also remembers its players for the next game', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    await backend.saveGame(ID, buildSampleGame(), ME, next(backend))
    expect(p.seen.state?.lastPlayers).toEqual(buildSampleGame().players)
  })

  it('a phone that stops watching gets no more changes', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    p.stop()
    await backend.saveGame(ID, buildSampleGame(), ME, next(backend))
    expect(p.seen.state).toEqual(EMPTY_STATE)
  })

  it('renaming shows on every phone', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    await backend.renameGroup(ID, 'Friday')
    expect(p.seen.info?.name).toBe('Friday')
  })

  it('joining or creating needs the internet; the reason is plain English', async () => {
    const backend = await newGroup()
    backend.offline = true
    await expect(backend.getGroupInfo(ID)).rejects.toThrow('offline')
    const { explainError } = await import('./errors')
    expect(explainError(new Error('offline'))).toContain('Can’t reach the internet')
    expect(explainError({ code: 'permission-denied' })).toContain('security rules')
  })
})

describe('only one game in progress; starting and discarding (SPEC 5.1)', () => {
  it('a new game replaces the one in progress, which is kept for Past Games', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    await backend.saveGame(ID, buildSampleGame(), ME, next(backend))
    await backend.startGame(ID, fresh(), gameToKeep(buildSampleGame()), ME, next(backend))
    expect(p.seen.state?.game).toEqual(fresh())
    expect((await backend.listPastGames(ID)).map((g) => g.game)).toEqual([buildSampleGame()])
  })

  it('a game with nothing recorded isn’t kept', () => {
    expect(gameToKeep(fresh())).toBeNull()
    expect(gameToKeep(null)).toBeNull()
  })

  it('Discard game throws the game away for everyone, without saving it to Past Games', async () => {
    const backend = await newGroup()
    const friend = phone(backend)
    await backend.saveGame(ID, buildSampleGame(), ME, next(backend))
    await backend.discardGame(ID, next(backend))
    expect(friend.seen.state?.game).toBeNull()
    expect(friend.seen.state?.lastPlayers).toEqual(buildSampleGame().players) // still offered for the next game
    expect(await backend.listPastGames(ID)).toEqual([])
  })
})

describe('game fingerprints (so imports never add a game twice)', () => {
  it('the same game always gets the same ID, whatever order its fields come back in', () => {
    const game = buildSampleGame()
    const shuffled = JSON.parse(JSON.stringify(game, Object.keys(game).reverse())) as Game
    const reordered: Game = { ...shuffled, entries: game.entries, players: game.players }
    expect(pastGameId(reordered)).toBe(pastGameId(game))
    expect(sameGame(reordered, game)).toBe(true)
  })

  it('a missing optional field is the same as an empty one', () => {
    expect(stableStringify({ a: 1, b: undefined })).toBe(stableStringify({ a: 1 }))
  })

  it('different games get different IDs', () => {
    expect(pastGameId(fresh('2026-12-05'))).not.toBe(pastGameId(fresh('2026-12-06')))
    expect(pastGameId(buildSampleGame())).not.toBe(pastGameId(addDoublers(buildSampleGame(), 1)))
  })
})

describe('import into the group (SPEC 5.9): adds, never deletes, and only once', () => {
  const oldPast = fresh('2026-11-01')
  const oldPhone: AllData = {
    currentGame: buildSampleGame(),
    lastPlayers: SAMPLE_PLAYERS,
    pastGames: [{ ...oldPast, entries: buildSampleGame().entries }],
  }

  it('into an empty group: the game in progress, past games and last players all come in', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    const plan = planImport(oldPhone, EMPTY_STATE, [])
    expect(plan.setGame).toEqual(buildSampleGame())
    expect(plan.addPast).toHaveLength(1)
    expect(describeImportPlan(plan, 'Thursday')).toBe(
      'Adds to “Thursday”: the game in progress, and 1 past game. Nothing in the group is deleted.',
    )
    await backend.applyImport(ID, plan, ME, next(backend))
    expect(p.seen.state?.game).toEqual(buildSampleGame())
    expect(p.seen.state?.lastPlayers).toEqual(buildSampleGame().players)
    expect(await backend.listPastGames(ID)).toHaveLength(1)
  })

  it('importing the same backup again adds nothing', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    await backend.applyImport(ID, planImport(oldPhone, EMPTY_STATE, []), ME, next(backend))
    const again = planImport(oldPhone, p.seen.state!, await backend.listPastGames(ID))
    expect(isEmptyImport(again)).toBe(true)
    expect(again.alreadyThere).toBe(2)
    expect(describeImportPlan(again, 'Thursday')).toBe('Everything in this backup is already in “Thursday”. Nothing to import.')
  })

  it('the same game, after a trip through the database, is still recognized', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    await backend.applyImport(ID, planImport(oldPhone, EMPTY_STATE, []), ME, next(backend))
    // A backup exported from the group, then imported back: nothing new.
    const exported = groupBackupData(p.seen.state!, await backend.listPastGames(ID))
    expect(isEmptyImport(planImport(exported, p.seen.state!, await backend.listPastGames(ID)))).toBe(true)
  })

  it('when the group already has a game in progress, the backup’s goes to past games instead', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    const groupGame = { ...fresh(), entries: buildSampleGame().entries.slice(0, 2) }
    await backend.saveGame(ID, groupGame, ME, next(backend))
    const plan = planImport(oldPhone, p.seen.state!, [])
    expect(plan.setGame).toBeNull()
    expect(plan.currentToPast).toBe(true)
    expect(plan.addPast).toHaveLength(2)
    expect(describeImportPlan(plan, 'Thursday')).toContain('goes to past games, because “Thursday” already has a game in progress')
    await backend.applyImport(ID, plan, ME, next(backend))
    expect(p.seen.state?.game).toEqual(groupGame) // untouched
    expect(await backend.listPastGames(ID)).toHaveLength(2)
  })

  it('a backup’s game in progress with nothing recorded isn’t added to past games', () => {
    const plan = planImport({ currentGame: fresh('2026-11-02'), lastPlayers: null, pastGames: [] }, { game: buildSampleGame(), lastPlayers: null, scorer: null, rev: 1 }, [])
    expect(isEmptyImport(plan)).toBe(true)
  })

  it('last players only fill in when the group has none', () => {
    const onlyPlayers: AllData = { currentGame: null, lastPlayers: SAMPLE_PLAYERS, pastGames: [] }
    expect(planImport(onlyPlayers, EMPTY_STATE, []).setLastPlayers).toEqual(SAMPLE_PLAYERS)
    expect(planImport(onlyPlayers, { game: null, lastPlayers: SAMPLE_PLAYERS.slice(0, 5), scorer: null, rev: 1 }, []).setLastPlayers).toBeNull()
  })

  it('a backup with the same past game twice adds it once', () => {
    const twice: AllData = { currentGame: null, lastPlayers: null, pastGames: [buildSampleGame(), buildSampleGame()] }
    const plan = planImport(twice, EMPTY_STATE, [])
    expect(plan.addPast).toHaveLength(1)
    expect(plan.alreadyThere).toBe(1)
  })
})

describe('export from the group', () => {
  it('has the game in progress, last players, and past games oldest first', async () => {
    const backend = await newGroup()
    const p = phone(backend)
    const dec1 = { ...fresh('2026-12-01'), entries: buildSampleGame().entries }
    const nov1 = { ...fresh('2026-11-01'), entries: buildSampleGame().entries }
    await backend.applyImport(ID, planImport({ currentGame: buildSampleGame(), lastPlayers: null, pastGames: [dec1, nov1] }, EMPTY_STATE, []), ME, next(backend))
    const data = groupBackupData(p.seen.state!, await backend.listPastGames(ID))
    expect(data.currentGame).toEqual(buildSampleGame())
    expect(data.lastPlayers).toEqual(buildSampleGame().players)
    expect(data.pastGames.map((g) => g.date)).toEqual(['2026-11-01', '2026-12-01'])
  })
})
