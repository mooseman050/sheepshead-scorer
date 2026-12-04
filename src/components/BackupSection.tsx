// Backup and restore on the start screen (SPEC 5.9).
import { useRef, useState } from 'react'
import { backupFileName, backupToText, createBackup, describeBackup, parseBackup, restoreBackup, type BackupFile } from '../backup'
import { formatDaysAgo } from '../format'
import { shareOrDownload } from '../shareFile'
import { loadLastBackupTime, saveLastBackupTime } from '../storage'
import { ConfirmDialog } from './ConfirmDialog'

interface Props {
  /** Called after a backup replaced the data, so the app can reload it. */
  onRestored: () => void
}

export function BackupSection({ onRestored }: Props) {
  const [lastBackup, setLastBackup] = useState(() => loadLastBackupTime())
  const [busy, setBusy] = useState(false)
  /** A backup picked for import, waiting for "Replace". */
  const [pending, setPending] = useState<BackupFile | null>(null)
  /** A short message in a box: an error, or "Backup restored". */
  const [message, setMessage] = useState<{ title: string; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function exportBackup() {
    setBusy(true)
    try {
      const now = new Date()
      const result = await shareOrDownload(backupToText(createBackup(now)), backupFileName(now))
      if (result !== 'cancelled') {
        saveLastBackupTime(now.toISOString())
        setLastBackup(now.toISOString())
      }
    } catch {
      setMessage({ title: 'Backup failed', text: 'The backup file couldn’t be saved. Please try again.' })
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
    if (result.ok) setPending(result.backup)
    else setMessage({ title: 'Can’t import', text: result.error })
  }

  function confirmImport() {
    if (!pending) return
    restoreBackup(pending)
    setPending(null)
    onRestored()
    setMessage({ title: 'Backup restored', text: describeBackup(pending) })
  }

  return (
    <section className="backup-section" aria-labelledby="backup-title">
      <h2 id="backup-title">Backup</h2>
      <div className="backup-buttons">
        <button type="button" className="button grow" onClick={exportBackup} disabled={busy}>
          Export backup
          <small>Last backup: {formatDaysAgo(lastBackup, new Date())}</small>
        </button>
        <button type="button" className="button grow" onClick={() => fileInput.current?.click()}>
          Import backup
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        hidden
        onChange={(e) => void pickedFile(e.target.files?.[0])}
      />

      {pending && (
        <ConfirmDialog
          title="Replace all data?"
          message={`This backup has: ${describeBackup(pending)} Importing it replaces everything on this phone (games and players).`}
          confirmLabel="Replace"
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
  )
}
