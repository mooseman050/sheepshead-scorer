// Guests (SPEC 5.11): play one game, aren't offered for future games, left
// out of lifetime stats, and can be added to the roster later with their history.
import { describe, expect, it } from 'vitest'
import {
  addGuestToRoster,
  addProfileToGame,
  checkProfile,
  currentTotals,
  guestProfiles,
  isGuest,
  makeProfile,
  pickableProfiles,
  playerFromProfile,
  profilesFromLastGame,
  recordHand,
  sortedRoster,
  startNewGame,
  statsProfiles,
  type Profile,
} from '.'
import { nextHand } from './sampleGame'
import { isProfile } from '../storage'

const regulars: Profile[] = ['Commy', 'Nacho', 'Curran', 'Nicki', 'Steph'].map((name) =>
  makeProfile({ name, nickname: name.slice(0, 2) }, name),
)
const joe = makeProfile({ name: 'Joe', nickname: 'JO', venmo: '@joe-v', guest: true }, 'joe')
const roster = [...regulars, joe]

describe('guests', () => {
  it('the profile form can make a guest (Venmo optional, never required)', () => {
    expect(joe).toEqual({ id: 'joe', name: 'Joe', nickname: 'JO', venmo: 'joe-v', archived: false, guest: true })
    expect(isGuest(joe)).toBe(true)
    expect(makeProfile({ name: 'Ann', nickname: 'AN' })).not.toHaveProperty('guest')
    expect(checkProfile({ name: 'Ann', nickname: 'AN', guest: true }, roster)).toEqual({ ok: true })
  })

  it('a guest’s nickname is still taken (no two people share one in a score grid)', () => {
    expect(checkProfile({ name: 'Joanne', nickname: 'JO' }, roster).ok).toBe(false)
  })

  it('a guest plays and scores like anyone else', () => {
    let game = startNewGame(regulars.map(playerFromProfile), '2026-12-04')
    game = addProfileToGame(game, joe)
    game = recordHand(game, nextHand(game, 'joe', 'Nicki', 'normal', true))
    expect(currentTotals(game).joe).toBe(-4)
  })

  it('guests aren’t offered for future games, nor in “Same as last game”', () => {
    expect(pickableProfiles(roster).map((p) => p.id)).not.toContain('joe')
    const last = [...regulars, joe].map(playerFromProfile)
    expect(profilesFromLastGame(last, roster).map((p) => p.id)).toEqual(regulars.map((p) => p.id))
  })

  it('guests are listed apart from the roster, and left out of lifetime stats', () => {
    expect(sortedRoster(roster).map((p) => p.id)).not.toContain('joe')
    expect(guestProfiles(roster).map((p) => p.id)).toEqual(['joe'])
    expect(statsProfiles(roster).map((p) => p.id)).not.toContain('joe')
  })

  it('a guest added to the roster keeps the same profile (and so their history)', () => {
    const added = addGuestToRoster(joe)
    expect(added).toEqual({ id: 'joe', name: 'Joe', nickname: 'JO', venmo: 'joe-v', archived: false })
    expect(pickableProfiles([...regulars, added]).map((p) => p.id)).toContain('joe')
    expect(statsProfiles([...regulars, added]).map((p) => p.id)).toContain('joe')
  })

  it('profiles read from the database or a backup may carry the guest mark', () => {
    expect(isProfile(joe)).toBe(true)
    expect(isProfile({ ...joe, guest: 'yes' })).toBe(false)
  })
})
