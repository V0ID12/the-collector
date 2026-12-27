import { useEffect, useState } from 'react'
import { parse, saveBackup } from './backup'
import { db, mergeGames } from './db'
import type { Game } from './games'
import { backupStatus, lastAfterRestore, SNOOZE } from './reminder'

const stored = (key: string) => Number(localStorage.getItem(key)) || 0

/** Backing up, restoring, and knowing when a backup is overdue. */
export function useBackup(games: Game[], onDone: (message: string) => void) {
  const [last, setLast] = useState(() => stored('last-backup'))
  const [snoozedUntil, setSnoozedUntil] = useState(() => stored('backup-snoozed-until'))
  const [now, setNow] = useState(Date.now)

  // A phone can keep the app open for days, so look at the clock again whenever it's brought back.
  useEffect(() => {
    const check = () => document.visibilityState === 'visible' && setNow(Date.now())
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  function saved(time: number) {
    localStorage.setItem('last-backup', String(time))
    setLast(time)
  }

  return {
    last,
    ...backupStatus(games, last, snoozedUntil, now),

    async backUp() {
      // Past totals are a nice extra: never let them stand in the way of a backup.
      saveBackup(games, await db.history.toArray().catch(() => []))
      saved(Date.now())
      onDone('Backup downloaded. Keep a copy off this device too.')
    },

    /** Throws an Error whose message can be shown as is. */
    async restore(file: File) {
      const incoming = parse(await file.text())
      const { added, updated } = await mergeGames(incoming.games, incoming.history)
      const time = lastAfterRestore(await db.games.toArray(), incoming.games, last)
      if (time !== last) saved(time)
      onDone(added || updated ? `Restored: ${added} added, ${updated} updated` : 'Everything in that backup is already here')
    },

    later() {
      const until = Date.now() + SNOOZE
      localStorage.setItem('backup-snoozed-until', String(until))
      setSnoozedUntil(until)
    },
  }
}

export type Backup = ReturnType<typeof useBackup>
