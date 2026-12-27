// Turns prices copied from a PriceCharting collection page into a file for the app's Prices tab.
// Input lines: PriceCharting number|row price|quantity|condition, e.g. "9891|$36.06|2|Game only".
// Usage: node scripts/build-prices.mjs rows.txt the-collector-prices-2026-12-27.json
import { readFileSync, writeFileSync } from 'node:fs'

const CONDITIONS = ['Game only', 'With box', 'Complete', 'Sealed']
const [source, target] = process.argv.slice(2)
const prices = readFileSync(source, 'utf8').split(/\r?\n/).filter(Boolean).map((line, i) => {
  const [priceId, price, quantity, condition] = line.split('|')
  const cents = Math.round(Number(price.replace(/[$,]/g, '')) * 100)
  if (!/^\d+$/.test(priceId) || !Number.isFinite(cents) || !(Number(quantity) > 0) || !CONDITIONS.includes(condition)) throw new Error(`Line ${i + 1}: ${line}`)
  // The page shows one price for all copies in a row.
  return { priceId, condition, value: Math.round(cents / Number(quantity)) }
})
writeFileSync(target, JSON.stringify({ app: 'the-collector', kind: 'prices', version: 1, checkedAt: Date.now(), prices }, null, 2))
console.log(`${prices.length} prices written`)
