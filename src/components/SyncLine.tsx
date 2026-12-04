// One line saying whether this phone is in step with the group (SPEC 5.13).
import type { SyncStatus } from '../group/types'

const TEXT: Record<SyncStatus, string> = {
  synced: 'Live: in step with the group',
  pending: 'Offline: changes are saved on this phone and will sync when you’re back online',
  offline: 'Offline: showing the last copy on this phone',
}

export function SyncLine({ sync }: { sync: SyncStatus }) {
  return (
    <p className={`sync-line ${sync}`} role="status">
      <span className="sync-dot" aria-hidden="true" />
      {TEXT[sync]}
    </p>
  )
}
