import { Icon, type IconName } from './Icon'

export type View = 'own' | 'want' | 'price' | 'stats'

const BEFORE: [View, string, IconName][] = [
  ['own', 'Games', 'games'],
  ['want', 'Wishlist', 'heart'],
]
const AFTER: [View, string, IconName][] = [
  ['price', 'Prices', 'dollar'],
  ['stats', 'Stats', 'bars'],
]

interface TabBarProps {
  view: View
  onShow: (view: View) => void
  onAdd: () => void
}

/** Always at the bottom of the screen, so every list is one tap away. */
export function TabBar({ view, onShow, onAdd }: TabBarProps) {
  const tab = ([name, label, icon]: [View, string, IconName]) => (
    <button key={name} type="button" aria-current={view === name ? 'page' : undefined} onClick={() => onShow(name)}>
      <Icon name={icon} />
      {label}
    </button>
  )
  return (
    <nav className="tabs" aria-label="Main">
      <div>
        {BEFORE.map(tab)}
        <button type="button" className="plus" aria-haspopup="dialog" onClick={onAdd}>
          <span>
            <Icon name="plus" />
          </span>
          Add
        </button>
        {AFTER.map(tab)}
      </div>
    </nav>
  )
}
