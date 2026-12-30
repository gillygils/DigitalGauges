import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './icons.tsx'

/** A panel over the page. It rises from the bottom on a phone. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const id = useId() // One panel can open over another.
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current!.open) dialog.current!.showModal() }, [])
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button className="round" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
