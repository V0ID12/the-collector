import { COVER_REPOS } from './coverRepos'
import { db } from './db'
import { rankCovers } from './match'
import { CoverMissing } from './saveCovers'
import { suggestTitles, type Suggestion, type TitleList } from './suggest'

/** Height of the saved picture: sharp in the form, and about 20 KB instead of 400. */
const SAVED_HEIGHT = 360

const indexes = new Map<string, Promise<string[]>>()
const listUrl = (slug: string) => new URL(`${import.meta.env.BASE_URL}covers/${slug}.json`, location.href).href
/** Saved lists. Browsers only offer this over HTTPS (or localhost); without it, lists need a connection. */
const savedLists = async () => ('caches' in window ? caches.open('cover-lists') : undefined)

async function fetchList(slug: string): Promise<Response> {
  const response = await fetch(listUrl(slug))
  if (!response.ok) throw new Error(`No cover list for ${slug}`)
  await (await savedLists())?.put(listUrl(slug), response.clone()).catch(() => {})
  return response
}

/** Saves every console's list, so titles can be suggested with no signal. */
export async function saveListsForOffline(): Promise<void> {
  const cache = await savedLists()
  if (!cache) return
  for (const [slug] of Object.values(COVER_REPOS)) {
    if (!(await cache.match(listUrl(slug)))) await fetchList(slug)
  }
}

function coverNames(slug: string): Promise<string[]> {
  let index = indexes.get(slug)
  if (!index) {
    index = (async () => {
      const saved = await (await savedLists())?.match(listUrl(slug))
      // Use the saved list straight away and refresh it for next time.
      if (saved) void fetchList(slug).catch(() => {})
      return (saved ?? (await fetchList(slug))).json() as Promise<string[]>
    })()
    index.catch(() => indexes.delete(slug)) // Offline: try again next time.
    indexes.set(slug, index)
  }
  return index
}

/** Cover ids for a game, best first. Rejects when offline and the list isn't loaded yet. */
export async function findCovers(title: string, console: string): Promise<{ ids: string[]; sure: boolean }> {
  const source = COVER_REPOS[console]
  if (!source || !title.trim()) return { ids: [], sure: false }
  const [slug, repo] = source
  const { names, sure } = rankCovers(title, await coverNames(slug))
  return { ids: names.slice(0, 7).map((name) => `${repo}/${name}`), sure }
}

/** Every known title for a console. Rejects when offline and the list isn't saved yet. */
export async function titleList(console: string): Promise<TitleList> {
  const [slug, repo] = COVER_REPOS[console]
  return { console, repo, names: await coverNames(slug) }
}

/** Titles to offer while typing, from the given consoles. Lists that can't be loaded are left out. */
export async function findTitles(typed: string, consoles: string[]): Promise<Suggestion[]> {
  const lists = await Promise.all(
    consoles
      .filter((c) => COVER_REPOS[c])
      .map(async (console) => {
        const [slug, repo] = COVER_REPOS[console]
        return { console, repo, names: await coverNames(slug).catch(() => []) }
      }),
  )
  return suggestTitles(typed, lists)
}

async function download(id: string): Promise<Blob> {
  const slash = id.indexOf('/')
  const file = `${encodeURIComponent(id.slice(slash + 1))}.png`
  const response = await fetch(`https://raw.githubusercontent.com/libretro-thumbnails/${id.slice(0, slash)}/master/Named_Boxarts/${file}`, {
    // A stalled download would hold up the ones waiting behind it.
    signal: 'timeout' in AbortSignal ? AbortSignal.timeout(60_000) : undefined,
  })
  if (response.status === 404) throw new CoverMissing(id)
  if (!response.ok) throw new Error(`Cover ${response.status}`)
  const image = await response.blob()
  const picture = await createImageBitmap(image).catch(() => {
    throw new CoverMissing(id)
  })
  const scale = Math.min(1, SAVED_HEIGHT / picture.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Cover not readable'))), 'image/jpeg', 0.82))
}

let running = 0
const waiting: (() => void)[] = []

/** A few at a time, so scrolling a long list doesn't start dozens of downloads. */
async function takeTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>((go) => waiting.push(go))
  else running++
  try {
    return await work()
  } finally {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

/** Announced when a cover is saved, for places that tried to show it and couldn't. */
export const savedEvent = (id: string) => `cover-saved ${id}`

/** Saves a cover on this device without showing it. Unlike loadCover, it fails if there's no room. */
export async function saveCover(id: string): Promise<void> {
  if (await db.covers.where('id').equals(id).count()) return
  const picture = await takeTurn(() => download(id))
  await db.covers.put({ id, picture })
  dispatchEvent(new Event(savedEvent(id)))
}

const loaded = new Map<string, Promise<string>>()

/** Address of a cover picture: from this device if saved, otherwise downloaded once and kept for offline use. */
export function loadCover(id: string): Promise<string> {
  let url = loaded.get(id)
  if (!url) {
    url = (async () => {
      const saved = await db.covers.get(id)
      if (saved) return URL.createObjectURL(saved.picture)
      const picture = await takeTurn(() => download(id))
      await db.covers.put({ id, picture }).catch(() => {}) // Storage full: still show it.
      return URL.createObjectURL(picture)
    })()
    url.catch(() => loaded.delete(id))
    loaded.set(id, url)
  }
  return url
}
