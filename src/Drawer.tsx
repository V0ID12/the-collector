import { useEffect, useRef, type ReactNode } from 'react'

interface DrawerProps {
  open: boolean
  /** The id of the heading inside that names it. */
  labelledBy: string
  onClose: () => void
  children: ReactNode
}

/** Slides up from the bottom, within reach of a thumb. Back, Escape or a tap outside closes it. */
export function Drawer({ open, labelledBy, onClose, children }: DrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    if (!open) dialog.current?.close()
  }, [open])

  return (
    <dialog ref={dialog} className="drawer" aria-labelledby={labelledBy} onClose={onClose} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
      <div className="drawer-inner">{children}</div>
    </dialog>
  )
}
