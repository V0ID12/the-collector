const PATHS = {
  search: 'M17.5 11a6.5 6.5 0 1 1-13 0 6.500 6.500 0 0 1 13 0ZM16 16l4.500 4.500',
  menu: 'M4 7h16M4 12h16M4 17h16',
  plus: 'M12 5v14M5 12h14',
  games: 'M4 4h6.500v7H4zM13.500 4H20v7h-6.500zM4 14h6.500v6H4zM13.500 14H20v6h-6.500z',
  heart: 'M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.400 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z',
  dollar: 'M12 3v18M16.500 7.500c-.8-1.400-2.500-2-4.500-2-2.500 0-4.300 1.200-4.300 3.100 0 4.300 9 2.300 9 6.700 0 2-2 3.200-4.700 3.200-2.300 0-4-.8-4.800-2.300',
  back: 'M14.500 5l-7 7 7 7',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  bars: 'M5 20v-7M12 20V5M19 20V10',
}

export type IconName = keyof typeof PATHS

/** Decorative: a label is always next to it, or on the button around it. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
