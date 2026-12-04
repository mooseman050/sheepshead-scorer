// Backup and restore on the start screen (SPEC 5.9), and the one-time offer to
// copy games saved on this phone before groups into the group.
import { useRef, useState } from 'react'
import { backupFileName, backupToText, createBackup, describeBackup, parseBackup } from '../backup'
import { formatDaysAgo } from '../format'
import { describeImportPlan, isEmptyImport } from '../group/actions'
import type { ImportPlan } from '../group/types'
import { shareOrDownload } from '../shareFile'
import {
  type AllData,
  isLegacyHandled,
  loadLastBackupTime,
  loadLegacyData,
  markLegacyHandled,
  type Membership,
  saveLastBackupTime,
} from '../storage'
import { ConfirmDialog } from './ConfirmDialog'
import { GroupBadge } from './GroupBadge'

interface Props {
  group: Membership
  /** All of the group's games, for a backup. */
  loadData: () => Promise<AllData>
  /** What importing this data would add to the group. */
  planImport: (data: AllData) => Promise<ImportPlan>
  applyImport: (plan: ImportPlan) => void
}

interface PendingImport {
  title: string
  message: string
  plan: ImportPlan
  /** True for the games saved on this phone before groups. */
  legacy: boolean
}

export function BackupSection({ group, loadData, planImport, applyImport }: Props) {
  const [lastBackup, setLastBackup] = useState(() => loadLastBackupTime(group.id))
  const [busy, setBusy] = useState(false)
  const [legacy, setLegacy] = useState(() => (isLegacyHandled(group.id) ? null : loadLegacyData()))
  /** An import waiting for "Import". */
  const [pending, setPending] = useState<PendingImport | null>(null)
  /** A short message in a box: an error, or "Imported". */
  const [message, setMessage] = useState<{ title: string; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function exportBackup() {
    setBusy(true)
    try {
      const now = new Date()
      const result = await shareOrDownload(backupToText(createBackup(now, await loadData())), backupFileName(now))
      if (result !== 'cancelled') {
        saveLastBackupTime(group.id, now.toISOString())
        setLastBackup(now.toISOString())
      }
    } catch {
      setMessage({ title: 'Backup failed', text: 'The backup file couldn’t be saved. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  /** Works out what an import would add, then asks (or says there's nothing to add). */
  async function offerImport(data: AllData, intro: string, isLegacy: boolean) {
    setBusy(true)
    try {
      const plan = await planImport(data)
      if (isEmptyImport(plan)) {
        if (isLegacy) {
          markLegacyHandled(group.id)
          setLegacy(null)
        }
        setMessage({ title: 'Nothing to import', text: describeImportPlan(plan, group.name) })
      } else {
        setPending({
          title: `Import into “${group.name}”?`,
          message: `${intro} ${describeImportPlan(plan, group.name)}`,
          plan,
          legacy: isLegacy,
        })
      }
    } catch {
      setMessage({ title: 'Can’t import', text: 'Couldn’t read the group’s games. Check your connection and try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function pickedFile(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = '' // so the same file can be picked again
    if (!file) return
    let text: string
    try {
      text = await file.text()
    } catch {
      setMessage({ title: 'Can’t import', text: 'That file couldn’t be opened.' })
      return
    }
    const result = parseBackup(text)
    if (result.ok) await offerImport(result.backup.data, `This backup has: ${describeBackup(result.backup)}`, false)
    else setMessage({ title: 'Can’t import', text: result.error })
  }

  function confirmImport() {
    if (!pending) return
    applyImport(pending.plan)
    if (pending.legacy) {
      markLegacyHandled(group.id)
      setLegacy(null)
    }
    setPending(null)
    setMessage({ title: 'Imported', text: `Added to “${group.name}”. Every phone in the group can see it now.` })
  }

  function skipLegacy() {
    markLegacyHandled(group.id)
    setLegacy(null)
  }

  return (
    <>
      {legacy && (
        <section className="card legacy-card" aria-labelledby="legacy-title">
          <h2 id="legacy-title">Games saved on this phone</h2>
          <p>
            This phone has games from before groups:{' '}
            {legacy.currentGame ? 'a game in progress' : 'no game in progress'}
            {legacy.pastGames.length > 0 ? ` and ${legacy.pastGames.length} past game${legacy.pastGames.length === 1 ? '' : 's'}` : ''}.
            Copy them into <GroupBadge name={group.name} practice={group.practice} />?
          </p>
          <div className="form-buttons">
            <button type="button" className="button" onClick={skipLegacy}>
              Don’t copy
            </button>
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() => void offerImport(legacy, 'These are the games saved on this phone.', true)}
            >
              Copy into group
            </button>
          </div>
        </section>
      )}

      <section className="backup-section" aria-labelledby="backup-title">
        <h2 id="backup-title">Backup</h2>
        <div className="backup-buttons">
          <button type="button" className="button grow" onClick={() => void exportBackup()} disabled={busy}>
            Export backup
            <small>Last backup: {formatDaysAgo(lastBackup, new Date())}</small>
          </button>
          <button type="button" className="button grow" onClick={() => fileInput.current?.click()} disabled={busy}>
            Import backup
          </button>
        </div>
        <input ref={fileInput} type="file" hidden onChange={(e) => void pickedFile(e.target.files?.[0])} />

        {pending && (
          <ConfirmDialog
            title={pending.title}
            message={pending.message}
            confirmLabel="Import"
            onCancel={() => setPending(null)}
            onConfirm={confirmImport}
          />
        )}

        {message && (
          <div className="overlay" onClick={() => setMessage(null)}>
            <div
              className="dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="message-title"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="message-title">{message.title}</h2>
              <p>{message.text}</p>
              <div className="form-buttons">
                <button type="button" className="button primary" onClick={() => setMessage(null)} autoFocus>
                  OK
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
