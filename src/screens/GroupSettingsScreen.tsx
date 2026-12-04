// Group settings (SPEC 5.13): name, invite, which group this phone is in, and switching groups.
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { GroupBadge } from '../components/GroupBadge'
import { InstallSteps } from '../components/InstallSteps'
import { InviteCard } from '../components/InviteCard'
import { SyncLine } from '../components/SyncLine'
import { formatCode } from '../group/code'
import { isApple, isInstalledApp } from '../group/device'
import { cleanScorerName, SCORER_NAME_MAX } from '../group/scorer'
import type { SyncStatus } from '../group/types'
import type { Membership } from '../storage'
import { MAX_GROUP_NAME } from './WelcomeScreen'

interface Props {
  group: Membership
  sync: SyncStatus
  /** The name of whoever scores on this phone (SPEC 5.14), or null if never asked. */
  scorerName?: string | null
  onScorerName?: (name: string) => void
  onRename: (name: string) => void
  onLeaveGroup: () => void
  onDone: () => void
}

export function GroupSettingsScreen({
  group,
  sync,
  scorerName = null,
  onScorerName = () => {},
  onRename,
  onLeaveGroup,
  onDone,
}: Props) {
  const [name, setName] = useState(group.name)
  const [myName, setMyName] = useState(scorerName ?? '')
  const myClean = cleanScorerName(myName)
  const [leaving, setLeaving] = useState(false)
  const trimmed = name.trim()
  const installed = isInstalledApp()

  return (
    <main className="screen group-screen">
      <h1>Group</h1>

      <section className={`card group-kind${group.practice ? ' practice' : ''}`}>
        <p className="group-kind-label">This phone is in</p>
        <p className="join-name">
          <GroupBadge name={group.name} practice={group.practice} />
        </p>
        <p className="muted">
          {group.practice
            ? 'Practice group: for testing. Its games never show up in the real group’s history or stats.'
            : 'Real group: games here count in history and stats.'}
        </p>
        <SyncLine sync={sync} />
      </section>

      <section className="card" aria-labelledby="name-title">
        <h2 id="name-title">Group name</h2>
        <div className="rename-row">
          <label className="field grow">
            <span className="visually-hidden">Group name</span>
            <input value={name} maxLength={MAX_GROUP_NAME} onChange={(e) => setName(e.target.value)} />
          </label>
          <button
            type="button"
            className="button"
            disabled={!trimmed || trimmed === group.name}
            onClick={() => onRename(trimmed)}
          >
            Save
          </button>
        </div>
      </section>

      <section className="card" aria-labelledby="scorer-name-title">
        <h2 id="scorer-name-title">Who’s scoring on this phone</h2>
        <div className="rename-row">
          <label className="field grow">
            <span className="visually-hidden">Scorer name</span>
            <input
              value={myName}
              maxLength={SCORER_NAME_MAX}
              placeholder="Not set yet"
              onChange={(e) => setMyName(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="button"
            disabled={!myClean || myClean === scorerName}
            onClick={() => onScorerName(myClean)}
          >
            Save
          </button>
        </div>
        <p className="muted small-print">
          Shown to the other phones while this phone is scoring, e.g. “{myClean || 'Mike'} is scoring”.
        </p>
      </section>

      <InviteCard groupId={group.id} groupName={group.name} />

      {!installed && (
        <section className="card" aria-labelledby="install-title">
          <h2 id="install-title">Put it on your home screen</h2>
          <InstallSteps groupId={group.id} apple={isApple()} />
        </section>
      )}

      <section className="card" aria-labelledby="switch-title">
        <h2 id="switch-title">Switch groups</h2>
        <p className="muted">
          To use a different group (for example Practice) on this phone, leave this one here. Its games stay in the
          group.
        </p>
        <button type="button" className="button danger" onClick={() => setLeaving(true)}>
          Leave this group on this phone
        </button>
      </section>

      <div className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </div>

      {leaving && (
        <ConfirmDialog
          title="Leave this group on this phone?"
          message={`The group’s games aren’t deleted, and other phones aren’t affected. To come back, use the invite link or code ${formatCode(group.id)}.`}
          confirmLabel="Leave"
          onCancel={() => setLeaving(false)}
          onConfirm={() => {
            setLeaving(false)
            onLeaveGroup()
          }}
        />
      )}
    </main>
  )
}
