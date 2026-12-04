// Group settings (SPEC 5.13): name, invite, which group this phone is in, and switching groups.
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { GroupBadge } from '../components/GroupBadge'
import { InstallSteps } from '../components/InstallSteps'
import { InviteCard } from '../components/InviteCard'
import { SyncLine } from '../components/SyncLine'
import { formatCode } from '../group/code'
import { isApple, isInstalledApp } from '../group/device'
import { ScorerPickerDialog } from '../components/ScorerDialogs'
import type { Profile } from '../engine'
import type { SyncStatus } from '../group/types'
import type { NewInviteResult } from '../group/session'
import type { Membership } from '../storage'
import { MAX_GROUP_NAME } from './WelcomeScreen'

interface Props {
  group: Membership
  sync: SyncStatus
  /** The group's current invite code (its ID until someone made a new link). */
  inviteCode?: string
  /** "Make a new invite link" (SPEC 5.13). */
  onNewInvite?: () => Promise<NewInviteResult>
  /** The name of whoever scores on this phone (SPEC 5.14), or null if never asked. */
  scorerName?: string | null
  /** Their roster profile, if chosen. */
  scorerProfileId?: string | null
  roster?: Profile[]
  /** Profile IDs of the game in progress's players (offered first in "Who's scoring"). */
  gamePlayers?: (string | undefined)[]
  onScorerProfile?: (profileId: string) => void
  onCreateProfile?: (profile: Profile) => void
  onRename: (name: string) => void
  /** The group's "Bump celebration" switch (SPEC 5.8): on or off for every phone. */
  celebrationOn?: boolean
  onCelebrationOn?: (on: boolean) => void
  onLeaveGroup: () => void
  onDone: () => void
}

export function GroupSettingsScreen({
  group,
  sync,
  inviteCode = group.id,
  onNewInvite,
  scorerName = null,
  scorerProfileId = null,
  roster = [],
  gamePlayers = [],
  onScorerProfile = () => {},
  onCreateProfile = () => {},
  onRename,
  celebrationOn = true,
  onCelebrationOn = () => {},
  onLeaveGroup,
  onDone,
}: Props) {
  const [name, setName] = useState(group.name)
  const [picking, setPicking] = useState(false)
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
          <p className="grow scorer-now">{scorerName ?? <span className="muted">Not set yet</span>}</p>
          <button type="button" className="button" onClick={() => setPicking(true)}>
            Change
          </button>
        </div>
        <p className="muted small-print">
          Shown to the other phones while this phone is scoring, e.g. “{scorerName || 'Mike'} is scoring”.
        </p>
      </section>

      <section className="card" aria-labelledby="bump-switch-title">
        <h2 id="bump-switch-title">Bump celebration</h2>
        <label className="check-row">
          <input type="checkbox" checked={celebrationOn} onChange={(e) => onCelebrationOn(e.target.checked)} />
          <span>
            <b>Bump celebration {celebrationOn ? 'on' : 'off'}</b>
            <small>
              For the whole group: when a bumped hand is scored, every phone with the game open flashes and plays a
              phrase or clip. Each phone’s own volume and mute are in Settings.
            </small>
          </span>
        </label>
      </section>

      <InviteCard code={inviteCode} groupName={group.name} onNewInvite={onNewInvite} />

      {!installed && (
        <section className="card" aria-labelledby="install-title">
          <h2 id="install-title">Put it on your home screen</h2>
          <InstallSteps code={inviteCode} apple={isApple()} />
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

      {picking && (
        <ScorerPickerDialog
          roster={roster}
          current={scorerProfileId}
          first={gamePlayers}
          onPick={(id) => {
            onScorerProfile(id)
            setPicking(false)
          }}
          onCreate={onCreateProfile}
          onCancel={() => setPicking(false)}
        />
      )}

      {leaving && (
        <ConfirmDialog
          title="Leave this group on this phone?"
          message={`The group’s games aren’t deleted, and other phones aren’t affected. To come back, use the invite link or code ${formatCode(inviteCode)}. If you didn’t save it, someone in the group can send it to you.`}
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
