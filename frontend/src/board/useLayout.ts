import { useEffect, useState } from "react"
import { stored } from "../types"
import { defaults, grids, minSize, widgets, type Orientation } from "../widgets"
import { fit, validate, type Cell, type Layout } from "./grid"

const storage = "desk.layout.v2"
const keys = Object.keys(widgets)
const measure = () => ({ orientation: (innerWidth > innerHeight ? "landscape" : "portrait") as Orientation, phone: innerWidth < 720 })
function load(): Record<Orientation, Layout> {
  const raw = stored<Partial<Record<Orientation, unknown>>>(storage, {})
  const read = (o: Orientation) => validate(raw?.[o], keys, grids[o], minSize) || defaults[o]
  return { landscape: read("landscape"), portrait: read("portrait") }
}

/** Widget positions for this browser, one set per orientation, saved after every change. */
export function useLayout() {
  const [screen, setScreen] = useState(measure)
  const [layouts, setLayouts] = useState(load)
  const [history, setHistory] = useState<(typeof layouts)[]>([])
  useEffect(() => {
    const update = () => setScreen((old) => {
      const next = measure()
      return next.orientation === old.orientation && next.phone === old.phone ? old : next
    })
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])
  const { orientation, phone } = screen
  const grid = grids[orientation]
  const layout = layouts[orientation]
  function save(next: typeof layouts) {
    setLayouts(next)
    localStorage.setItem(storage, JSON.stringify(next))
  }
  function commit(next: Layout) {
    setHistory([...history.slice(-30), layouts])
    save({ ...layouts, [orientation]: next })
  }
  return {
    layout, grid, phone, commit,
    missing: keys.filter((k) => !layout[k]),
    canUndo: history.length > 0,
    undo() {
      save(history[history.length - 1])
      setHistory(history.slice(0, -1))
    },
    forget: () => setHistory([]),
    reset: () => commit(defaults[orientation]),
    remove(key: string) {
      const { [key]: _, ...rest } = layout
      commit(rest)
    },
    /** Place a widget in the tapped gap, or wherever it fits. False when the board is full. */
    add(key: string, cell?: Cell) {
      const { min, pref } = widgets[key]
      const spot = (cell && fit(layout, grid, pref, min, cell)) || fit(layout, grid, pref, min)
      if (spot) commit({ ...layout, [key]: spot })
      return !!spot
    },
  }
}
