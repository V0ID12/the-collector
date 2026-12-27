import { useEffect, useState, type KeyboardEvent, type RefObject } from 'react'
import { findTitles } from './covers'
import type { Game } from './games'
import { sameTitle } from './match'
import type { Suggestion } from './suggest'

interface Props {
  inputRef: RefObject<HTMLInputElement | null>
  title: string
  consoles: string[]
  showConsole: boolean
  games: Game[]
  /** Offer titles before anything is typed here, because the title came from a search. */
  suggestAtOnce: boolean
  onType: (title: string) => void
  onPick: (pick: Suggestion) => void
}

/** The title box, with real game titles offered underneath while typing. */
export function TitleField({ inputRef, title, consoles, showConsole, games, suggestAtOnce, onType, onPick }: Props) {
  const [open, setOpen] = useState(suggestAtOnce)
  const [found, setFound] = useState<Suggestion[]>([])
  const [active, setActive] = useState(-1)
  const searched = consoles.join('|')

  useEffect(() => {
    if (!open) return
    let current = true
    const timer = setTimeout(async () => {
      const suggestions = await findTitles(title, searched ? searched.split('|') : [])
      if (!current) return
      setFound(suggestions)
      setActive(-1)
    }, 120)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [open, title, searched])

  const logged = (s: Suggestion) => games.filter((g) => g.console === s.console && (g.cover === s.cover || sameTitle(g.title, s.title)))
  const showing = open && found.length > 0 && title.trim().length >= 2

  function close() {
    setOpen(false)
    setFound([])
    setActive(-1)
  }

  function pick(suggestion: Suggestion) {
    close()
    onPick(suggestion)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!showing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      // Going past either end returns to what was typed.
      setActive(((active + 1 + step + found.length + 1) % (found.length + 1)) - 1)
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      pick(found[active])
    } else if (e.key === 'Escape') {
      e.preventDefault() // Close the suggestions, not the whole form.
      close()
    }
  }

  return (
    <div className="title-field">
      <input
        id="title"
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={showing}
        aria-controls="title-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={showing && active >= 0 ? `title-suggestion-${active}` : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        value={title}
        onChange={(e) => {
          setOpen(true)
          onType(e.target.value)
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
      />
      {showing && (
        <ul id="title-suggestions" className="suggestions" role="listbox" aria-label="Matching games">
          {found.map((s, i) => {
            const same = logged(s)
            const have = same.some((g) => !g.wanted)
            const notes = [showConsole && s.console, have ? 'have it' : same.length > 0 && 'on wishlist'].filter(Boolean)
            return (
              <li
                key={s.cover}
                id={`title-suggestion-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} // Keep focus, or the list closes before the tap lands.
                onClick={() => {
                  pick(s)
                  inputRef.current?.blur() // Put the phone keyboard away.
                }}
              >
                <span>{s.title}</span>
                {notes.length > 0 && <span className={have ? 'side have' : same.length ? 'side want' : 'side'}>{notes.join(', ')}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
