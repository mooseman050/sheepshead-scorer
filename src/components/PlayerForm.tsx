// Name + nickname (1–4 letters or numbers). Used to add a player and to edit one.
import { useRef, useState, type FormEvent } from 'react'
import { cleanNickname, defaultNickname, NAME_MAX_LENGTH, NICKNAME_MAX_LENGTH, type Check } from '../engine'

interface Props {
  initialName?: string
  initialNickname?: string
  submitLabel: string
  /** The engine check for this name and nickname. */
  check: (name: string, nickname: string) => Check
  /** Called only when the check passes. */
  onSubmit: (name: string, nickname: string) => void
  onCancel?: () => void
  /** Clear the form after a successful submit (for adding several players). */
  clearAfterSubmit?: boolean
}

export function PlayerForm({
  initialName = '',
  initialNickname = '',
  submitLabel,
  check,
  onSubmit,
  onCancel,
  clearAfterSubmit = false,
}: Props) {
  const [name, setName] = useState(initialName)
  const [nickname, setNickname] = useState(initialNickname)
  // While the nickname hasn't been typed by hand, it follows the name.
  const [nickTyped, setNickTyped] = useState(initialNickname !== '')
  const [problem, setProblem] = useState<string | null>(null)
  const nameInput = useRef<HTMLInputElement>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    const result = check(name, nickname)
    if (!result.ok) {
      setProblem(result.reason)
      return
    }
    onSubmit(name, nickname)
    setProblem(null)
    if (clearAfterSubmit) {
      setName('')
      setNickname('')
      setNickTyped(false)
      nameInput.current?.focus()
    }
  }

  return (
    <form className="player-form" onSubmit={submit}>
      <div className="form-fields">
        <label className="field grow">
          <span>Name</span>
          <input
            ref={nameInput}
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
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="form-buttons">
        {onCancel && (
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="button primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
