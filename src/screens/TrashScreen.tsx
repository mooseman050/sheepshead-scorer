// Trash (SPEC 5.7): past games that were deleted. They stay here for 30
// days, out of history, stats and "Who owes what", and can be restored.
// After 30 days they're deleted for good.
import type { Profile } from '../engine'
import type { PastGame } from '../group/types'
import { TRASH_DAYS } from '../group/session'
import { newestFirst, PastGameLine } from './PastGamesScreen'

const DAY_MS = 24 * 60 * 60 * 1000

/** "Deleted for good in 12 days" (at least 1 day, while it's still here). */
export function daysLeftText(deletedAt: number, now: number): string {
  const days = Math.max(1, Math.ceil((deletedAt + TRASH_DAYS * DAY_MS - now) / DAY_MS))
  return `Deleted for good in ${days} day${days === 1 ? '' : 's'}`
}

interface Props {
  past: PastGame[] | null
  roster: Profile[]
  onRestore: (pastId: string) => void
  onDone: () => void
  now?: number
}

export function TrashScreen({ past, roster, onRestore, onDone, now = Date.now() }: Props) {
  const trashed = newestFirst((past ?? []).filter((p) => p.deletedAt != null))
  return (
    <main className="screen">
      <h1>Trash</h1>
      <p className="muted small-print">
        Deleted past games stay here for {TRASH_DAYS} days, then they’re deleted for good. They don’t count in stats or “Who owes
        what”. Anyone in the group can restore one.
      </p>
      {trashed.length === 0 && <p className="muted center">The Trash is empty.</p>}
      <ul className="past-list">
        {trashed.map((p) => (
          <li key={p.id} className="trash-item">
            <div className="past-item">
              <PastGameLine past={p} roster={roster} />
              <span className="muted small">{daysLeftText(p.deletedAt!, now)}</span>
            </div>
            <button type="button" className="button" onClick={() => onRestore(p.id)}>
              Restore
            </button>
          </li>
        ))}
      </ul>
      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </footer>
    </main>
  )
}
