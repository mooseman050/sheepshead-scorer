// Roster (SPEC 5.11): the group's player profiles. Add, edit, archive.
// Anyone in the group can change it, not just the scorer.
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ProfileForm } from '../components/ProfileForm'
import { addGuestToRoster, guestProfiles, sortedRoster, type Profile } from '../engine'

interface Props {
  roster: Profile[]
  /** IDs of profiles that played in a game (they can be archived, never deleted), or null while loading. */
  played: Set<string> | null
  onSave: (profile: Profile) => void
  onDelete: (profileId: string) => void
  onDone: () => void
}

export function RosterScreen({ roster, played, onSave, onDelete, onDone }: Props) {
  const [editingId, setEditingId] = useState<string | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Profile | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [showGuests, setShowGuests] = useState(false)
  /** The form was opened with "+ Venmo": start in the Venmo box. */
  const [focusVenmo, setFocusVenmo] = useState(false)
  const guests = guestProfiles(roster)
  const sorted = sortedRoster(roster)
  const active = sorted.filter((p) => !p.archived)
  const archived = sorted.filter((p) => p.archived)

  const row = (p: Profile) => (
    <li key={p.id} className={`roster-row${p.archived ? ' archived' : ''}`}>
      <div className="roster-main">
        <span className="nick small">{p.nickname}</span>
        <span className="roster-name">
          {p.name}
          {p.venmo && <small className="muted"> · @{p.venmo}</small>}
        </span>
        {!p.venmo && !p.archived && editingId !== p.id && (
          <button
            type="button"
            className="button small-button"
            aria-label={`Add ${p.name}’s Venmo username`}
            onClick={() => {
              setFocusVenmo(true)
              setEditingId(p.id)
            }}
          >
            + Venmo
          </button>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label={`Edit ${p.name}`}
          onClick={() => {
            setFocusVenmo(false)
            setEditingId(editingId === p.id ? null : p.id)
          }}
        >
          ✎
        </button>
      </div>
      {editingId === p.id && (
        <>
          <ProfileForm
            profile={p}
            roster={roster}
            focusVenmo={focusVenmo}
            onSave={(edited) => {
              onSave(edited)
              setEditingId(null)
            }}
            onCancel={() => setEditingId(null)}
          />
          <div className="form-buttons roster-actions">
            <button
              type="button"
              className="button"
              onClick={() => {
                onSave({ ...p, archived: !p.archived })
                setEditingId(null)
              }}
            >
              {p.archived ? 'Unarchive' : 'Archive'}
            </button>
            {played && !played.has(p.id) && (
              <button type="button" className="button danger" onClick={() => setDeleting(p)}>
                Delete
              </button>
            )}
          </div>
          <p className="muted small-print">
            {played?.has(p.id)
              ? 'Archiving hides them from the player lists but keeps their games and stats. Someone who has played can’t be deleted.'
              : 'Archiving hides them from the player lists. They haven’t played a game yet, so they can also be deleted.'}
          </p>
        </>
      )}
    </li>
  )

  return (
    <main className="screen">
      <h1>Roster</h1>
      <p className="muted">
        The group’s players. Renaming someone renames them everywhere, past games included. Anyone in the group can change it.
      </p>

      {editingId === 'new' ? (
        <section className="card">
          <h2>New player</h2>
          <ProfileForm
            roster={roster}
            onSave={(profile) => {
              onSave(profile)
              setEditingId(null)
            }}
            onCancel={() => setEditingId(null)}
          />
        </section>
      ) : (
        <button type="button" className="button new-player" onClick={() => setEditingId('new')}>
          + New player
        </button>
      )}

      {active.length === 0 && <p className="muted center">Nobody in the roster yet.</p>}
      <ul className="roster-list">{active.map(row)}</ul>

      {archived.length > 0 && (
        <section>
          <button type="button" className="button link" onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
          </button>
          {showArchived && <ul className="roster-list">{archived.map(row)}</ul>}
        </section>
      )}

      {guests.length > 0 && (
        <section>
          <button type="button" className="button link" onClick={() => setShowGuests((s) => !s)}>
            {showGuests ? 'Hide' : 'Show'} guests ({guests.length})
          </button>
          {showGuests && (
            <>
              <p className="muted small-print">
                Guests played one game. Add one to the roster to offer them for future games; their history stays.
              </p>
              <ul className="roster-list">
                {guests.map((p) => (
                  <li key={p.id} className="roster-row">
                    <div className="roster-main">
                      <span className="nick small">{p.nickname}</span>
                      <span className="roster-name">{p.name}</span>
                      <button type="button" className="button" onClick={() => onSave(addGuestToRoster(p))}>
                        Add to roster
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </footer>

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          message={`${deleting.name} is removed from the roster. They haven’t played in any game, so no history is lost.`}
          confirmLabel="Delete"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            onDelete(deleting.id)
            setDeleting(null)
            setEditingId(null)
          }}
        />
      )}
    </main>
  )
}
