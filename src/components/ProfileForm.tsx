// The full profile form (SPEC 5.11): name, nickname, optional Venmo username,
// and, for someone brand new, "Save to roster" or "Guest (this game only)".
// Used by the Roster screen and by "+ New player" everywhere (game setup,
// mid-game, "Who's scoring on this phone?").
import { useState, type FormEvent } from 'react'
import {
  checkProfile,
  cleanNickname,
  cleanVenmo,
  defaultNickname,
  makeProfile,
  NAME_MAX_LENGTH,
  NICKNAME_MAX_LENGTH,
  VENMO_MAX_LENGTH,
  type Check,
  type Profile,
} from '../engine'

interface Props {
  /** The profile being edited, or none for a new one. */
  profile?: Profile
  /** The whole group's profiles (nicknames must be unique). */
  roster: Profile[]
  onSave: (profile: Profile) => void
  onCancel: () => void
  /** Offer "Save to roster" / "Guest (this game only)" (new players added to a game). */
  allowGuest?: boolean
  /** Anything else to check, e.g. a nickname already used in the game. */
  extraCheck?: (name: string, nickname: string) => Check
  /** Put the cursor in the Venmo box (opened from "+ Add Venmo" or the payment form). */
  focusVenmo?: boolean
}

export function ProfileForm({ profile, roster, onSave, onCancel, allowGuest = false, extraCheck, focusVenmo = false }: Props) {
  const [name, setName] = useState(profile?.name ?? '')
  const [nickname, setNickname] = useState(profile?.nickname ?? '')
  const [nickTyped, setNickTyped] = useState(!!profile)
  const [venmo, setVenmo] = useState(profile?.venmo ?? '')
  const [guest, setGuest] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    const fields = { name, nickname, venmo, guest: allowGuest && guest }
    let check = checkProfile(fields, roster, profile?.id)
    if (check.ok && extraCheck) check = extraCheck(name, nickname)
    if (!check.ok) return setProblem(check.reason)
    onSave(
      profile
        ? { ...makeProfile({ ...fields, guest: profile.guest }, profile.id), archived: profile.archived }
        : makeProfile(fields),
    )
  }

  return (
    <form className="player-form" onSubmit={submit}>
      <div className="form-fields">
        <label className="field grow">
          <span>Name</span>
          <input
            value={name}
            maxLength={NAME_MAX_LENGTH}
            autoComplete="off"
            autoCapitalize="words"
            onChange={(e) => {
              setName(e.target.value)
              if (!nickTyped) setNickname(defaultNickname(e.target.value))
              setProblem(null)
            }}
          />
        </label>
        <label className="field nick-field">
          <span>Nickname</span>
          <input
            value={nickname}
            maxLength={NICKNAME_MAX_LENGTH}
            autoComplete="off"
            autoCapitalize="characters"
            onChange={(e) => {
              setNickname(cleanNickname(e.target.value))
              setNickTyped(e.target.value !== '')
              setProblem(null)
            }}
          />
        </label>
      </div>
      <label className="field">
        <span>Venmo username (optional)</span>
        {/* The @ is shown, not typed: one typed anyway (or pasted) is dropped. */}
        <span className="venmo-input">
          <span aria-hidden="true">@</span>
          <input
            value={venmo}
            maxLength={VENMO_MAX_LENGTH}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="username"
            autoFocus={focusVenmo}
            onChange={(e) => {
              setVenmo(cleanVenmo(e.target.value))
              setProblem(null)
            }}
          />
        </span>
      </label>
      {allowGuest && (
        <fieldset className="guest-choice">
          <legend className="visually-hidden">Roster or guest</legend>
          <label className="check-row">
            <input type="radio" name="guest" checked={!guest} onChange={() => setGuest(false)} />
            <span>
              <b>Save to roster</b>
              <small>Offered for future games.</small>
            </span>
          </label>
          <label className="check-row">
            <input type="radio" name="guest" checked={guest} onChange={() => setGuest(true)} />
            <span>
              <b>Guest (this game only)</b>
              <small>Plays and scores as usual, but isn’t offered for future games or counted in lifetime stats.</small>
            </span>
          </label>
        </fieldset>
      )}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="form-buttons">
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button primary">
          {profile ? 'Save' : 'Add'}
        </button>
      </div>
    </form>
  )
}
