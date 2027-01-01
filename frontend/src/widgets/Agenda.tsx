import type { Act } from "../types"
import type { Size } from "../board/grid"
import { googleStatus, type ResearchData } from "../hooks/useResearch"
import { clockTime } from "../hooks/useNow"

function eventTime(start: string) {
  const allDay = start.length === 10
  const d = new Date(allDay ? start + "T12:00:00" : start)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const day = d.toDateString() === new Date().toDateString() ? "Today"
    : d.toDateString() === tomorrow.toDateString() ? "Tomorrow"
    : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })
  return day + (allDay ? "" : " · " + clockTime(d))
}

const GAP = 14, SMALLEST = 108, WIDEST = 190
/** Choose rows and columns that keep notes large. Show fewer events before notes get too small to read. */
export function arrange(count: number, { w, h }: Size) {
  for (let n = count; n > 0; n--) {
    let best = { n, rows: 1, cols: 1, width: 0, height: 0 }
    for (let rows = 1; rows <= n; rows++) {
      const cols = Math.ceil(n / rows)
      const width = Math.min(WIDEST, (w - GAP * (cols + 1)) / cols)
      const height = Math.min(width, (h - GAP * (rows + 1)) / rows)
      if (width * height > best.width * best.height) best = { n, rows, cols, width, height }
    }
    if (n === 1 || Math.min(best.width, best.height) >= SMALLEST) return best
  }
  return { n: 0, rows: 0, cols: 0, width: 0, height: 0 }
}

export function Agenda({ data, act, size }: { data: ResearchData; act: Act; size: Size }) {
  const linked = data.status === "linked"
  const events = linked && !data.calendarError ? data.events : []
  const { n, cols, width, height } = arrange(Math.max(1, events.length), size)
  const lines = Math.max(1, Math.floor((height - 50) / 21))
  const paper = { width, height }
  if (!events.length)
    return (
      <div className="agenda">
        <div className="note" style={paper}>
          <div className="paper">
            <small>{googleStatus(data) || "Google Calendar"}</small>
            <b>{data.calendarError ? "Calendar unavailable" : linked ? "All clear" : "Calendar"}</b>
          </div>
          <button aria-label="Open Google Calendar on PC" onClick={() => act("calendar")} />
        </div>
      </div>
    )
  return (
    <div className="agenda" style={{ gridTemplateColumns: `repeat(${cols},${width}px)` }}>
      {events.slice(0, n).map((e) => (
        <div className="note" key={e.id} style={paper}>
          <div className="paper">
            <small>{eventTime(e.start)}</small>
            <b style={{ maxHeight: lines * 21 }}>{e.title}</b>
          </div>
          <button aria-label={"Open " + e.title + " on PC"} title={e.title} onClick={() => act("event", e.id)} />
        </div>
      ))}
      {events.length > n && <button className="more" aria-label={events.length - n + " more events"} onClick={() => act("calendar")}>+{events.length - n}</button>}
    </div>
  )
}
