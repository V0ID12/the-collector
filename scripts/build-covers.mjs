// Lists the box art available for each console, so the app can match titles without a server.
// Only file names are stored; the app loads the pictures from the libretro-thumbnails project.
// Run occasionally:  GITHUB_TOKEN=$(gh auth token) node scripts/build-covers.mjs
import { writeFile } from 'node:fs/promises'
import { COVER_REPOS } from '../src/coverRepos.ts'

const headers = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}
const UNWANTED = /\((?:[^)]*\b)?(?:beta|proto|prototype|demo|sample|hack|pirate|unl|aftermarket|virtual console|collection|gamecube|playchoice|kiosk|promo|program|debug|test)\b[^)]*\)/i

/** Lower is better. Prefers the American box, then other English-language ones. */
function rank(name) {
  const region = /\(([^)]*)\)/.exec(name)?.[1] ?? ''
  const place = /USA/.test(region) ? 0 : /World/.test(region) ? 1 : /Europe|Australia|United Kingdom/.test(region) ? 2 : 3
  // A later revision of the box is only used when there's no plain one from the same place.
  return place * 100 + (/\(Rev /.test(name) ? 50 : 0) + (name.match(/\(/g)?.length ?? 0)
}

async function list([slug, repo]) {
  const url = `https://api.github.com/repos/libretro-thumbnails/${repo}/git/trees/master:Named_Boxarts`
  const response = await fetch(url, { headers })
  if (!response.ok) throw new Error(`${repo}: ${response.status}`)
  const { tree, truncated } = await response.json()
  const best = new Map()
  for (const file of tree) {
    // Skip links to other files (mode 120000), modified games, and names with a release date instead of a region.
    if (file.mode === '120000' || !file.path.endsWith('.png') || file.size < 1000) continue
    const name = file.path.slice(0, -4)
    if (name.includes('[') || UNWANTED.test(name) || /\((?:19|20)\d\d[-)]/.test(name) || /^[^(]*\bRev (?:PRG)?\d|\bRedux\b/.test(name)) continue
    const title = name.replace(/\s*\(.*$/, '').toLowerCase()
    if (!best.has(title) || rank(name) < rank(best.get(title))) best.set(title, name)
  }
  await writeFile(`public/covers/${slug}.json`, JSON.stringify([...best.values()].sort()))
  return `${slug} ${best.size}${truncated ? ' (TRUNCATED)' : ''}`
}

console.log((await Promise.all(Object.values(COVER_REPOS).map(list))).join('\n'))
