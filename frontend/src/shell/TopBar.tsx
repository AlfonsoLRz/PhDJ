import { useEffect, useRef, useState } from "react"
import { BellOff, Headphones, Pause, Play, Plus, RotateCcw, SkipBack, SkipForward, Speaker, Sun, Undo2, Volume1, Volume2, VolumeX } from "lucide-react"
import type { Act, DeckState } from "../types"
import { clockTime, useNow } from "../hooks/useNow"
import { touchTap } from "./press"

function Now() {
  const now = useNow()
  return (
    <div className="now">
      <time>{clockTime(now)}</time>
      <span>{now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</span>
    </div>
  )
}

function Desktops({ state, online, act }: { state?: DeckState; online: boolean; act: Act }) {
  const [switching, setSwitching] = useState(false)
  if (!state?.desktopCount) return null
  return (
    <nav className="desktops" aria-label="Windows desktops">
      {Array.from({ length: state.desktopCount }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          aria-label={"Desktop " + n}
          aria-pressed={state.desktop === n}
          disabled={!online || switching}
          onClick={async () => {
            if (n === state.desktop) return
            setSwitching(true)
            await act("desktop", "", n)
            setSwitching(false)
          }}
        >
          <span>{n}</span>
        </button>
      ))}
    </nav>
  )
}

function Playback({ state, online, act }: { state?: DeckState; online: boolean; act: Act }) {
  const [broken, setBroken] = useState("")
  return (
    <div className="playback">
      {state?.artwork && broken !== state.artwork && <img alt="" src={"/api/artwork/" + state.artwork} onError={() => setBroken(state.artwork!)} />}
      <div className="track">
        <b>{state?.song || "Nothing playing"}</b>
        {state?.artist && <small>{state.artist}</small>}
      </div>
      <button className="icon" aria-label="Previous" disabled={!online} onClick={() => act("prev")}><SkipBack /></button>
      <button className="icon play" aria-label="Play or pause" disabled={!online} onClick={() => act("play")}>{state?.playing ? <Pause /> : <Play />}</button>
      <button className="icon" aria-label="Next" disabled={!online} onClick={() => act("next")}><SkipForward /></button>
    </div>
  )
}

function Volume({ state, online, act }: { state?: DeckState; online: boolean; act: Act }) {
  const [drag, setDrag] = useState<number>()
  const level = drag ?? state?.volume ?? -1
  const Icon = state?.muted || level <= 0 ? VolumeX : level < 50 ? Volume1 : Volume2
  const rail = useRef<HTMLDivElement>(null)
  const disabled = !online || level < 0
  const commit = async (value: number) => {
    await act("volume", "", value)
    setDrag(undefined)
  }
  // Safari only drags a slider by its knob, so the whole bar follows the finger here.
  const at = (e: React.PointerEvent) => {
    const { left, width } = rail.current!.getBoundingClientRect()
    return Math.max(0, Math.min(100, Math.round(((e.clientX - left) / width) * 100)))
  }
  const held = (e: React.PointerEvent) => e.currentTarget.hasPointerCapture(e.pointerId)
  return (
    <div className={"volume" + (state?.muted ? " muted" : "")}>
      <button className="icon" aria-label="Mute" aria-pressed={!!state?.muted} disabled={!online || level < 0} onClick={() => act("mute")}><Icon /></button>
      <div
        className={"slider" + (drag === undefined ? "" : " held")}
        onPointerDown={(e) => {
          if (disabled || !e.isPrimary || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          setDrag(at(e))
        }}
        onPointerMove={(e) => held(e) && setDrag(at(e))}
        onPointerUp={(e) => held(e) && commit(at(e))}
        onPointerCancel={() => setDrag(undefined)}
      >
        {/* Invisible, for the keyboard and screen readers. */}
        <input type="range" aria-label="Volume" disabled={disabled} value={Math.max(0, level)} onChange={(e) => setDrag(+e.target.value)} onKeyUp={(e) => drag !== undefined && commit(+e.currentTarget.value)} />
        <div ref={rail} className="slider-rail">
          <i style={{ width: Math.max(0, level) + "%" }} />
          <b style={{ left: Math.max(0, level) + "%" }} />
        </div>
        {state?.output && (
          <small className={state.headphones ? "private" : ""} aria-label={"Sound comes out of " + state.output}>
            {state.headphones ? <Headphones /> : <Speaker />}<span>{state.output}</span>
          </small>
        )}
      </div>
    </div>
  )
}

type Props = {
  state?: DeckState
  online: boolean
  act: Act
  quiet: boolean
  awake: boolean
  menuOpen: boolean
  openMenu: (el: HTMLElement) => void
}
export function TopBar({ state, online, act, quiet, awake, menuOpen, openMenu }: Props) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (online) return setLate(false)
    // Brief reconnects are normal when Safari wakes up.
    const timer = setTimeout(() => setLate(true), 1500)
    return () => clearTimeout(timer)
  }, [online])
  return (
    <header className="topbar">
      <button className="logo" aria-label="Menu" aria-expanded={menuOpen} onClick={(e) => openMenu(e.currentTarget)}>
        <img alt="" src="/djresearch-64.png" />
      </button>
      <Now />
      {late && <span className="status-pill" role="status">Looking for your PC…</span>}
      <Desktops {...{ state, online, act }} />
      <Playback {...{ state, online, act }} />
      <Volume {...{ state, online, act }} />
      {(quiet || awake) && (
        <div className="flags">
          {awake && <Sun aria-label="Screen stays awake" />}
          {quiet && <BellOff aria-label="Mail banners silenced" />}
        </div>
      )}
    </header>
  )
}

export function EditBar({ canAdd, canUndo, add, undo, reset, done }: { canAdd: boolean; canUndo: boolean; add: () => void; undo: () => void; reset: () => void; done: () => void }) {
  return (
    <header className="topbar editbar">
      <p>Drag to move · pull an edge to resize</p>
      <button ref={touchTap} disabled={!canAdd} onClick={add}><Plus />Add</button>
      <button ref={touchTap} disabled={!canUndo} onClick={undo}><Undo2 />Undo</button>
      <button ref={touchTap} onClick={reset}><RotateCcw />Reset</button>
      <button ref={touchTap} className="primary" onClick={done}>Done</button>
    </header>
  )
}
