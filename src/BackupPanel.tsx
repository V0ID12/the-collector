import { useRef, useState } from 'react'
import type { Backup } from './useBackup'

const dateOf = (time: number) => new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' })

/** Shown above the collection once enough has changed since the last backup. */
export function BackupReminder({ backup }: { backup: Backup }) {
  const { unsaved, last } = backup
  return (
    <section className="reminder" aria-labelledby="reminder-title">
      <h2 id="reminder-title">
        {unsaved} new or changed {unsaved === 1 ? "game isn't" : "games aren't"} backed up
      </h2>
      <p>
        Without a backup, losing this device means losing {unsaved === 1 ? 'it' : 'them'}. {last ? `Your last backup was ${dateOf(last)}.` : "You haven't made a backup yet."}
      </p>
      <div className="backup-actions">
        <button type="button" className="secondary" onClick={() => void backup.backUp()}>
          Back up now
        </button>
        <button type="button" className="quiet" onClick={backup.later}>
          Later
        </button>
      </div>
    </section>
  )
}

export function BackupPanel({ count, backup }: { count: number; backup: Backup }) {
  const picker = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const { unsaved, last } = backup

  async function restore(file: File) {
    setError('')
    try {
      await backup.restore(file)
    } catch (e) {
      setError(e instanceof Error ? e.message : "That backup couldn't be restored.")
    }
  }

  return (
    <section className="backup">
      <h2>Backup</h2>
      <p>
        Your collection and wishlist are stored only in this browser on this device.{' '}
        {count > 0 &&
          (unsaved > 0 ? (
            <strong>
              {unsaved} {unsaved === 1 ? "game isn't" : "games aren't"} in a backup yet.
            </strong>
          ) : (
            `Your latest backup, from ${dateOf(last)}, includes every game.`
          ))}{' '}
        {count > 0 && 'Keep a copy somewhere else, such as your email or cloud storage.'}
      </p>
      <div className="backup-actions">
        {count > 0 && (
          <button type="button" className="secondary" onClick={() => void backup.backUp()}>
            Save a backup
          </button>
        )}
        <button type="button" className="secondary" onClick={() => picker.current?.click()}>
          Restore a backup
        </button>
        <input
          ref={picker}
          type="file"
          accept=".json,.txt,application/json,text/plain"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void restore(file)
          }}
        />
      </div>
      <p className="credits">
        Box art comes from the{' '}
        <a href="https://github.com/libretro-thumbnails/libretro-thumbnails" target="_blank" rel="noreferrer">
          libretro-thumbnails
        </a>{' '}
        project.
      </p>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
