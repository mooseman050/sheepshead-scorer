// Converting games from before profiles (SPEC 5.11).
import { describe, expect, it } from 'vitest'
import { startNewGame, withProfiles, type Game, type Profile } from '../engine'
import { buildSampleGame, SAMPLE_PLAYERS } from '../engine/sampleGame'
import { convertedProfileId, describeConversion, needsConversion, planConversion } from './conversion'

const night = (date: string, players = SAMPLE_PLAYERS): Game => startNewGame(players, date)

describe('converting games to profiles', () => {
  it('every player in an old game becomes a profile, with their name and nickname', () => {
    const plan = planConversion([], [{ key: 'g1', game: buildSampleGame() }])
    expect(plan.profiles.map((p) => `${p.name} ${p.nickname}`)).toEqual([
      'Commy CO',
      'Nacho NA',
      'Curran CU',
      'Nicki NI',
      'Steph ST',
      'Other Steph OS',
      'Big P BP',
    ])
    const game = plan.games[0].game
    expect(game.players.every((p) => p.profileId)).toBe(true)
    // Only the link is added: hands, payments and player IDs are unchanged, so every score is the same.
    expect(game.entries).toEqual(buildSampleGame().entries)
    expect(game.players.map((p) => p.id)).toEqual(SAMPLE_PLAYERS.map((p) => p.id))
    expect(needsConversion(game)).toBe(false)
  })

  it('the same name in different games is the same person (capitals and spaces don’t matter)', () => {
    const second = night('2026-12-05', [
      { id: 'x1', name: 'commy', nickname: 'CO', active: true },
      ...SAMPLE_PLAYERS.slice(1),
    ])
    const plan = planConversion([], [
      { key: 'a', game: night('2026-12-04') },
      { key: 'b', game: second },
    ])
    expect(plan.profiles).toHaveLength(7)
    expect(plan.games[1].game.players[0].profileId).toBe(plan.games[0].game.players[0].profileId)
  })

  it('a name already in the roster is linked to that profile (not archived first)', () => {
    const roster: Profile[] = [
      { id: 'old-commy', name: 'Commy', nickname: 'C1', venmo: '', archived: true },
      { id: 'commy', name: 'Commy', nickname: 'CO', venmo: 'commy', archived: false },
    ]
    const plan = planConversion(roster, [{ key: 'a', game: night('2026-12-04') }])
    expect(plan.games[0].game.players[0].profileId).toBe('commy')
    expect(plan.profiles.map((p) => p.name)).not.toContain('Commy')
  })

  it('a nickname someone else has gets a number, and it’s reported', () => {
    const roster: Profile[] = [{ id: 'stan', name: 'Stan', nickname: 'ST', venmo: '', archived: false }]
    const plan = planConversion(roster, [{ key: 'a', game: night('2026-12-04') }])
    const steph = plan.profiles.find((p) => p.name === 'Steph')
    expect(steph?.nickname).toBe('ST2')
    expect(plan.nicknameChanges).toEqual([{ name: 'Steph', from: 'ST', to: 'ST2' }])
    // The score grid then shows the profile's nickname.
    const shown = withProfiles(plan.games[0].game, [...roster, ...plan.profiles])
    expect(shown.players.find((p) => p.name === 'Steph')?.nickname).toBe('ST2')
  })

  it('a new profile’s ID comes from the name, so two phones converting at once make the same profiles', () => {
    const one = planConversion([], [{ key: 'a', game: buildSampleGame() }])
    const two = planConversion([], [{ key: 'a', game: buildSampleGame() }])
    expect(one.profiles).toEqual(two.profiles)
    expect(one.profiles[0].id).toBe(convertedProfileId('  COMMY '))
  })

  it('two players with the same name in one game stay two people', () => {
    const twins = night('2026-12-04', [
      ...SAMPLE_PLAYERS.slice(0, 4),
      { id: 'j1', name: 'Joe', nickname: 'J1', active: true },
      { id: 'j2', name: 'Joe', nickname: 'J2', active: true },
    ])
    const plan = planConversion([], [{ key: 'a', game: twins }])
    const [a, b] = plan.games[0].game.players.slice(4)
    expect(a.profileId).not.toBe(b.profileId)
    expect(plan.profiles.filter((p) => p.name === 'Joe')).toHaveLength(2)
  })

  it('games already converted are left alone; nothing to do = nothing to say', () => {
    const once = planConversion([], [{ key: 'a', game: buildSampleGame() }])
    const again = planConversion(once.profiles, once.games)
    expect(again.games).toEqual([])
    expect(again.profiles).toEqual([])
    expect(describeConversion(again)).toBeNull()
  })

  it('says what was converted, in plain English', () => {
    const roster: Profile[] = [{ id: 'stan', name: 'Stan', nickname: 'ST', venmo: '', archived: false }]
    const plan = planConversion(roster, [
      { key: 'a', game: night('2026-12-04') },
      { key: 'b', game: night('2026-12-05') },
    ])
    expect(describeConversion(plan)).toBe(
      '2 games were linked to player profiles. 7 players were added to the roster: Big P (BP), Commy (CO), Curran (CU), Nacho (NA), Nicki (NI), Other Steph (OS), Steph (ST2). Nickname changed to keep them unique: Steph ST → ST2.',
    )
  })
})
