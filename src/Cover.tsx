import { useEffect, useRef, useState } from 'react'
import { loadCover, savedEvent } from './covers'

/** Decorative: the title is always written next to it. Loads only once it's near the screen. */
export function Cover({ id }: { id?: string }) {
  const box = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState<{ id: string; url: string }>()

  useEffect(() => {
    if (!id || !box.current) return
    let current = true
    const load = () =>
      loadCover(id).then(
        (url) => current && setShown({ id, url }),
        () => current && addEventListener(savedEvent(id), load, { once: true }),
      )
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        void load()
      },
      { rootMargin: '300px' },
    )
    observer.observe(box.current)
    return () => {
      current = false
      observer.disconnect()
      removeEventListener(savedEvent(id), load)
    }
  }, [id])

  return (
    <span ref={box} className="cover">
      {shown && shown.id === id && <img src={shown.url} alt="" />}
    </span>
  )
}
