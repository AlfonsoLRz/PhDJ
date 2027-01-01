// Pure layout rules. Every function returns a layout without overlaps, or null when there is no valid answer.
export type Rect = { x: number; y: number; w: number; h: number }
export type Size = { w: number; h: number }
export type Cell = { x: number; y: number }
export type Layout = Record<string, Rect>
export type Grid = { cols: number; rows: number }
export type Edges = { left?: boolean; right?: boolean; top?: boolean; bottom?: boolean }
export type MinSize = (key: string) => Size

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
export const contains = (r: Rect, c: Cell) => c.x >= r.x && c.x < r.x + r.w && c.y >= r.y && c.y < r.y + r.h
const inside = (r: Rect, g: Grid) => r.x >= 0 && r.y >= 0 && r.x + r.w <= g.cols && r.y + r.h <= g.rows
const isFree = (layout: Layout, r: Rect, except?: string) =>
  Object.entries(layout).every(([k, other]) => k === except || !overlaps(r, other))

export function widgetAt(layout: Layout, cell: Cell, except?: string) {
  return Object.keys(layout).find((k) => k !== except && contains(layout[k], cell))
}

/** Largest free rectangle between min and max. It covers `cell` when given. Ties go to the one nearest `near`. */
export function fit(layout: Layout, grid: Grid, max: Size, min: Size, cell?: Cell, near?: Cell, except?: string): Rect | null {
  let best: Rect | null = null
  let score = -Infinity
  for (let w = min.w; w <= Math.min(max.w, grid.cols); w++)
    for (let h = min.h; h <= Math.min(max.h, grid.rows); h++)
      for (let y = 0; y + h <= grid.rows; y++)
        for (let x = 0; x + w <= grid.cols; x++) {
          const r = { x, y, w, h }
          const away = near ? Math.abs(x - near.x) + Math.abs(y - near.y) : x + y * grid.cols
          const value = w * h * 1000 - away
          if (value <= score || (cell && !contains(r, cell)) || !isFree(layout, r, except)) continue
          best = r
          score = value
        }
  return best
}

/** Drop `key` with its corner at `to`. `pointer` is the cell under the finger and decides what to swap with. */
export function move(layout: Layout, key: string, to: Cell, pointer: Cell, grid: Grid, min: MinSize): Layout | null {
  const from = layout[key]
  const wanted = { ...from, x: clamp(to.x, 0, grid.cols - from.w), y: clamp(to.y, 0, grid.rows - from.h) }
  if (isFree(layout, wanted, key)) return { ...layout, [key]: wanted }
  const other = widgetAt(layout, pointer, key)
  if (other) {
    const there = layout[other]
    const ok = (k: string, r: Rect) => r.w >= min(k).w && r.h >= min(k).h
    return ok(key, there) && ok(other, from) ? { ...layout, [key]: there, [other]: from } : null
  }
  const spot = fit(layout, grid, from, min(key), pointer, wanted, key)
  return spot && { ...layout, [key]: spot }
}

/** Pull edges by whole cells. Neighbours slide away, then shrink to their minimum, then stop the resize. */
export function resize(layout: Layout, key: string, edges: Edges, dx: number, dy: number, grid: Grid, min: MinSize): Layout {
  let current = layout
  const steps: [keyof Edges, number][] = []
  if (edges.left) steps.push(["left", -dx])
  if (edges.right) steps.push(["right", dx])
  if (edges.top) steps.push(["top", -dy])
  if (edges.bottom) steps.push(["bottom", dy])
  for (const [edge, cells] of steps)
    for (let i = 0; i < Math.abs(cells); i++) {
      const next = step(current, key, edge, Math.sign(cells), grid, min)
      if (!next) break
      current = next
    }
  return current
}

function stretch(r: Rect, edge: keyof Edges, by: number): Rect {
  if (edge === "left") return { ...r, x: r.x - by, w: r.w + by }
  if (edge === "right") return { ...r, w: r.w + by }
  if (edge === "top") return { ...r, y: r.y - by, h: r.h + by }
  return { ...r, h: r.h + by }
}
const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" } as const

function step(layout: Layout, key: string, edge: keyof Edges, by: number, grid: Grid, min: MinSize): Layout | null {
  const grown = stretch(layout[key], edge, by)
  if (!inside(grown, grid) || grown.w < min(key).w || grown.h < min(key).h) return null
  const next: Layout = { ...layout, [key]: grown }
  const shift = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[edge]
  for (const k of Object.keys(layout)) {
    if (k === key || !overlaps(next[k], grown)) continue
    const moved = { ...next[k], x: next[k].x + shift[0], y: next[k].y + shift[1] }
    if (inside(moved, grid) && isFree(next, moved, k)) {
      next[k] = moved
      continue
    }
    const smaller = stretch(next[k], opposite[edge], -1)
    if (smaller.w < min(k).w || smaller.h < min(k).h) return null
    next[k] = smaller
  }
  return next
}

/** Accept a stored layout only when it is usable as is. Widgets that no longer exist are dropped. */
export function validate(raw: unknown, known: string[], grid: Grid, min: MinSize): Layout | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const layout: Layout = {}
  for (const [key, value] of Object.entries(raw as Record<string, Rect | null>)) {
    if (!known.includes(key)) continue
    const r = { x: value?.x, y: value?.y, w: value?.w, h: value?.h } as Rect
    if (!Object.values(r).every(Number.isInteger)) return null
    if (!inside(r, grid) || r.w < min(key).w || r.h < min(key).h || !isFree(layout, r)) return null
    layout[key] = r
  }
  return layout
}
