import { useEffect, useState } from "react"
import { Pause, Play, RotateCcw } from "lucide-react"
import { Sheet } from "../shell/overlays"

const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= 240
export function Focus() {
  const [minutes, setMinutes] = useState(() => {
    const saved = Number(localStorage.getItem("focusMinutes"))
    return valid(saved) ? saved : 25
  })
  const [draft, setDraft] = useState<string>()
  const [end, setEnd] = useState(0)
  const [left, setLeft] = useState(minutes * 60)
  useEffect(() => {
    if (!end) return
    const timer = setInterval(() => {
      const secs = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(secs)
      if (!secs) setEnd(0)
    }, 250)
    return () => clearInterval(timer)
  }, [end])
  const fresh = !end && left === minutes * 60
  const label = !left ? "Break" : end ? "Focus" : fresh ? "Ready" : "Paused"
  function save(e: React.FormEvent) {
    e.preventDefault()
    const n = Number(draft)
    if (!valid(n)) return
    localStorage.setItem("focusMinutes", String(n))
    setMinutes(n)
    setEnd(0)
    setLeft(n * 60)
    setDraft(undefined)
  }
  return (
    <div className={"timer" + (end ? " running" : "") + (left ? "" : " over")}>
      <i className="timer-fill" style={{ width: (left / (minutes * 60)) * 100 + "%" }} />
      <button className="timer-time" aria-label="Set focus duration" onClick={() => setDraft(String(minutes))}>
        <small>{label}</small>
        <strong>{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</strong>
      </button>
      <div className="timer-actions">
        <button className="icon" aria-label="Reset timer" disabled={fresh} onClick={() => { setEnd(0); setLeft(minutes * 60) }}><RotateCcw /></button>
        <button className="icon play" aria-label={end ? "Pause timer" : "Start timer"} onClick={() => setEnd(end ? 0 : Date.now() + (left || minutes * 60) * 1000)}>{end ? <Pause /> : <Play />}</button>
      </div>
      {draft !== undefined && (
        <Sheet title="Focus duration" close={() => setDraft(undefined)}>
          <form onSubmit={save}>
            <div className="choices">{[15, 25, 45, 60, 90].map((n) => <button type="button" aria-pressed={draft === String(n)} key={n} onClick={() => setDraft(String(n))}>{n}</button>)}</div>
            <label>Minutes<input required type="number" inputMode="numeric" min="1" max="240" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
            <button type="submit" className="primary">{fresh ? "Save duration" : "Save and reset timer"}</button>
          </form>
        </Sheet>
      )}
    </div>
  )
}
