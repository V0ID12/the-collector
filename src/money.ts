const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const formatMoney = (cents: number) => dollars.format(cents / 100)

/** "$1,234.5" to 123450. Empty is undefined; anything that isn't an amount is null. */
export function parseMoney(text: string): number | undefined | null {
  const clean = text.replace(/[$,\s]/g, '')
  if (!clean) return undefined
  return /^(\d{1,7}(\.\d{0,2})?|\.\d{1,2})$/.test(clean) ? Math.round(Number(clean) * 100) : null
}

export function priceLink(game: { title: string; console: string; priceId?: string }): string {
  return game.priceId
    ? `https://www.pricecharting.com/game/${encodeURIComponent(game.priceId)}`
    : `https://www.pricecharting.com/search-products?${new URLSearchParams({ type: 'prices', q: `${game.title} ${game.console}` })}`
}
