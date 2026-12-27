const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const formatMoney = (cents: number) => dollars.format(cents / 100)

/** "$1,234.5" to 123450. Empty is undefined; anything that isn't an amount is null. */
export function parseMoney(text: string): number | undefined | null {
  const clean = text.replace(/[$,\s]/g, '')
  if (!clean) return undefined
  return /^(\d{1,7}(\.\d{0,2})?|\.\d{1,2})$/.test(clean) ? Math.round(Number(clean) * 100) : null
}

/** "$5.00 more than you paid". */
export function versusPaid(value: number, paid: number): string {
  if (value === paid) return 'the same as you paid'
  return `${formatMoney(Math.abs(value - paid))} ${value > paid ? 'more' : 'less'} than you paid`
}

/** What copies actually sold for recently. */
export function soldLink(game: { title: string; console: string }): string {
  return `https://www.ebay.com/sch/i.html?${new URLSearchParams({ _nkw: `${game.title} ${game.console}`, LH_Sold: '1', LH_Complete: '1' })}`
}

export function priceLink(game: { title: string; console: string; priceId?: string }): string {
  return game.priceId
    ? `https://www.pricecharting.com/game/${encodeURIComponent(game.priceId)}`
    : `https://www.pricecharting.com/search-products?${new URLSearchParams({ type: 'prices', q: `${game.title} ${game.console}` })}`
}
