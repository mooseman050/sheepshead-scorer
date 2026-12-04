// One scorer at a time (SPEC 5.14): the rules, taking over, and the messages.
import { describe, expect, it } from 'vitest'
import { addDoublers, startNewGame } from '../engine'
import { buildSampleGame, SAMPLE_PLAYERS } from '../engine/sampleGame'
import { createMemoryBackend } from './memoryBackend'
import {
  activeScorer,
  cleanScorerName,
  formatAgo,
  isMe,
  newScorer,
  stateWriteAllowed,
  takenOverMessage,
  takeOverMessage,
  type StateDoc,
} from './scorer'
import type { GroupBackend, GroupState } from './types'

const ID = 'K7QM3XWP9TRB'
const MIN = 60_000
const mike = newScorer('mike-phone', 'Mike', 0)
const nacho = newScorer('nacho-phone', 'Nacho', 5 * MIN)
const game = buildSampleGame()
const doc = (over: Partial<StateDoc>): StateDoc => ({ game, lastPlayers: game.players, scorer: mike, ...over })

describe('the scorer rules (the same as firestore.rules)', () => {
  it('the scorer can change the game', () => {
    const later = addDoublers(game, 2)
    expect(stateWriteAllowed(doc({}), doc({ game: later, scorer: activeScorer(mike, 'Mike', MIN) }), 'mike-phone')).toBe(true)
  })

  it('any other phone can’t change the game (hands, payments, players, settings)', () => {
    expect(stateWriteAllowed(doc({}), doc({ game: addDoublers(game, 2) }), 'nacho-phone')).toBe(false)
    // …not even by saying it's the scorer at the same time
    expect(stateWriteAllowed(doc({}), doc({ game: addDoublers(game, 2), scorer: nacho }), 'nacho-phone')).toBe(false)
    // …nor throw the game away
    expect(stateWriteAllowed(doc({}), doc({ game: null }), 'nacho-phone')).toBe(false)
  })

  it('any phone can take over: change only the scorer, to itself', () => {
    expect(stateWriteAllowed(doc({}), doc({ scorer: nacho }), 'nacho-phone')).toBe(true)
  })

  it('but can’t make someone else the scorer', () => {
    expect(stateWriteAllowed(doc({ scorer: nacho }), doc({ scorer: mike }), 'nacho-phone')).toBe(false)
  })

  it('after a take-over, the old scorer’s changes are refused', () => {
    expect(stateWriteAllowed(doc({ scorer: nacho }), doc({ game: addDoublers(game, 1), scorer: mike }), 'mike-phone')).toBe(
      false,
    )
  })

  it('with no game in progress, any phone can start one and becomes its scorer', () => {
    const fresh = startNewGame(SAMPLE_PLAYERS, '2026-12-05')
    const none = doc({ game: null })
    expect(stateWriteAllowed(none, doc({ game: fresh, scorer: nacho }), 'nacho-phone')).toBe(true)
    expect(stateWriteAllowed(none, doc({ game: fresh, scorer: mike }), 'nacho-phone')).toBe(false)
    expect(stateWriteAllowed(null, doc({ game: fresh, scorer: nacho }), 'nacho-phone')).toBe(true)
    expect(stateWriteAllowed(null, doc({ game: fresh, scorer: null }), 'nacho-phone')).toBe(false)
  })

  it('a game from before scorers (nobody scoring): nobody can change it until someone takes over', () => {
    const old = doc({ scorer: null })
    expect(stateWriteAllowed(old, doc({ game: addDoublers(game, 1), scorer: mike }), 'mike-phone')).toBe(false)
    expect(stateWriteAllowed(old, doc({ scorer: mike }), 'mike-phone')).toBe(true)
  })

  it('a scorer name must be 1 to 24 characters', () => {
    expect(stateWriteAllowed(doc({}), doc({ scorer: { ...nacho, name: '' } }), 'nacho-phone')).toBe(false)
    expect(cleanScorerName('  Big   P  ')).toBe('Big P')
    expect(cleanScorerName('x'.repeat(30))).toHaveLength(24)
  })
})

/** A phone watching the group: remembers the latest state it was sent. */
function watch(backend: GroupBackend) {
  const seen: { state: GroupState | null } = { state: null }
  backend.watchGroup(ID, { info: () => {}, state: (s) => (seen.state = s), error: () => {} })
  return seen
}

async function twoPhones() {
  const mikePhone = createMemoryBackend('mike-phone')
  const nachoPhone = mikePhone.otherPhone('nacho-phone')
  await mikePhone.createGroup(ID, { name: 'Thursday', practice: false })
  return { mikePhone, nachoPhone, mikeSees: watch(mikePhone), nachoSees: watch(nachoPhone) }
}

describe('two phones in the group (pretend database)', () => {
  it('starting a new game makes that phone the scorer; the other phone sees who', async () => {
    const { mikePhone, nachoSees } = await twoPhones()
    expect(await mikePhone.signIn()).toBe('mike-phone')
    await mikePhone.startGame(ID, game, null, mike)
    expect(nachoSees.state?.scorer).toEqual(mike)
    expect(isMe(nachoSees.state?.scorer, 'nacho-phone')).toBe(false)
    expect(isMe(nachoSees.state?.scorer, 'mike-phone')).toBe(true)
  })

  it('only the scorer’s phone can save; the other phone is refused and nothing changes', async () => {
    const { mikePhone, nachoPhone, mikeSees } = await twoPhones()
    await mikePhone.startGame(ID, game, null, mike)
    await expect(nachoPhone.saveGame(ID, addDoublers(game, 1), nacho)).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(nachoPhone.discardGame(ID)).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(nachoPhone.startGame(ID, startNewGame(SAMPLE_PLAYERS, '2026-12-05'), null, nacho)).rejects.toMatchObject({
      code: 'permission-denied',
    })
    expect(mikeSees.state?.game).toEqual(game)
    expect(mikeSees.state?.scorer).toEqual(mike)
  })

  it('take over: the other phone becomes the scorer, and the old scorer can’t save any more', async () => {
    const { mikePhone, nachoPhone, mikeSees } = await twoPhones()
    await mikePhone.startGame(ID, game, null, mike)
    await nachoPhone.setScorer(ID, nacho)
    expect(mikeSees.state?.scorer?.name).toBe('Nacho') // Mike's phone switches to view-only
    expect(mikeSees.state?.game).toEqual(game) // the game itself is untouched
    await expect(mikePhone.saveGame(ID, addDoublers(game, 1), mike)).rejects.toMatchObject({ code: 'permission-denied' })
    await nachoPhone.saveGame(ID, addDoublers(game, 1), activeScorer(nacho, 'Nacho', 6 * MIN))
    expect(mikeSees.state?.game?.doublersLeft).toBe(1) // live on Mike's phone
  })

  it('with no game in progress (after Discard), any phone can start one', async () => {
    const { mikePhone, nachoPhone, mikeSees } = await twoPhones()
    await mikePhone.startGame(ID, game, null, mike)
    await mikePhone.discardGame(ID)
    await nachoPhone.startGame(ID, startNewGame(SAMPLE_PLAYERS, '2026-12-05'), null, nacho)
    expect(mikeSees.state?.scorer?.name).toBe('Nacho')
  })
})

describe('messages', () => {
  it('how long ago the scorer was last active', () => {
    expect(formatAgo(0, 30_000)).toBe('just now')
    expect(formatAgo(0, 2 * MIN)).toBe('2 min ago')
    expect(formatAgo(0, 90 * MIN)).toBe('1 hr ago')
    expect(formatAgo(0, 50 * 60 * MIN)).toBe('2 days ago')
  })

  it('the take-over question', () => {
    expect(takeOverMessage(mike, 2 * MIN)).toBe(
      'Mike is scoring (last active 2 min ago). Take over? Mike’s phone will switch to view-only.',
    )
    expect(takeOverMessage(null, 0)).toBe('Nobody is scoring this game right now. Score it on this phone?')
  })

  it('on the old scorer’s phone: who took over, and what wasn’t saved', () => {
    expect(takenOverMessage(nacho, null)).toBe('Nacho took over scoring.')
    expect(takenOverMessage(nacho, 'hand')).toBe('Nacho took over scoring. The hand you were entering wasn’t saved.')
    expect(takenOverMessage(nacho, 'payment')).toBe('Nacho took over scoring. The payment you were entering wasn’t saved.')
    expect(takenOverMessage(nacho, 'edit')).toContain('wasn’t saved')
  })

  it('a scorer stays the same phone after changing the game, with the latest name and time', () => {
    expect(activeScorer(mike, 'Michael', 7 * MIN)).toEqual({ uid: 'mike-phone', name: 'Michael', since: 0, lastActive: 7 * MIN })
  })
})
