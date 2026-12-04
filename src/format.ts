// Display helpers (no game rules here).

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
