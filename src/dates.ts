export const formatDate = (time: number) => new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' })

/** The user's own date as YYYY-MM-DD, which also sorts correctly. */
export function dayOf(time: number): string {
  const date = new Date(time)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

/** Midnight at the start of a YYYY-MM-DD day, where the user is. */
export function startOf(day: string): number {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date).getTime()
}
