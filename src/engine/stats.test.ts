// Lifetime stats (SPEC 5.16): small made-up games worked out by hand, with a
// doubler, a bump, a picker going alone, Trickless and No Schneider hands, a
// guest and a payment (which must not count).
import { describe, expect, it } from 'vitest'
import {
  buildStats,
  gameStats,
  handRecordText,
  rankBy,
  rankByRate,
  rateText,
  StatsCache,
  type GameStatsSummary,
  type HandEntry,
  type HandResult,
  type Game,
  type Profile,
  type Role,
} from '.'
import { buildSampleGame } from './sampleGame'

const ROSTER: Profile[] = [
  { id: 'p-ann', name: 'Ann', nickname: 'AN', venmo: '', archived: false },
  { id: 'p-bob', name: 'Bob', nickname: 'BO', venmo: '', archived: false },
  { id: 'p-cal', name: 'Cal', nickname: 'CA', venmo: '', archived: false },
  // Archived players still count.
  { id: 'p-dee', name: 'Dee', nickname: 'DE', venmo: '', archived: true },
  { id: 'p-eve', name: 'Eve', nickname: 'EV', venmo: '', archived: false },
  { id: 'p-gus', name: 'Gus', nickname: 'GU', venmo: '', archived: false, guest: true },
]

const player = (id: string) => ({ id, name: id, nickname: id, active: true, profileId: `p-${id.toLowerCase()}` })

let handNumber = 0
function hand(
  roles: Record<string, Role>,
  result: HandResult,
  bump: boolean,
  multiplier = 1,
): HandEntry {
  handNumber += 1
  return { kind: 'hand', handNumber, dealerId: Object.keys(roles)[0], roles, result, bump, multiplier, passes: 0 }
}

/**
 * Game 1 (Mar 10, 2026), 5 players, nobody sits:
 * 1. Ann picks, Bob partner, win Normal x1:      Ann +2, Bob +1, Cal/Dee/Eve −1
 * 2. Cal picks, Dee partner, BUMP Normal, x2:    Cal −8, Dee −4, Ann/Bob/Eve +4
 * 3. Eve picks ALONE, win Trickless x1:          Eve +12, Ann/Bob/Cal/Dee −3
 * 4. Ann picks, Cal partner, win No Schneider:   Ann +4, Cal +2, Bob/Dee/Eve −2
 * Totals: Ann 7, Bob 0, Cal −10, Dee −10, Eve 13.
 */
function game1(): Game {
  handNumber = 0
  const P = 'picker', R = 'partner', D = 'defender'
  return {
    date: '2026-03-10',
    players: ['Ann', 'Bob', 'Cal', 'Dee', 'Eve'].map(player),
    entries: [
      hand({ Ann: P, Bob: R, Cal: D, Dee: D, Eve: D }, 'normal', false),
      hand({ Ann: D, Bob: D, Cal: P, Dee: R, Eve: D }, 'normal', true, 2),
      hand({ Ann: D, Bob: D, Cal: D, Dee: D, Eve: P }, 'trickless', false),
      hand({ Ann: P, Bob: D, Cal: R, Dee: D, Eve: D }, 'noSchneider', false),
    ],
    currentPasses: 0,
    doublersLeft: 0,
  }
}

/**
 * Game 2 (Nov 20, 2025), 6 players with Gus (a guest); one sits each hand:
 * 1. Gus sits. Bob picks ALONE, BUMP No Schneider: Bob −16, Ann/Cal/Dee/Eve +4
 * 2. Ann sits. Gus picks, Cal partner, win Normal: Gus +2, Cal +1, Bob/Dee/Eve −1
 * 3. Bob sits. Dee picks, Ann partner, BUMP Trickless: Dee −12, Ann −6, Cal/Eve/Gus +6
 * Then Bob pays Cal $2.00 (doesn't count in stats).
 * Totals (hands only): Ann −2, Bob −17, Cal 11, Dee −9, Eve 9, Gus 8.
 */
function game2(): Game {
  handNumber = 0
  const P = 'picker', R = 'partner', D = 'defender', S = 'sitting'
  return {
    date: '2025-11-20',
    players: ['Ann', 'Bob', 'Cal', 'Dee', 'Eve', 'Gus'].map(player),
    entries: [
      hand({ Ann: D, Bob: P, Cal: D, Dee: D, Eve: D, Gus: S }, 'noSchneider', true),
      hand({ Ann: S, Bob: D, Cal: R, Dee: D, Eve: D, Gus: P }, 'normal', false),
      hand({ Ann: R, Bob: S, Cal: D, Dee: P, Eve: D, Gus: D }, 'trickless', true),
      { kind: 'payment', fromId: 'Bob', toId: 'Cal', amountCents: 200 },
    ],
    currentPasses: 0,
    doublersLeft: 0,
  }
}

function summaries(): GameStatsSummary[] {
  return [gameStats('g1', game1()), gameStats('g2', game2())]
}

const byName = (stats: ReturnType<typeof buildStats>, name: string) => stats.players.find((p) => p.profile.name === name)!

describe('one game summary', () => {
  it('hands only, multiplier included; every game adds up to zero', () => {
    const one = gameStats('g1', game1())
    const points = Object.fromEntries(one.players.map((p) => [p.profileId, p.points]))
    expect(points).toEqual({ 'p-ann': 7, 'p-bob': 0, 'p-cal': -10, 'p-dee': -10, 'p-eve': 13 })
    const two = gameStats('g2', game2())
    // The $2.00 payment changes nothing: Bob is −17 and Cal 11 from the hands.
    expect(two.players.find((p) => p.profileId === 'p-bob')!.points).toBe(-17)
    expect(two.players.find((p) => p.profileId === 'p-cal')!.points).toBe(11)
    expect(two.players.reduce((sum, p) => sum + p.points, 0)).toBe(0)
  })

  it('sitting out is not a hand played', () => {
    const two = gameStats('g2', game2())
    const hands = Object.fromEntries(two.players.map((p) => [p.profileId, p.hands]))
    expect(hands).toEqual({ 'p-ann': 2, 'p-bob': 2, 'p-cal': 3, 'p-dee': 3, 'p-eve': 3, 'p-gus': 2 })
  })

  it('players without a roster profile are left out', () => {
    const g = game1()
    g.players[0] = { ...g.players[0], profileId: undefined }
    expect(gameStats('g1', g).players.map((p) => p.profileId)).not.toContain('p-ann')
  })

  it('a player who never played a hand is left out', () => {
    const g = game1()
    g.players.push(player('Gus'))
    expect(gameStats('g1', g).players).toHaveLength(5)
  })
})

describe('lifetime stats, all time', () => {
  const stats = buildStats(summaries(), ROSTER)

  it('counts both games; the guest Gus is left out', () => {
    expect(stats.games).toBe(2)
    expect(stats.players.map((p) => p.profile.name)).toEqual(['Eve', 'Ann', 'Cal', 'Bob', 'Dee'])
  })

  it('total score across all hands of all games (payments left out)', () => {
    const points = Object.fromEntries(stats.players.map((p) => [p.profile.name, p.points]))
    expect(points).toEqual({ Eve: 22, Ann: 5, Cal: 1, Bob: -17, Dee: -19 })
  })

  it('games and hands played', () => {
    expect(byName(stats, 'Ann')).toMatchObject({ games: 2, hands: 6 })
    expect(byName(stats, 'Bob')).toMatchObject({ games: 2, hands: 6 })
    expect(byName(stats, 'Cal')).toMatchObject({ games: 2, hands: 7 })
  })

  it('picking, partner and going alone, with their win counts', () => {
    const ann = byName(stats, 'Ann')
    expect(ann.picks).toEqual({ wins: 2, of: 2 })
    expect(ann.partner).toEqual({ wins: 0, of: 1 })
    expect(ann.alone).toEqual({ wins: 0, of: 0 })
    const bob = byName(stats, 'Bob')
    // Bob's one pick was alone, and bumped: it counts as a pick and as going alone.
    expect(bob.picks).toEqual({ wins: 0, of: 1 })
    expect(bob.alone).toEqual({ wins: 0, of: 1 })
    expect(bob.partner).toEqual({ wins: 1, of: 1 })
    const eve = byName(stats, 'Eve')
    expect(eve.picks).toEqual({ wins: 1, of: 1 })
    expect(eve.alone).toEqual({ wins: 1, of: 1 })
    expect(byName(stats, 'Cal').partner).toEqual({ wins: 2, of: 2 })
  })

  it('bumped: as picker, as partner, and the total', () => {
    expect(byName(stats, 'Dee').bumped).toEqual({ picker: 1, partner: 1, total: 2 })
    expect(byName(stats, 'Cal').bumped).toEqual({ picker: 1, partner: 0, total: 1 })
    expect(byName(stats, 'Ann').bumped).toEqual({ picker: 0, partner: 1, total: 1 })
    expect(byName(stats, 'Eve').bumped).toEqual({ picker: 0, partner: 0, total: 0 })
  })

  it('Trickless and No Schneider, dealt and suffered', () => {
    // Ann: defended Eve's trickless (suffered); partner on Dee's bumped trickless (suffered).
    // No Schneider: picked and won one (dealt); defended Bob's bumped NS (dealt).
    expect(byName(stats, 'Ann').trickless).toEqual({ dealt: 0, suffered: 2 })
    expect(byName(stats, 'Ann').noSchneider).toEqual({ dealt: 2, suffered: 0 })
    expect(byName(stats, 'Eve').trickless).toEqual({ dealt: 2, suffered: 0 })
    expect(byName(stats, 'Eve').noSchneider).toEqual({ dealt: 1, suffered: 1 })
    expect(byName(stats, 'Bob').noSchneider).toEqual({ dealt: 0, suffered: 2 })
    // Bob sat out the second trickless hand.
    expect(byName(stats, 'Bob').trickless).toEqual({ dealt: 0, suffered: 1 })
    expect(byName(stats, 'Dee').trickless).toEqual({ dealt: 0, suffered: 2 })
  })

  it('largest winning and losing single hands: top 5, with the hand details', () => {
    const wins = stats.topWinningHands.map((h) => `${h.profileId} ${h.points} ${h.date}#${h.handNumber}`)
    expect(wins).toEqual([
      'p-eve 12 2026-03-10#3',
      // Ties: the earlier game first. Gus's +6 (a guest) isn't listed.
      'p-cal 6 2025-11-20#3',
      'p-eve 6 2025-11-20#3',
      'p-ann 4 2025-11-20#1',
      'p-cal 4 2025-11-20#1',
    ])
    expect(stats.topWinningHands[0]).toMatchObject({ role: 'alone', result: 'trickless', bump: false, multiplier: 1 })
    const losses = stats.topLosingHands.map((h) => `${h.profileId} ${h.points}`)
    expect(losses).toEqual(['p-bob -16', 'p-dee -12', 'p-cal -8', 'p-ann -6', 'p-dee -4'])
    // The doubler: Cal picked at x2 and was bumped.
    expect(stats.topLosingHands[2]).toMatchObject({ role: 'picker', bump: true, multiplier: 2, result: 'normal' })
  })

  it('largest winning and losing nights, and each player’s best and worst', () => {
    expect(stats.topWinningNights.map((n) => `${n.profileId} ${n.points}`)).toEqual([
      'p-eve 13',
      'p-cal 11',
      'p-eve 9',
      'p-ann 7',
    ])
    expect(stats.topLosingNights.map((n) => `${n.profileId} ${n.points}`)).toEqual([
      'p-bob -17',
      'p-cal -10',
      'p-dee -10',
      'p-dee -9',
      'p-ann -2',
    ])
    expect(byName(stats, 'Ann').bestNight).toMatchObject({ points: 7, date: '2026-03-10' })
    expect(byName(stats, 'Ann').worstNight).toMatchObject({ points: -2, date: '2025-11-20' })
    // Dee lost both nights: the best is the smaller loss.
    expect(byName(stats, 'Dee').bestNight?.points).toBe(-9)
    expect(byName(stats, 'Dee').worstNight?.points).toBe(-10)
  })

  it('each player’s biggest winning and losing hand', () => {
    expect(byName(stats, 'Eve').bestHand).toMatchObject({ points: 12, role: 'alone' })
    expect(byName(stats, 'Eve').worstHand).toMatchObject({ points: -2 })
    expect(byName(stats, 'Bob').worstHand).toMatchObject({ points: -16, role: 'alone', result: 'noSchneider', bump: true })
  })

  it('rankings: most picked, most partner, most bumped', () => {
    const line = (list: typeof stats.players, v: (p: (typeof stats.players)[number]) => number) =>
      list.map((p) => `${p.profile.name} ${v(p)}`)
    expect(line(rankBy(stats.players, (p) => p.picks.of), (p) => p.picks.of)).toEqual(['Ann 2', 'Bob 1', 'Cal 1', 'Dee 1', 'Eve 1'])
    expect(line(rankBy(stats.players, (p) => p.partner.of), (p) => p.partner.of)).toEqual([
      'Cal 2',
      'Ann 1',
      'Bob 1',
      'Dee 1',
      'Eve 0',
    ])
    expect(line(rankBy(stats.players, (p) => p.bumped.total), (p) => p.bumped.total)).toEqual([
      'Dee 2',
      'Ann 1',
      'Bob 1',
      'Cal 1',
      'Eve 0',
    ])
  })

  it('win rates rank by percentage, then by more tries; players who never tried are left out', () => {
    expect(rankByRate(stats.players, (p) => p.picks).map((p) => `${p.profile.name} ${rateText(p.picks)}`)).toEqual([
      'Ann 100% (2 of 2)',
      'Eve 100% (1 of 1)',
      'Bob 0% (0 of 1)',
      'Cal 0% (0 of 1)',
      'Dee 0% (0 of 1)',
    ])
    expect(rankByRate(stats.players, (p) => p.alone).map((p) => p.profile.name)).toEqual(['Eve', 'Bob'])
  })
})

describe('lifetime stats, filters and the roster', () => {
  it('"This year" counts only that year’s games', () => {
    const stats = buildStats(summaries(), ROSTER, 2026)
    expect(stats.games).toBe(1)
    expect(byName(stats, 'Ann')).toMatchObject({ games: 1, hands: 4, points: 7 })
    expect(byName(stats, 'Bob').worstNight?.points).toBe(0)
    expect(stats.topLosingHands[0].points).toBe(-8)
  })

  it('a year with no games: nothing', () => {
    const stats = buildStats(summaries(), ROSTER, 2024)
    expect(stats).toMatchObject({ games: 0, players: [], topWinningHands: [], topWinningNights: [] })
  })

  it('a guest added to the roster counts, with their old games', () => {
    const roster = ROSTER.map((p) => (p.guest ? { ...p, guest: false } : p))
    const stats = buildStats(summaries(), roster)
    expect(byName(stats, 'Gus')).toMatchObject({ games: 1, hands: 2, points: 8, picks: { wins: 1, of: 1 } })
    expect(stats.topWinningHands.some((h) => h.profileId === 'p-gus')).toBe(true)
  })

  it('a game restored from the Trash simply counts again (it’s passed in again)', () => {
    expect(buildStats([gameStats('g1', game1())], ROSTER).games).toBe(1)
    expect(buildStats(summaries(), ROSTER).games).toBe(2)
  })
})

describe('the SPEC 6.1 example as a past game', () => {
  const game = buildSampleGame()
  const withProfiles = { ...game, players: game.players.map((p) => ({ ...p, profileId: p.id })) }
  const roster: Profile[] = game.players.map((p) => ({ id: p.id, name: p.name, nickname: p.nickname, venmo: '', archived: false }))
  const stats = buildStats([gameStats('spec', withProfiles)], roster)

  it('Big P alone, bumped at x3 (−24) is the biggest losing hand; his night is −30 (the payment doesn’t count)', () => {
    expect(stats.topLosingHands[0]).toMatchObject({ profileId: 'BP', points: -24, multiplier: 3, role: 'alone' })
    expect(stats.topLosingNights[0]).toMatchObject({ profileId: 'BP', points: -30 })
  })

  it('Nacho picked twice and won both; Nicki was partner twice', () => {
    const nacho = stats.players.find((p) => p.profile.id === 'NA')!
    expect(rateText(nacho.picks)).toBe('100% (2 of 2)')
    expect(stats.players.find((p) => p.profile.id === 'NI')!.partner).toEqual({ wins: 2, of: 2 })
  })
})

describe('keeping summaries (StatsCache)', () => {
  it('reads each game once, and again only if it changes', () => {
    const cache = new StatsCache()
    const g1 = game1()
    const first = cache.summaries([{ key: 'g1', game: g1 }, { key: 'g2', game: game2() }])
    // A fresh copy of the same game (as the database sends) gives the kept summary.
    const again = cache.summaries([{ key: 'g1', game: structuredClone(g1) }, { key: 'g2', game: game2() }])
    expect(again[0]).toBe(first[0])
    expect(again[1]).toBe(first[1])
    // A payment recorded after the game doesn't change its stats.
    const paid: Game = { ...g1, entries: [...g1.entries, { kind: 'payment', fromId: 'Cal', toId: 'Eve', amountCents: 100, paidOn: '2026-03-11' }] }
    expect(cache.summaries([{ key: 'g1', game: paid }])[0]).toBe(first[0])
    // A player linked to a different profile: read again.
    const relinked = { ...g1, players: g1.players.map((p) => (p.id === 'Ann' ? { ...p, profileId: 'p-gus' } : p)) }
    const changed = cache.summaries([{ key: 'g1', game: relinked }])[0]
    expect(changed).not.toBe(first[0])
    expect(changed.players.some((p) => p.profileId === 'p-gus')).toBe(true)
    // Games no longer passed in are forgotten.
    expect(cache.size).toBe(1)
  })
})

describe('words', () => {
  it('rates show the count, so 1 for 1 doesn’t look like a superstar', () => {
    expect(rateText({ wins: 8, of: 13 })).toBe('62% (8 of 13)')
    expect(rateText({ wins: 1, of: 1 })).toBe('100% (1 of 1)')
    expect(rateText({ wins: 0, of: 0 })).toBe('none yet')
  })

  it('a hand from the player’s side', () => {
    const base = { gameKey: 'g', date: '2026-03-10', handNumber: 1, profileId: 'p', points: 0, multiplier: 1 }
    expect(handRecordText({ ...base, role: 'alone', result: 'trickless', bump: false, multiplier: 2 })).toBe(
      'Picked alone · won, Trickless · x2',
    )
    expect(handRecordText({ ...base, role: 'picker', result: 'normal', bump: true })).toBe('Picked · bumped')
    expect(handRecordText({ ...base, role: 'partner', result: 'noSchneider', bump: false })).toBe('Partner · won, No Schneider')
    expect(handRecordText({ ...base, role: 'defender', result: 'noSchneider', bump: true, multiplier: 3 })).toBe(
      'Defender · bumped the picker, No Schneider · x3',
    )
    expect(handRecordText({ ...base, role: 'defender', result: 'normal', bump: false })).toBe('Defender · picker won')
  })
})
