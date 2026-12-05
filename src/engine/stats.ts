// Lifetime stats (SPEC 5.16, Phase 6e). Plain functions, no screens.
//
// Two steps:
// 1. gameStats(): one past game → a small summary of each player's numbers
//    in that game (hands played, picks, wins, bumps, their biggest hands …).
//    It reads the game's hands once. StatsCache keeps these summaries, so a
//    game is only read again if it changes.
// 2. buildStats(): adds the summaries up into the leaderboards and each
//    player's page, for "All time" or one year.
//
// What counts: hands only (payments are settling up, not playing), with the
// multiplier included. Only roster players (guests are left out, by the
// roster as it is now, so a guest added to the roster counts at once).
// The caller passes past games not in the Trash; the game in progress and
// the Practice group (a separate group) are never passed in.
import { scoreHand } from './scoring'
import type { Profile, ProfileId } from './profiles'
import type { Game, HandEntry, HandResult } from './types'

/** How many records the "top" lists keep. */
export const TOP_COUNT = 5

/** A player's part in a hand, for stats: going alone is its own kind of pick. */
export type StatsRole = 'picker' | 'alone' | 'partner' | 'defender'

/** One player's points in one hand (for "largest single hands"). */
export interface HandRecord {
  /** Which past game (its ID). */
  gameKey: string
  /** The game's date, e.g. "2026-12-04". */
  date: string
  handNumber: number
  profileId: ProfileId
  /** Points won (+) or lost (−) in this hand, multiplier included. */
  points: number
  role: StatsRole
  result: HandResult
  bump: boolean
  multiplier: number
}

/** One player's total for one game (for "largest nights"). */
export interface NightRecord {
  gameKey: string
  date: string
  profileId: ProfileId
  /** Hands only: payments don't count. */
  points: number
}

/** Trickless or No Schneider: done by their team to the other side, or done to their team. */
export interface DealtSuffered {
  dealt: number
  suffered: number
}

/** The counts that add up across games. */
interface Counts {
  /** Hands played (sitting out doesn't count). */
  hands: number
  /** Points from hands, multiplier included. */
  points: number
  /** Times picked (going alone included) and how many of those the picker's team won. */
  picks: number
  pickWins: number
  partners: number
  partnerWins: number
  alone: number
  aloneWins: number
  /** Bumped as the picker (alone included) and as the partner. */
  bumpedPicker: number
  bumpedPartner: number
  trickless: DealtSuffered
  noSchneider: DealtSuffered
}

/** One player's numbers in one game. */
export interface PlayerGameStats extends Counts {
  profileId: ProfileId
  /** Their biggest winning hands in this game, biggest first (up to 5). */
  topWins: HandRecord[]
  /** Their biggest losing hands in this game, biggest loss first (up to 5). */
  topLosses: HandRecord[]
}

/** The small per-game summary that the stats are built from. */
export interface GameStatsSummary {
  gameKey: string
  date: string
  /** Players who played at least one hand and have a roster profile. */
  players: PlayerGameStats[]
}

function emptyCounts(): Counts {
  return {
    hands: 0,
    points: 0,
    picks: 0,
    pickWins: 0,
    partners: 0,
    partnerWins: 0,
    alone: 0,
    aloneWins: 0,
    bumpedPicker: 0,
    bumpedPartner: 0,
    trickless: { dealt: 0, suffered: 0 },
    noSchneider: { dealt: 0, suffered: 0 },
  }
}

function addCounts(into: Counts, from: Counts) {
  into.hands += from.hands
  into.points += from.points
  into.picks += from.picks
  into.pickWins += from.pickWins
  into.partners += from.partners
  into.partnerWins += from.partnerWins
  into.alone += from.alone
  into.aloneWins += from.aloneWins
  into.bumpedPicker += from.bumpedPicker
  into.bumpedPartner += from.bumpedPartner
  into.trickless.dealt += from.trickless.dealt
  into.trickless.suffered += from.trickless.suffered
  into.noSchneider.dealt += from.noSchneider.dealt
  into.noSchneider.suffered += from.noSchneider.suffered
}

type Ranked = { points: number; date: string; handNumber?: number; profileId: string }

/** Bigger first; for a tie, the earlier game, then the earlier hand (then a fixed order). */
function byBiggest(a: Ranked, b: Ranked): number {
  return (
    Math.abs(b.points) - Math.abs(a.points) ||
    a.date.localeCompare(b.date) ||
    (a.handNumber ?? 0) - (b.handNumber ?? 0) ||
    a.profileId.localeCompare(b.profileId)
  )
}

/** The biggest `count` records, biggest first. */
function top<T extends Ranked>(list: T[], count = TOP_COUNT): T[] {
  return [...list].sort(byBiggest).slice(0, count)
}

/**
 * One past game's per-player summary. `gameKey` is the past game's ID.
 * Players without a roster profile (games from before profiles) are left
 * out; guests are kept here and left out by buildStats, so adding a guest
 * to the roster doesn't need the game read again.
 */
export function gameStats(gameKey: string, game: Game): GameStatsSummary {
  const profileOf = new Map(game.players.map((p) => [p.id, p.profileId]))
  const byProfile = new Map<ProfileId, { counts: Counts; wins: HandRecord[]; losses: HandRecord[] }>()
  const entry = (profileId: ProfileId) => {
    let e = byProfile.get(profileId)
    if (!e) {
      e = { counts: emptyCounts(), wins: [], losses: [] }
      byProfile.set(profileId, e)
    }
    return e
  }

  for (const hand of game.entries) {
    if (hand.kind !== 'hand') continue
    const changes = scoreHand(hand)
    const alone = !Object.values(hand.roles).includes('partner')
    for (const [playerId, role] of Object.entries(hand.roles)) {
      if (role === 'sitting') continue
      const profileId = profileOf.get(playerId)
      if (!profileId) continue
      const points = changes[playerId] ?? 0
      const e = entry(profileId)
      countHand(e.counts, hand, role, alone, points)
      const record: HandRecord = {
        gameKey,
        date: game.date,
        handNumber: hand.handNumber,
        profileId,
        points,
        role: role === 'picker' && alone ? 'alone' : role,
        result: hand.result,
        bump: hand.bump,
        multiplier: hand.multiplier,
      }
      if (points > 0) e.wins.push(record)
      if (points < 0) e.losses.push(record)
    }
  }

  const players: PlayerGameStats[] = []
  for (const [profileId, e] of byProfile) {
    if (e.counts.hands === 0) continue
    players.push({ profileId, ...e.counts, topWins: top(e.wins), topLosses: top(e.losses) })
  }
  return { gameKey, date: game.date, players }
}

/** Adds one hand to a player's counts. */
function countHand(c: Counts, hand: HandEntry, role: 'picker' | 'partner' | 'defender', alone: boolean, points: number) {
  const won = !hand.bump // the picker's team won
  const pickerTeam = role !== 'defender'
  c.hands += 1
  c.points += points
  if (role === 'picker') {
    c.picks += 1
    if (won) c.pickWins += 1
    else c.bumpedPicker += 1
    if (alone) {
      c.alone += 1
      if (won) c.aloneWins += 1
    }
  }
  if (role === 'partner') {
    c.partners += 1
    if (won) c.partnerWins += 1
    else c.bumpedPartner += 1
  }
  // Trickless and No Schneider: whichever side won did it to the other side.
  const target = hand.result === 'trickless' ? c.trickless : hand.result === 'noSchneider' ? c.noSchneider : null
  if (target) {
    if (pickerTeam === won) target.dealt += 1
    else target.suffered += 1
  }
}

/**
 * Keeps each past game's summary, so a game's hands are read once, not
 * every time Stats opens. A game is read again only if it changes (its
 * hands or its players' profiles); past games' hands are locked, so in
 * practice that's only when its players are linked to profiles.
 */
export class StatsCache {
  private kept = new Map<string, { fingerprint: string; summary: GameStatsSummary }>()

  summaries(games: { key: string; game: Game }[]): GameStatsSummary[] {
    const seen = new Set<string>()
    const out = games.map(({ key, game }) => {
      seen.add(key)
      const fingerprint = gameFingerprint(game)
      const kept = this.kept.get(key)
      if (kept && kept.fingerprint === fingerprint) return kept.summary
      const summary = gameStats(key, game)
      this.kept.set(key, { fingerprint, summary })
      return summary
    })
    // Forget games that are gone (deleted for good).
    for (const key of this.kept.keys()) if (!seen.has(key)) this.kept.delete(key)
    return out
  }

  /** How many summaries are kept (for tests). */
  get size(): number {
    return this.kept.size
  }
}

/** What would change a game's summary: its date, its players' profiles, and its hands. */
function gameFingerprint(game: Game): string {
  const players = game.players.map((p) => `${p.id}=${p.profileId ?? ''}`).join(',')
  const hands = game.entries
    .filter((e): e is HandEntry => e.kind === 'hand')
    .map((h) => `${h.result}${h.bump ? 'B' : ''}${h.multiplier}:${Object.entries(h.roles).map(([id, r]) => id + r[0]).join('')}`)
    .join(';')
  return `${game.date}|${players}|${hands}`
}

// ---- Adding up ----

/** "won 8 of 13". */
export interface Rate {
  wins: number
  of: number
}

/** One player's lifetime (or one year's) numbers: their own Stats page. */
export interface PlayerStats {
  profile: Profile
  /** Games (nights) they played at least one hand in. */
  games: number
  hands: number
  points: number
  picks: Rate
  partner: Rate
  alone: Rate
  bumped: { picker: number; partner: number; total: number }
  trickless: DealtSuffered
  noSchneider: DealtSuffered
  /** Highest and lowest game totals (the same game if they played only one). */
  bestNight: NightRecord | null
  worstNight: NightRecord | null
  /** Their biggest winning and losing hands, or null if they never won (or lost) one. */
  bestHand: HandRecord | null
  worstHand: HandRecord | null
}

export interface LifetimeStats {
  /** How many games were counted. */
  games: number
  /** Every roster player with at least one hand, most points first. */
  players: PlayerStats[]
  topWinningHands: HandRecord[]
  topLosingHands: HandRecord[]
  topWinningNights: NightRecord[]
  topLosingNights: NightRecord[]
}

/** "All time", or one calendar year (e.g. 2026). */
export type StatsPeriod = 'all' | number

/** True if a game on `date` ("2026-12-04") is in the period. */
export function inPeriod(date: string, period: StatsPeriod): boolean {
  return period === 'all' || date.slice(0, 4) === String(period)
}

/**
 * The stats from the per-game summaries: only games in the period, and only
 * players who are in the roster and aren't guests (archived players count).
 */
export function buildStats(summaries: GameStatsSummary[], roster: Profile[], period: StatsPeriod = 'all'): LifetimeStats {
  const counted = new Map(roster.filter((p) => !p.guest).map((p) => [p.id, p]))
  const games = summaries.filter((s) => inPeriod(s.date, period))

  const perPlayer = new Map<ProfileId, { counts: Counts; games: number; nights: NightRecord[]; wins: HandRecord[]; losses: HandRecord[] }>()
  for (const game of games) {
    for (const p of game.players) {
      if (!counted.has(p.profileId)) continue
      let acc = perPlayer.get(p.profileId)
      if (!acc) {
        acc = { counts: emptyCounts(), games: 0, nights: [], wins: [], losses: [] }
        perPlayer.set(p.profileId, acc)
      }
      addCounts(acc.counts, p)
      acc.games += 1
      acc.nights.push({ gameKey: game.gameKey, date: game.date, profileId: p.profileId, points: p.points })
      acc.wins.push(...p.topWins)
      acc.losses.push(...p.topLosses)
    }
  }

  const players: PlayerStats[] = []
  const allNights: NightRecord[] = []
  const allWins: HandRecord[] = []
  const allLosses: HandRecord[] = []
  for (const [profileId, acc] of perPlayer) {
    const c = acc.counts
    // Best night: highest total; ties go to the earlier game.
    const byPoints = [...acc.nights].sort((a, b) => b.points - a.points || a.date.localeCompare(b.date))
    const byLowest = [...acc.nights].sort((a, b) => a.points - b.points || a.date.localeCompare(b.date))
    players.push({
      profile: counted.get(profileId)!,
      games: acc.games,
      hands: c.hands,
      points: c.points,
      picks: { wins: c.pickWins, of: c.picks },
      partner: { wins: c.partnerWins, of: c.partners },
      alone: { wins: c.aloneWins, of: c.alone },
      bumped: { picker: c.bumpedPicker, partner: c.bumpedPartner, total: c.bumpedPicker + c.bumpedPartner },
      trickless: { ...c.trickless },
      noSchneider: { ...c.noSchneider },
      bestNight: byPoints[0] ?? null,
      worstNight: byLowest[0] ?? null,
      bestHand: top(acc.wins, 1)[0] ?? null,
      worstHand: top(acc.losses, 1)[0] ?? null,
    })
    allNights.push(...acc.nights)
    allWins.push(...acc.wins)
    allLosses.push(...acc.losses)
  }

  return {
    games: games.length,
    players: rankBy(players, (p) => p.points),
    topWinningHands: top(allWins),
    topLosingHands: top(allLosses),
    topWinningNights: top(allNights.filter((n) => n.points > 0)),
    topLosingNights: top(allNights.filter((n) => n.points < 0)),
  }
}

/** Players, highest `value` first; ties in name order. */
export function rankBy(players: PlayerStats[], value: (p: PlayerStats) => number): PlayerStats[] {
  return [...players].sort((a, b) => value(b) - value(a) || a.profile.name.localeCompare(b.profile.name))
}

/** The fraction won (0 when there's nothing to count). */
export function rateValue(rate: Rate): number {
  return rate.of === 0 ? 0 : rate.wins / rate.of
}

/**
 * Players by a win rate: highest first; for the same rate, more tries first
 * (8 of 10 above 4 of 5), then name. Players who never tried are left out.
 */
export function rankByRate(players: PlayerStats[], rate: (p: PlayerStats) => Rate): PlayerStats[] {
  return players
    .filter((p) => rate(p).of > 0)
    .sort(
      (a, b) =>
        rateValue(rate(b)) - rateValue(rate(a)) || rate(b).of - rate(a).of || a.profile.name.localeCompare(b.profile.name),
    )
}

/** "62% (8 of 13)"; "none yet" when there's nothing to count. */
export function rateText(rate: Rate): string {
  if (rate.of === 0) return 'none yet'
  return `${Math.round((100 * rate.wins) / rate.of)}% (${rate.wins} of ${rate.of})`
}

const RESULT_TEXT: Record<HandResult, string> = { normal: '', noSchneider: ', No Schneider', trickless: ', Trickless' }

/**
 * A hand in words, from the player's side, e.g. "Picked alone · won,
 * Trickless · x2" or "Defender · bumped the picker, No Schneider".
 */
export function handRecordText(record: HandRecord): string {
  const result = RESULT_TEXT[record.result]
  let text: string
  switch (record.role) {
    case 'picker':
      text = `Picked · ${record.bump ? 'bumped' : 'won'}${result}`
      break
    case 'alone':
      text = `Picked alone · ${record.bump ? 'bumped' : 'won'}${result}`
      break
    case 'partner':
      text = `Partner · ${record.bump ? 'bumped' : 'won'}${result}`
      break
    default:
      text = `Defender · ${record.bump ? 'bumped the picker' : 'picker won'}${result}`
  }
  return record.multiplier > 1 ? `${text} · x${record.multiplier}` : text
}
