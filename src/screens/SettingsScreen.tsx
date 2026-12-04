// Settings → Bump celebration (SPEC 5.8, 5.12): the volume settings (this
// phone only) and the group's list of spoken phrases and recorded clips
// (shared: any phone in the group can change it).
import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import {
  checkItem,
  MAX_CLIP_MS,
  MAX_CLIP_NAME,
  MAX_PHRASE,
  newItemId,
  pickCelebration,
  type CelebrationItem,
  type ClipItem,
  type PhraseItem,
} from '../celebration/items'
import { canSpeak, playItem, stopSounds } from '../celebration/player'
import { canRecord, micProblem, startRecording, type MicProblem, type Recorder } from '../celebration/recorder'
import { loadMicExplained, saveMicExplained, type SoundSettings } from '../celebration/soundSettings'
import { makeClip } from '../celebration/wav'
import { isApple } from '../group/device'

interface Props {
  /** The group's list, or null while it's still loading. */
  items: CelebrationItem[] | null
  onSave: (item: CelebrationItem) => void
  onDelete: (itemId: string) => void
  /** This phone's volume settings. */
  sound: SoundSettings
  onSound: (sound: SoundSettings) => void
  /** Names to fill in when test-playing a phrase. */
  sampleNames: { picker: string; partner: string | null }
  /** The group's switch (Group settings): false = the celebration is off for everyone. */
  groupOn?: boolean
  onDone: () => void
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`

export function SettingsScreen({ items, onSave, onDelete, sound, onSound, sampleNames, groupOn = true, onDone }: Props) {
  const [editing, setEditing] = useState<PhraseItem | ClipItem | 'new-phrase' | null>(null)
  const [deleting, setDeleting] = useState<CelebrationItem | null>(null)
  const [recording, setRecording] = useState(false)
  const list = items ?? []
  const phrases = list.filter((i): i is PhraseItem => i.kind === 'phrase')
  const clips = list.filter((i): i is ClipItem => i.kind === 'clip')
  const lastOne = list.length <= 1
  const apple = isApple()

  // Leaving the screen stops any test sound.
  useEffect(() => stopSounds, [])

  const play = (item: CelebrationItem) => playItem(item, sampleNames, sound)
  const change = (patch: Partial<SoundSettings>) => onSound({ ...sound, ...patch })

  const tips = [
    <li key="iphone">
      <b>iPhone:</b> the side volume buttons set the level for both phrases and clips (press them while the app is
      open). If phrases are silent, turn off Silent mode. The slider and boost work on clips; iPhones may ignore the
      slider for phrases.
    </li>,
    <li key="android">
      <b>Android:</b> both phrases and clips use the <b>Media</b> volume: press a volume button while the app is open
      and turn up the bar that appears. The slider works on both; boost works on clips.
    </li>,
  ]

  return (
    <main className="screen settings-screen">
      <h1>Settings</h1>

      <section className="card" aria-labelledby="sound-title">
        <h2 id="sound-title">Bump celebration</h2>
        <p className="muted">
          When a bumped hand is scored, every phone with the game open flashes and plays a phrase or clip from the list
          below, each picking its own at random. The list is shared with the whole group; the volume settings are just
          for this phone.
        </p>
        {!groupOn && (
          <p className="problem">The bump celebration is turned off for the whole group. Turn it on in Group settings.</p>
        )}

        <label className="check-row switch-row">
          <input type="checkbox" checked={sound.mute} onChange={(e) => change({ mute: e.target.checked })} />
          <span>
            Mute
            <small>No sound on this phone. The flash still happens.</small>
          </span>
        </label>

        <label className="field volume-field">
          <span>
            Volume <b>{Math.round(sound.volume * 100)}%</b>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(sound.volume * 100)}
            disabled={sound.mute}
            onChange={(e) => change({ volume: Number(e.target.value) / 100 })}
          />
        </label>

        <label className="check-row switch-row">
          <input type="checkbox" checked={sound.boost} onChange={(e) => change({ boost: e.target.checked })} />
          <span>
            Obnoxious boost 🔊
            <small>Recorded clips play louder than normal, with some distortion. Spoken phrases can’t be boosted.</small>
          </span>
        </label>

        <p className="volume-note">
          <b>The app can’t play louder than your phone’s own volume, so turn the phone up too.</b>
        </p>
        <ul className="volume-tips small-print">{apple ? tips : [...tips].reverse()}</ul>

        <button
          type="button"
          className="button grow test-button"
          disabled={list.length === 0}
          onClick={() => {
            const item = pickCelebration(list, { hasPartner: true })
            if (item) play(item)
          }}
        >
          ▶ Test a random one
        </button>
      </section>

      <section className="card" aria-labelledby="phrases-title">
        <h2 id="phrases-title">Phrases</h2>
        <p className="muted small-print">
          Said by the phone’s voice. <code>{'{picker}'}</code> and <code>{'{partner}'}</code> become that hand’s names.
          {!canSpeak() && ' This phone has no built-in voice, so phrases only show on screen here.'}
        </p>
        {items === null && <p className="muted">Loading the group’s list…</p>}
        <ul className="roster-list">
          {phrases.map((p) => (
            <ItemRow
              key={p.id}
              label={p.text}
              lastOne={lastOne}
              onPlay={() => play(p)}
              onEdit={() => setEditing(p)}
              onDelete={() => setDeleting(p)}
            />
          ))}
        </ul>
        <button type="button" className="button" onClick={() => setEditing('new-phrase')}>
          + Add phrase
        </button>
      </section>

      <section className="card" aria-labelledby="clips-title">
        <h2 id="clips-title">Recorded clips</h2>
        <p className="muted small-print">Recorded with this phone’s microphone, up to 10 seconds each.</p>
        <ul className="roster-list">
          {clips.map((c) => (
            <ItemRow
              key={c.id}
              label={`${c.name} · ${seconds(c.durationMs)}`}
              lastOne={lastOne}
              onPlay={() => play(c)}
              onEdit={() => setEditing(c)}
              onDelete={() => setDeleting(c)}
            />
          ))}
        </ul>
        {clips.length === 0 && <p className="muted">No clips yet.</p>}
        <button type="button" className="button" disabled={!canRecord()} onClick={() => setRecording(true)}>
          ● Record a clip
        </button>
        {!canRecord() && (
          <p className="muted small-print">This browser can’t record. Try Safari on iPhone or Chrome on Android.</p>
        )}
      </section>

      {lastOne && list.length === 1 && (
        <p className="muted small-print center">The last item can’t be deleted: add another one first.</p>
      )}

      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </footer>

      {editing && (
        <EditDialog
          item={editing}
          onPlay={play}
          onCancel={() => setEditing(null)}
          onSave={(item) => {
            onSave(item)
            setEditing(null)
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={deleting.kind === 'phrase' ? 'Delete this phrase?' : 'Delete this clip?'}
          message={`“${deleting.kind === 'phrase' ? deleting.text : deleting.name}” is removed for everyone in the group.`}
          confirmLabel="Delete"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            onDelete(deleting.id)
            setDeleting(null)
          }}
        />
      )}

      {recording && (
        <RecordDialog
          defaultName={`Clip ${clips.length + 1}`}
          onPlay={play}
          onCancel={() => setRecording(false)}
          onSave={(clip) => {
            onSave(clip)
            setRecording(false)
          }}
        />
      )}
    </main>
  )
}

// ---- One row of the list ----

function ItemRow(props: { label: string; lastOne: boolean; onPlay: () => void; onEdit: () => void; onDelete: () => void }) {
  return (
    <li className="roster-row celebration-row">
      <div className="roster-main">
        <span className="celebration-label">{props.label}</span>
        <button type="button" className="icon-button" aria-label="Play" onClick={props.onPlay}>
          ▶
        </button>
        <button type="button" className="icon-button" aria-label="Edit" onClick={props.onEdit}>
          ✎
        </button>
        <button
          type="button"
          className="icon-button remove"
          aria-label="Delete"
          disabled={props.lastOne}
          onClick={props.onDelete}
        >
          🗑
        </button>
      </div>
    </li>
  )
}

// ---- Adding or editing a phrase, renaming a clip ----

interface EditProps {
  item: PhraseItem | ClipItem | 'new-phrase'
  onPlay: (item: CelebrationItem) => void
  onSave: (item: CelebrationItem) => void
  onCancel: () => void
}

function EditDialog({ item, onPlay, onSave, onCancel }: EditProps) {
  const isNew = item === 'new-phrase'
  const isClip = !isNew && item.kind === 'clip'
  const [text, setText] = useState(isNew ? '' : item.kind === 'phrase' ? item.text : item.name)
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null)

  function build(): CelebrationItem {
    if (isNew) return { id: newItemId(), kind: 'phrase', text: text.trim(), createdAt: Date.now() }
    return item.kind === 'phrase' ? { ...item, text: text.trim() } : { ...item, name: text.trim() }
  }

  /** Puts {picker} or {partner} where the cursor is. */
  function insert(tag: string) {
    const el = field.current
    const at = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? at
    const next = text.slice(0, at) + tag + text.slice(end)
    setText(next.slice(0, MAX_PHRASE))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(at + tag.length, at + tag.length)
    })
  }

  return (
    <div className="overlay" onClick={onCancel}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          const next = build()
          const why = checkItem(next)
          if (why) setProblem(why)
          else onSave(next)
        }}
      >
        <h2 id="edit-title">{isNew ? 'New phrase' : isClip ? 'Rename clip' : 'Edit phrase'}</h2>
        {isClip ? (
          <label className="field">
            <span>Name</span>
            <input ref={field} value={text} maxLength={MAX_CLIP_NAME} autoFocus onChange={(e) => setText(e.target.value)} />
          </label>
        ) : (
          <>
            <label className="field">
              <span>What the phone says</span>
              <textarea
                ref={field}
                className="phrase-input"
                value={text}
                rows={3}
                maxLength={MAX_PHRASE}
                autoFocus
                placeholder="Damn {picker}! You suck at this game!"
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <div className="insert-buttons">
              <button type="button" className="button" onClick={() => insert('{picker}')}>
                + {'{picker}'}
              </button>
              <button type="button" className="button" onClick={() => insert('{partner}')}>
                + {'{partner}'}
              </button>
              <button type="button" className="button" disabled={!text.trim()} onClick={() => onPlay(build())}>
                ▶ Test
              </button>
            </div>
            <p className="muted small-print">
              With no partner (picker alone), phrases with {'{partner}'} are skipped when there are others.
            </p>
          </>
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
            Save
          </button>
        </div>
      </form>
    </div>
  )
}

// ---- Recording a clip ----

type RecordStep =
  | { step: 'explain' }
  | { step: 'ready' }
  | { step: 'starting' }
  | { step: 'recording'; started: number }
  | { step: 'review'; audio: string; durationMs: number }
  | { step: 'problem'; message: string }

const PROBLEMS: Record<MicProblem, string> = {
  denied:
    'The microphone is blocked for this app. iPhone: Settings app → Apps → Safari → Microphone → Ask or Allow (in Safari you can also tap aA → Website Settings → Microphone). Android: tap the icon left of the address (or for the installed app, press and hold its icon → App info) → Permissions → Microphone → Allow. Then try again.',
  'no-mic': 'This phone has no microphone the app can use.',
  unsupported: 'This browser can’t record. Try Safari on iPhone or Chrome on Android.',
  other: 'Recording didn’t start. Close other apps that might be using the microphone, then try again.',
}

interface RecordProps {
  defaultName: string
  onPlay: (item: CelebrationItem) => void
  onSave: (clip: ClipItem) => void
  onCancel: () => void
}

function RecordDialog({ defaultName, onPlay, onSave, onCancel }: RecordProps) {
  const [state, setState] = useState<RecordStep>(() => ({ step: loadMicExplained() ? 'ready' : 'explain' }))
  const [name, setName] = useState(defaultName)
  const [now, setNow] = useState(() => Date.now())
  const recorder = useRef<Recorder | null>(null)
  const id = useRef(newItemId())
  const createdAt = useRef(Date.now())

  // Closing the dialog always lets go of the microphone.
  useEffect(
    () => () => {
      recorder.current?.cancel()
      recorder.current = null
    },
    [],
  )

  // The recording timer.
  useEffect(() => {
    if (state.step !== 'recording') return
    const t = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(t)
  }, [state.step])

  function stop() {
    const rec = recorder.current
    recorder.current = null
    if (!rec) return
    const { samples, rate } = rec.stop()
    let peak = 0
    for (const s of samples) peak = Math.max(peak, Math.abs(s))
    if (samples.length < rate * 0.2 || peak < 0.003) {
      setState({ step: 'problem', message: 'The app didn’t hear anything. Hold the phone closer and try again.' })
      return
    }
    saveMicExplained()
    const clip = makeClip(samples, rate, MAX_CLIP_MS)
    setState({ step: 'review', ...clip })
  }

  function start() {
    if (!canRecord()) {
      setState({ step: 'problem', message: PROBLEMS.unsupported })
      return
    }
    stopSounds()
    setState({ step: 'starting' })
    startRecording(() => stop()).then(
      (rec) => {
        recorder.current = rec
        const started = Date.now()
        setNow(started)
        setState({ step: 'recording', started })
      },
      (e: unknown) => setState({ step: 'problem', message: PROBLEMS[micProblem(e)] }),
    )
  }

  const clip = (audio: string, durationMs: number): ClipItem => ({
    id: id.current,
    kind: 'clip',
    name: name.trim() || defaultName,
    audio,
    durationMs,
    createdAt: createdAt.current,
  })

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="record-title">
        <h2 id="record-title">Record a clip</h2>

        {state.step === 'explain' && (
          <>
            <p>
              To record a clip, the app needs to use your microphone. Your phone will ask for permission next: tap{' '}
              <b>Allow</b>.
            </p>
            <p className="muted">
              The microphone is only on while you’re recording (up to 10 seconds). The clip is shared with everyone in
              the group.
            </p>
            <div className="form-buttons">
              <button type="button" className="button" onClick={onCancel}>
                Cancel
              </button>
              <button type="button" className="button primary" onClick={start}>
                Continue
              </button>
            </div>
          </>
        )}

        {state.step === 'ready' && (
          <>
            <p className="muted">Up to 10 seconds. It stops by itself at 10.</p>
            <div className="form-buttons">
              <button type="button" className="button" onClick={onCancel}>
                Cancel
              </button>
              <button type="button" className="button danger" onClick={start}>
                ● Start recording
              </button>
            </div>
          </>
        )}

        {state.step === 'starting' && <p className="muted">Starting the microphone…</p>}

        {state.step === 'recording' && (
          <>
            <p className="recording-now">
              <span className="recording-dot" aria-hidden="true" /> Recording…{' '}
              {seconds(Math.min(MAX_CLIP_MS, now - state.started))} / 10 s
            </p>
            <div className="form-buttons">
              <button
                type="button"
                className="button"
                onClick={() => {
                  recorder.current?.cancel()
                  recorder.current = null
                  onCancel()
                }}
              >
                Cancel
              </button>
              <button type="button" className="button danger" onClick={stop}>
                ■ Stop
              </button>
            </div>
          </>
        )}

        {state.step === 'review' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              onSave(clip(state.audio, state.durationMs))
            }}
          >
            <p className="muted">Recorded {seconds(state.durationMs)}. Give it a name, listen, and save.</p>
            <label className="field">
              <span>Name</span>
              <input value={name} maxLength={MAX_CLIP_NAME} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="insert-buttons">
              <button type="button" className="button" onClick={() => onPlay(clip(state.audio, state.durationMs))}>
                ▶ Play
              </button>
              <button type="button" className="button" onClick={start}>
                ● Record again
              </button>
            </div>
            <div className="form-buttons">
              <button type="button" className="button" onClick={onCancel}>
                Cancel
              </button>
              <button type="submit" className="button primary">
                Save
              </button>
            </div>
          </form>
        )}

        {state.step === 'problem' && (
          <>
            <p className="problem" role="alert">
              {state.message}
            </p>
            <div className="form-buttons">
              <button type="button" className="button" onClick={onCancel}>
                Close
              </button>
              <button type="button" className="button primary" onClick={start}>
                Try again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
