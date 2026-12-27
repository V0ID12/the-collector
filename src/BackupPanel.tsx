import { useRef, useState } from 'react'
import { parse, saveBackup } from './backup'
import { mergeGames } from './db'
import type { Game } from './games'

export function BackupPanel({ games, onDone }: { games: Game[]; onDone: (message: string) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const [last, setLast] = useState(() => Number(localStorage.getItem('last-backup')) || 0)
  const [error, setError] = useState('')
  const unsaved = games.filter((g) => g.updatedAt > last).length

  async function backUp() {
    const startedAt = Date.now()
    setError('')
    if (!(await saveBackup(games))) return
    localStorage.setItem('last-backup', String(startedAt))
    setLast(startedAt)
    onDone('Backup file created')
  }

  async function restore(file: File) {
    setError('')
    try {
      const { added, updated } = await mergeGames(parse(await file.text()))
      onDone(added || updated ? `Restored: ${added} added, ${updated} updated` : 'Everything in that backup is already here')
    } catch (e) {
      setError(e instanceof Error ? e.message : "That backup couldn't be restored.")
    }
  }

  return (
    <section className="backup">
      <h2>Backup</h2>
      <p>
        Your collection and wishlist are stored only in this browser on this device.{' '}
        {games.length > 0 &&
          (unsaved > 0 ? (
            <strong>
              {unsaved} {unsaved === 1 ? "game isn't" : "games aren't"} in a backup yet.
            </strong>
          ) : (
            'Your latest backup includes every game.'
          ))}
      </p>
      <div className="backup-actions">
        {games.length > 0 && (
          <button type="button" className="secondary" onClick={() => void backUp()}>
            Save a backup
          </button>
        )}
        <button type="button" className="secondary" onClick={() => picker.current?.click()}>
          Restore a backup
        </button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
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
