// Display helpers (no game rules here).
import { formatMoney } from './engine'

/** A number with a real minus sign: -3 → "−3". */
export function formatPoints(n: number): string {
  return n < 0 ? `−${-n}` : `${n}`
}

/** "2026-12-04" → "Fri, Dec 4". */
export function formatDate(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(d.getTime())) return isoDate
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** "2026-12-04" → "Dec 4, 2026" (for lists that span years, like Stats). */
export function formatDateWithYear(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(d.getTime())) return isoDate
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Today's date on this phone, as "2026-12-04". */
export function todayISO(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** A change in points with its sign: 2 → "+2", -3 → "−3", 0 → "0". */
export function formatChange(n: number): string {
  return n > 0 ? `+${n}` : formatPoints(n)
}

/** How the score view shows numbers: points, or dollars at $0.25 a point (SPEC 3.8). */
export type ScoreUnit = 'points' | 'money'

/** A score in the chosen unit: 7 → "7" or "$1.75"; −2 → "−2" or "−$0.50". */
export function formatScore(points: number, unit: ScoreUnit): string {
  return unit === 'money' ? formatMoney(points) : formatPoints(points)
}

/** A change in the chosen unit, with its sign: +8 or +$2.00. */
export function formatScoreChange(points: number, unit: ScoreUnit): string {
  if (unit === 'points') return formatChange(points)
  return points > 0 ? `+${formatMoney(points)}` : formatMoney(points)
}

/**
 * How long ago something happened, counted in calendar days on this phone:
 * "today", "yesterday", "3 days ago". Null → "Never".
 */
export function formatDaysAgo(time: string | null, now: Date): string {
  if (!time) return 'Never'
  const then = new Date(time)
  if (Number.isNaN(then.getTime())) return 'Never'
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000
  const days = day(now) - day(then)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}
