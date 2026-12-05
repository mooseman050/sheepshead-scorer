// Lifetime stats (SPEC 5.16, Phase 6e): the Stats tab on Past Games, and
// one player's own page. All the math is in the engine (engine/stats.ts);
// these only show it.
import { useMemo, useRef, type ReactNode } from 'react'
import {
  buildStats,
  handRecordText,
  rankBy,
  rankByRate,
  rateText,
  StatsCache,
  type DealtSuffered,
  type HandRecord,
  type LifetimeStats,
  type NightRecord,
  type PlayerStats,
  type Profile,
  type Rate,
  type StatsPeriod,
} from '../engine'
import { formatChange, formatDateWithYear, formatScoreChange } from '../format'
import type { PastGame } from '../group/types'

/** "All time" or "This year". */
export type StatsFilter = 'all' | 'year'

/** The year "This year" means (this phone's clock). */
export const thisYear = () => new Date().getFullYear()

export function filterPeriod(filter: StatsFilter): StatsPeriod {
  return filter === 'all' ? 'all' : thisYear()
}

/**
 * The stats for the group's past games (not in the Trash). Each game's
 * summary is worked out once and kept, so opening Stats doesn't read every
 * hand again, and costs no database reads: the past games are already on
 * the phone for Past Games and "Who owes what".
 */
export function useLifetimeStats(past: PastGame[] | null, roster: Profile[], filter: StatsFilter): LifetimeStats | null {
  const cache = useRef<StatsCache | null>(null)
  cache.current ??= new StatsCache()
  const summaries = useMemo(
    () => (past ? cache.current!.summaries(past.filter((p) => p.deletedAt == null).map((p) => ({ key: p.id, game: p.game }))) : null),
    [past],
  )
  return useMemo(() => (summaries ? buildStats(summaries, roster, filterPeriod(filter)) : null), [summaries, roster, filter])
}

/** "+22 (+$5.50)": points with dollars next to them. */
export function pointsWithMoney(points: number): string {
  return `${formatChange(points)} (${formatScoreChange(points, 'money')})`
}

const tone = (points: number) => (points > 0 ? 'up' : points < 0 ? 'down' : '')
const times = (n: number) => `${n} time${n === 1 ? '' : 's'}`
const dealtSuffered = (d: DealtSuffered) => `dealt ${d.dealt} · suffered ${d.suffered}`
const handWhen = (h: HandRecord) => `${formatDateWithYear(h.date)}, hand ${h.handNumber}`

export function PeriodTabs({ filter, onFilter }: { filter: StatsFilter; onFilter: (f: StatsFilter) => void }) {
  return (
    <div className="tabs stats-period" role="tablist" aria-label="Which games">
      <button type="button" role="tab" aria-selected={filter === 'all'} className={`tab${filter === 'all' ? ' on' : ''}`} onClick={() => onFilter('all')}>
        All time
      </button>
      <button type="button" role="tab" aria-selected={filter === 'year'} className={`tab${filter === 'year' ? ' on' : ''}`} onClick={() => onFilter('year')}>
        This year ({thisYear()})
      </button>
    </div>
  )
}

interface RowProps {
  profile: Profile
  value: string
  tone?: string
  detail?: string
  onPlayer: (profileId: string) => void
}

function Row({ profile, value, tone: t = '', detail, onPlayer }: RowProps) {
  return (
    <li>
      <button type="button" className="stats-row" onClick={() => onPlayer(profile.id)}>
        <span className="stats-name">{profile.name}</span>
        <span className={`stats-value ${t}`}>{value}</span>
        {detail && <small className="stats-detail">{detail}</small>}
      </button>
    </li>
  )
}

function Board({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const empty = Array.isArray(children) && children.length === 0
  return (
    <section className="card stats-board" aria-label={title}>
      <h2>{title}</h2>
      {note && <p className="muted small-print">{note}</p>}
      {empty ? <p className="muted stats-none">Nothing yet.</p> : <ol className="stats-list">{children}</ol>}
    </section>
  )
}

interface ViewProps {
  stats: LifetimeStats | null
  filter: StatsFilter
  onFilter: (f: StatsFilter) => void
  onPlayer: (profileId: string) => void
}

/** The Stats tab: leaderboards and records. */
export function StatsView({ stats, filter, onFilter, onPlayer }: ViewProps) {
  if (!stats) return <p className="muted center">Loading…</p>
  const profileOf = new Map(stats.players.map((p) => [p.profile.id, p.profile]))
  const handRow = (h: HandRecord) => {
    const profile = profileOf.get(h.profileId)
    if (!profile) return null
    return (
      <Row
        key={`${h.gameKey}-${h.handNumber}-${h.profileId}`}
        profile={profile}
        value={pointsWithMoney(h.points)}
        tone={tone(h.points)}
        detail={`${handWhen(h)} · ${handRecordText(h)}`}
        onPlayer={onPlayer}
      />
    )
  }
  const nightRow = (n: NightRecord) => {
    const profile = profileOf.get(n.profileId)
    if (!profile) return null
    return (
      <Row
        key={`${n.gameKey}-${n.profileId}`}
        profile={profile}
        value={pointsWithMoney(n.points)}
        tone={tone(n.points)}
        detail={formatDateWithYear(n.date)}
        onPlayer={onPlayer}
      />
    )
  }
  const countRows = (value: (p: PlayerStats) => number, detail: (p: PlayerStats) => string) =>
    rankBy(stats.players, value).map((p) => (
      <Row key={p.profile.id} profile={p.profile} value={String(value(p))} detail={detail(p)} onPlayer={onPlayer} />
    ))
  const rateRows = (rate: (p: PlayerStats) => Rate) =>
    rankByRate(stats.players, rate).map((p) => (
      <Row key={p.profile.id} profile={p.profile} value={rateText(rate(p))} onPlayer={onPlayer} />
    ))
  const games = stats.games

  return (
    <>
      <PeriodTabs filter={filter} onFilter={onFilter} />
      {games === 0 ? (
        <p className="muted center">
          {filter === 'all' ? 'No finished games yet. Stats show here after End game.' : `No finished games in ${thisYear()} yet.`}
        </p>
      ) : (
        <>
          <p className="muted small-print">
            From {games} finished game{games === 1 ? '' : 's'}. Roster players only: guests, payments and the game in progress
            aren’t counted. Tap a name for their own page.
          </p>
          <Board title="Total score" note="Every hand of every game, doublers included.">
            {stats.players.map((p) => (
              <Row
                key={p.profile.id}
                profile={p.profile}
                value={pointsWithMoney(p.points)}
                tone={tone(p.points)}
                detail={`${p.hands} hand${p.hands === 1 ? '' : 's'} in ${p.games} game${p.games === 1 ? '' : 's'}`}
                onPlayer={onPlayer}
              />
            ))}
          </Board>
          <Board title="Biggest winning hands">{stats.topWinningHands.map(handRow)}</Board>
          <Board title="Biggest losing hands">{stats.topLosingHands.map(handRow)}</Board>
          <Board title="Biggest winning nights">{stats.topWinningNights.map(nightRow)}</Board>
          <Board title="Biggest losing nights">{stats.topLosingNights.map(nightRow)}</Board>
          <Board title="Best and worst night" note="Each player’s highest and lowest game total.">
            {rankBy(stats.players, (p) => p.bestNight?.points ?? 0).map((p) => (
              <Row
                key={p.profile.id}
                profile={p.profile}
                value={p.bestNight ? formatChange(p.bestNight.points) : '—'}
                tone={tone(p.bestNight?.points ?? 0)}
                detail={
                  p.bestNight && p.worstNight
                    ? `Best ${pointsWithMoney(p.bestNight.points)} on ${formatDateWithYear(p.bestNight.date)} · worst ${pointsWithMoney(p.worstNight.points)} on ${formatDateWithYear(p.worstNight.date)}`
                    : undefined
                }
                onPlayer={onPlayer}
              />
            ))}
          </Board>
          <Board title="Most times picked">{countRows((p) => p.picks.of, (p) => (p.picks.of ? `won ${rateText(p.picks)}` : ''))}</Board>
          <Board title="Picking win rate" note="How often the picker’s team won when they picked (going alone included).">
            {rateRows((p) => p.picks)}
          </Board>
          <Board title="Most times partner">{countRows((p) => p.partner.of, (p) => (p.partner.of ? `won ${rateText(p.partner)}` : ''))}</Board>
          <Board title="Partner win rate" note="How often the team won when they were partner.">
            {rateRows((p) => p.partner)}
          </Board>
          <Board title="Going alone" note="Times they picked with no partner, and how often they won.">
            {rankBy(
              stats.players.filter((p) => p.alone.of > 0),
              (p) => p.alone.of,
            ).map((p) => (
              <Row key={p.profile.id} profile={p.profile} value={times(p.alone.of)} detail={`won ${rateText(p.alone)}`} onPlayer={onPlayer} />
            ))}
          </Board>
          <Board title="Most times bumped" note="On the picker’s team when it was bumped.">
            {countRows(
              (p) => p.bumped.total,
              (p) => `${p.bumped.picker} as picker, ${p.bumped.partner} as partner`,
            )}
          </Board>
          <Board title="Hands played" note="Sitting out doesn’t count.">
            {countRows((p) => p.hands, (p) => `in ${p.games} game${p.games === 1 ? '' : 's'}`)}
          </Board>
          <Board title="Trickless" note="Dealt: their team took every trick. Suffered: their team took none.">
            {countRows((p) => p.trickless.dealt, (p) => dealtSuffered(p.trickless))}
          </Board>
          <Board title="No Schneider" note="Dealt: their team held the other side to 30 or fewer. Suffered: it was done to their team.">
            {countRows((p) => p.noSchneider.dealt, (p) => dealtSuffered(p.noSchneider))}
          </Board>
        </>
      )}
    </>
  )
}

interface PlayerProps {
  profile: Profile | null
  stats: LifetimeStats | null
  filter: StatsFilter
  onFilter: (f: StatsFilter) => void
  onDone: () => void
}

function Line({ label, value, detail, tone: t = '' }: { label: string; value: string; detail?: string; tone?: string }) {
  return (
    <div className="stats-line">
      <dt>{label}</dt>
      <dd className={t}>
        {value}
        {detail && <small className="stats-detail">{detail}</small>}
      </dd>
    </div>
  )
}

/** One player's own page: all their numbers. */
export function PlayerStatsScreen({ profile, stats, filter, onFilter, onDone }: PlayerProps) {
  const mine = profile && stats ? (stats.players.find((p) => p.profile.id === profile.id) ?? null) : null
  return (
    <main className="screen">
      <h1>
        {profile?.name ?? 'Player'} {profile && <span className="muted stats-nick">({profile.nickname})</span>}
      </h1>
      <PeriodTabs filter={filter} onFilter={onFilter} />
      {!stats && <p className="muted center">Loading…</p>}
      {stats && !mine && (
        <p className="muted center">{filter === 'all' ? 'No hands in finished games yet.' : `No hands in ${thisYear()} yet.`}</p>
      )}
      {mine && (
        <dl className="card stats-player">
          <Line label="Total score" value={pointsWithMoney(mine.points)} tone={tone(mine.points)} />
          <Line label="Games played" value={String(mine.games)} />
          <Line label="Hands played" value={String(mine.hands)} detail="Sitting out doesn’t count." />
          {mine.bestNight && (
            <Line label="Best night" value={pointsWithMoney(mine.bestNight.points)} tone={tone(mine.bestNight.points)} detail={formatDateWithYear(mine.bestNight.date)} />
          )}
          {mine.worstNight && (
            <Line label="Worst night" value={pointsWithMoney(mine.worstNight.points)} tone={tone(mine.worstNight.points)} detail={formatDateWithYear(mine.worstNight.date)} />
          )}
          <Line
            label="Biggest winning hand"
            value={mine.bestHand ? pointsWithMoney(mine.bestHand.points) : '—'}
            tone="up"
            detail={mine.bestHand ? `${handWhen(mine.bestHand)} · ${handRecordText(mine.bestHand)}` : undefined}
          />
          <Line
            label="Biggest losing hand"
            value={mine.worstHand ? pointsWithMoney(mine.worstHand.points) : '—'}
            tone="down"
            detail={mine.worstHand ? `${handWhen(mine.worstHand)} · ${handRecordText(mine.worstHand)}` : undefined}
          />
          <Line label="Picked" value={times(mine.picks.of)} detail={mine.picks.of ? `Won ${rateText(mine.picks)}` : undefined} />
          <Line label="Partner" value={times(mine.partner.of)} detail={mine.partner.of ? `Won ${rateText(mine.partner)}` : undefined} />
          <Line label="Went alone" value={times(mine.alone.of)} detail={mine.alone.of ? `Won ${rateText(mine.alone)}` : undefined} />
          <Line
            label="Bumped"
            value={times(mine.bumped.total)}
            detail={`${mine.bumped.picker} as picker, ${mine.bumped.partner} as partner`}
          />
          <Line label="Trickless" value={dealtSuffered(mine.trickless)} />
          <Line label="No Schneider" value={dealtSuffered(mine.noSchneider)} />
        </dl>
      )}
      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Back
        </button>
      </footer>
    </main>
  )
}
