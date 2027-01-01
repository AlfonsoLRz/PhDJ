import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"

function useEscape(close: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && close()
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  })
}

/** Centered dialog for tasks that need room. */
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  useEscape(close)
  return createPortal(
    <aside className="sheet" onClick={close}>
      <section role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <strong>{title}</strong>
          <button className="icon" aria-label="Close" onClick={close}><X /></button>
        </header>
        <div className="sheet-body">{children}</div>
      </section>
    </aside>,
    document.body,
  )
}

export type Anchor = { left: number; top: number; right: number; bottom: number }
/** Small menu next to what was touched, kept inside the screen. */
export function Popover({ anchor, side, label, close, children }: { anchor: Anchor; side: "right" | "below"; label: string; close: () => void; children: ReactNode }) {
  useEscape(close)
  const panel = useRef<HTMLDivElement>(null)
  // Lifting the finger that held an icon lands here as a click. Only a new touch may close the menu.
  const armed = useRef(false)
  const [at, place] = useState<{ left: number; top: number }>()
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = panel.current!
    const x = side === "right" ? anchor.right + 10 : anchor.left
    const y = side === "right" ? anchor.top : anchor.bottom + 8
    place({ left: Math.max(8, Math.min(x, innerWidth - w - 8)), top: Math.max(8, Math.min(y, innerHeight - h - 8)) })
  }, [anchor, side])
  return createPortal(
    <div className="popover-layer" onPointerDown={() => (armed.current = true)} onClick={() => armed.current && close()}>
      <div ref={panel} className="popover" role="menu" aria-label={label} style={at || { visibility: "hidden", left: 0, top: 0 }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  )
}
