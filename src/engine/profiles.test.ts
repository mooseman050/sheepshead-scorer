// Player profiles (SPEC 5.11).
import { describe, expect, it } from 'vitest'
import {
  addProfileToGame,
  checkAddProfile,
  checkProfile,
  editProfile,
  freeNickname,
  makeProfile,
  pickableProfiles,
  playerFromProfile,
  profilePlayed,
  profilesFromLastGame,
  startNewGame,
  withProfiles,
  type Profile,
} from '.'
import { SAMPLE_PLAYERS } from './sampleGame'

const commy: Profile = { id: 'p-co', name: 'Commy', nickname: 'CO', venmo: '', archived: false }
const nacho: Profile = { id: 'p-na', name: 'Nacho', nickname: 'NA', venmo: 'nacho-v', archived: false }
const oldSteve: Profile = { id: 'p-sv', name: 'Steve', nickname: 'SV', venmo: '', archived: true }
const ROSTER = [commy, nacho, oldSteve]

const FIVE: Profile[] = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve'].map((name, i) => ({
  id: `p${i}`,
  name,
  nickname: name.slice(0, 2).toUpperCase(),
  venmo: '',
  archived: false,
}))

describe('checking a profile', () => {
  it('a name, a nickname of 1 to 4 letters or numbers, and an optional Venmo username', () => {
    expect(checkProfile({ name: 'Big P', nickname: 'BIGP' }, ROSTER)).toEqual({ ok: true })
    expect(checkProfile({ name: '', nickname: 'X' }, ROSTER)).toEqual({ ok: false, reason: 'Type a name' })
    expect(checkProfile({ name: 'Joe', nickname: 'JOEYS' }, ROSTER).ok).toBe(false)
    expect(checkProfile({ name: 'Joe', nickname: 'JO', venmo: '@joe-smith_1' }, ROSTER)).toEqual({ ok: true })
    expect(checkProfile({ name: 'Joe', nickname: 'JO', venmo: 'joe smith!' }, ROSTER).ok).toBe(false)
  })

  it('nicknames are unique in the roster, archived profiles included', () => {
    expect(checkProfile({ name: 'Cody', nickname: 'co' }, ROSTER)).toEqual({ ok: false, reason: 'CO is already Commy’s nickname' })
    expect(checkProfile({ name: 'Sven', nickname: 'SV' }, ROSTER)).toEqual({ ok: false, reason: 'SV is already Steve’s nickname' })
  })

  it('editing a profile can keep its own nickname', () => {
    expect(checkProfile({ name: 'Commy B', nickname: 'CO' }, ROSTER, 'p-co')).toEqual({ ok: true })
    const edited = editProfile(commy, { name: ' Commy  B ', nickname: 'cb', venmo: '@commyb' }, ROSTER)
    expect(edited).toEqual({ id: 'p-co', name: 'Commy B', nickname: 'CB', venmo: 'commyb', archived: false })
  })

  it('a new profile is tidied', () => {
    expect(makeProfile({ name: '  Joe ', nickname: 'jo', venmo: ' @joe ' }, 'id1')).toEqual({
      id: 'id1',
      name: 'Joe',
      nickname: 'JO',
      venmo: 'joe',
      archived: false,
    })
  })

  it('the pickers show profiles that aren’t archived, A to Z', () => {
    expect(pickableProfiles([nacho, oldSteve, commy]).map((p) => p.name)).toEqual(['Commy', 'Nacho'])
  })
})

describe('games refer to profiles', () => {
  it('a game started from profiles: each player is their profile', () => {
    const game = startNewGame(FIVE.map(playerFromProfile), '2026-12-04')
    expect(game.players.map((p) => [p.id, p.profileId])).toEqual(FIVE.map((p) => [p.id, p.id]))
  })

  it('renaming a profile renames them everywhere the game is shown', () => {
    const game = startNewGame(FIVE.map(playerFromProfile), '2026-12-04')
    const renamed = [{ ...FIVE[0], name: 'Annie', nickname: 'AN2' }, ...FIVE.slice(1)]
    const shown = withProfiles(game, renamed)
    expect(shown.players[0]).toMatchObject({ name: 'Annie', nickname: 'AN2', id: 'p0' })
    expect(shown.entries).toBe(game.entries)
    // Nothing changed: the same game comes back.
    expect(withProfiles(game, FIVE)).toBe(game)
  })

  it('players without a profile (old games) keep their names', () => {
    const game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    expect(withProfiles(game, ROSTER)).toBe(game)
  })

  it('adding a player mid-game picks a profile: last seat, starts at 0', () => {
    const game = startNewGame(FIVE.map(playerFromProfile), '2026-12-04')
    const more = addProfileToGame(game, commy)
    expect(more.players.at(-1)).toEqual({ id: 'p-co', profileId: 'p-co', name: 'Commy', nickname: 'CO', active: true })
    expect(checkAddProfile(more, commy)).toEqual({ ok: false, reason: 'Commy is already in this game' })
  })

  it('a profile whose nickname clashes with a player in the game can’t be added', () => {
    const game = startNewGame(SAMPLE_PLAYERS.slice(0, 5), '2026-12-04') // has CO (no profile)
    expect(checkAddProfile(game, commy)).toEqual({ ok: false, reason: 'CO is already Commy’s nickname' })
  })

  it('"Same as last game": the last players as profiles, in seat order; archived left out', () => {
    const last = [
      { ...playerFromProfile(nacho) },
      { id: 'old', name: 'commy', nickname: 'CO', active: true }, // from before profiles: matched by name
      { ...playerFromProfile(oldSteve) },
      { id: 'x', name: 'Nobody', nickname: 'NB', active: true },
    ]
    expect(profilesFromLastGame(last, ROSTER).map((p) => p.name)).toEqual(['Nacho', 'Commy'])
    expect(profilesFromLastGame(null, ROSTER)).toEqual([])
  })

  it('someone who played can only be archived; someone who never played can be deleted', () => {
    const game = startNewGame(FIVE.map(playerFromProfile), '2026-12-04')
    expect(profilePlayed('p0', [game])).toBe(true)
    expect(profilePlayed('p-co', [game])).toBe(false)
  })
})

describe('free nicknames', () => {
  it('keeps the nickname if it’s free, or adds a number', () => {
    expect(freeNickname('jo', ROSTER)).toBe('JO')
    expect(freeNickname('CO', ROSTER)).toBe('CO2')
    expect(freeNickname('CO', [...ROSTER, { nickname: 'CO2' }])).toBe('CO3')
    expect(freeNickname('BIGP', [{ nickname: 'BIGP' }])).toBe('BIG2')
  })
})
