import { useLayoutEffect, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react"
import { Plus, X } from "lucide-react"
import { minSize, widgets } from "../widgets"
import { touchTap, watchHold } from "../shell/press"
import { move, resize, widgetAt, type Cell, type Edges, type Grid, type Layout, type Rect, type Size } from "./grid"

const PAD = 5
const handles: [string, Edges][] = [
  ["left", { left: true }], ["right", { right: true }], ["top", { top: true }], ["bottom", { bottom: true }],
  ["corner", { right: true, bottom: true }],
]
type Gesture = { key: string; edges: Edges | null; dx: number; dy: number; next: Layout }
type Props = {
  layout: Layout
  grid: Grid
  phone: boolean
  editing: boolean
  canAdd: boolean
  edit: () => void
  commit: (next: Layout) => void
  remove: (key: string) => void
  gap: (cell: Cell) => void
  render: (key: string, size: Size) => ReactNode
}
export function Board({ layout, grid, phone, editing, canAdd, edit, commit, remove, gap, render }: Props) {
  const board = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Size>({ w: 0, h: 0 })
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const busy = useRef(false)

  useLayoutEffect(() => {
    const el = board.current!
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    // A held finger must keep dragging the widget instead of scrolling the content below it.
    const el = board.current!
    const block = (e: TouchEvent) => busy.current && e.cancelable && e.preventDefault()
    el.addEventListener("touchmove", block, { passive: false })
    return () => el.removeEventListener("touchmove", block)
  }, [])

  const unit = { w: box.w / grid.cols, h: phone ? 78 : box.h / grid.rows }

  function begin(key: string, edges: Edges | null, pointerId: number, x: number, y: number) {
    if (busy.current) return
    busy.current = true
    const origin = board.current!.getBoundingClientRect()
    let next = layout
    setGesture({ key, edges, dx: 0, dy: 0, next })
    const cellAt = (px: number, py: number): Cell => ({
      x: Math.max(0, Math.min(grid.cols - 1, Math.floor((px - origin.left) / unit.w))),
      y: Math.max(0, Math.min(grid.rows - 1, Math.floor((py - origin.top) / unit.h))),
    })
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return
      const dx = e.clientX - x, dy = e.clientY - y
      const cx = Math.round(dx / unit.w), cy = Math.round(dy / unit.h)
      const from = layout[key]
      next = edges
        ? resize(layout, key, edges, cx, cy, grid, minSize)
        : move(layout, key, { x: from.x + cx, y: from.y + cy }, cellAt(e.clientX, e.clientY), grid, minSize) || layout
      setGesture({ key, edges, dx, dy, next })
    }
    const onEnd = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onEnd)
      window.removeEventListener("pointercancel", onEnd)
      busy.current = false
      setGesture(null)
      if (e.type === "pointerup" && JSON.stringify(next) !== JSON.stringify(layout)) commit(next)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onEnd)
    window.addEventListener("pointercancel", onEnd)
  }

  function press(e: PointerEvent<HTMLDivElement>, key: string) {
    // Dialogs opened by a widget bubble through React, not through the page.
    if (phone || e.button !== 0 || !e.currentTarget.contains(e.target as Node)) return
    const { pointerId } = e
    if (!editing)
      return watchHold(e, (x, y) => {
        edit()
        begin(key, null, pointerId, x, y)
      })
    const el = e.target as HTMLElement
    if (el.closest(".remove")) return
    e.preventDefault()
    const name = el.closest<HTMLElement>("[data-edge]")?.dataset.edge
    begin(key, handles.find(([n]) => n === name)?.[1] || null, pointerId, e.clientX, e.clientY)
  }

  const percent = (r: Rect): CSSProperties => ({
    left: (r.x / grid.cols) * 100 + "%", top: (r.y / grid.rows) * 100 + "%",
    width: (r.w / grid.cols) * 100 + "%", height: (r.h / grid.rows) * 100 + "%",
  })
  const shown = gesture?.next || layout
  // Stable DOM order, so a swap never remounts a widget. Phones read top to bottom instead.
  const order = Object.keys(layout).sort(phone ? (a, b) => layout[a].y - layout[b].y || layout[a].x - layout[b].x : undefined)
  const gaps: Cell[] = []
  if (editing && !gesture)
    for (let y = 0; y < grid.rows; y++) for (let x = 0; x < grid.cols; x++) if (!widgetAt(layout, { x, y })) gaps.push({ x, y })

  return (
    <div ref={board} className={"board" + (editing ? " editing" : "") + (phone ? " phone" : "")} onPointerDown={(e) => !editing && !phone && e.target === board.current && watchHold(e, edit)} onClickCapture={(e) => editing && !(e.target as HTMLElement).closest(".gap,.remove,.sheet") && e.stopPropagation()}>
      {gaps.map((c) => (
        <button key={c.x + ":" + c.y} ref={touchTap} className="gap" disabled={!canAdd} aria-label={"Add a widget at column " + (c.x + 1) + ", row " + (c.y + 1)} style={percent({ ...c, w: 1, h: 1 })} onClick={() => gap(c)}>
          <span>{canAdd && <Plus />}</span>
        </button>
      ))}
      {gesture && !gesture.edges && <div className="ghost" style={percent(shown[gesture.key])}><span /></div>}
      {box.w > 0 && order.map((key) => {
        const held = gesture?.key === key && !gesture.edges
        const rect = held ? layout[key] : shown[key]
        const w = phone ? box.w - 2 * PAD : rect.w * unit.w - 2 * PAD
        const h = rect.h * unit.h - 2 * PAD
        const style: CSSProperties = phone ? { height: h + 2 * PAD } : percent(rect)
        if (held) style.transform = `translate(${gesture.dx}px,${gesture.dy}px) scale(1.03)`
        const { title, bare } = widgets[key]
        return (
          <div key={key} data-widget={key} className={"cell" + (held ? " held" : "")} style={style} onPointerDown={(e) => press(e, key)} onContextMenu={(e) => e.preventDefault()}>
            <section
              className={"card card-" + key + (bare ? " bare" : "")}
              aria-label={title}
              inert={editing}
              data-w={w < 210 ? "s" : w < 340 ? "m" : "l"}
              data-h={h < 100 ? "s" : h < 190 ? "m" : "l"}
              style={{ "--w": w + "px", "--h": h + "px" } as CSSProperties}
            >
              {render(key, { w, h })}
            </section>
            {editing && (
              <div className="grab" role="group" aria-label={"Move or resize " + title}>
                {handles.map(([name]) => <i key={name} data-edge={name} />)}
                <button ref={touchTap} className="remove" aria-label={"Remove " + title} onClick={() => remove(key)}><X /></button>
              </div>
            )}
          </div>
        )
      })}
      {!order.length && !editing && <p className="empty">{phone ? "No widgets here. Add some on a larger screen." : "Hold here or open the menu to add widgets."}</p>}
    </div>
  )
}
