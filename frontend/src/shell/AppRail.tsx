import { useEffect, useRef, useState, type PointerEvent } from "react"
import { AppWindow, ExternalLink, Pin, PinOff, Plus, X } from "lucide-react"
import type { Act, App } from "../types"
import { Popover, Sheet, type Anchor } from "./overlays"
import { touchTap, usePress } from "./press"

export function AppIcon({ app }: { app: App }) {
  const [failed, fail] = useState(false)
  return failed ? <span className="letter">{app.name.slice(0, 1).toUpperCase()}</span> : <img alt="" draggable={false} src={"/api/icons/" + app.icon} onError={() => fail(true)} />
}

/** One dock entry: a pinned shortcut, a running program, or both. */
type Item = { key: string; name: string; icon: App; pin?: App; shortcut?: App; windows: App[] }

function collect(apps: App[], windows: App[], favorites: string[]) {
  const groups = new Map<string, App[]>()
  for (const w of [...windows].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)))
    groups.set(w.icon, [...(groups.get(w.icon) || []), w])
  const pinned: Item[] = favorites
    .map((id) => apps.find((a) => a.id === id))
    .filter((a): a is App => !!a)
    .map((a) => ({ key: a.id, name: a.name, icon: a, pin: a, shortcut: a, windows: (a.target && groups.get(a.target)) || [] }))
  const shown = new Set(pinned.map((p) => p.pin!.target))
  const others: Item[] = [...groups]
    .filter(([key]) => !shown.has(key))
    .map(([key, list]) => {
      const shortcut = apps.find((a) => a.target === key)
      return { key, name: shortcut?.name || list[0].name, icon: list[0], shortcut, windows: list }
    })
  return { pinned, others }
}

type Props = { apps: App[]; windows: App[]; favorites: string[]; online: boolean; editing: boolean; act: Act; save: (ids: string[]) => Promise<boolean> }
export function AppRail({ apps, windows, favorites, online, editing, act, save }: Props) {
  const [order, setOrder] = useState<string[]>()
  const [dragging, setDragging] = useState("")
  const [menu, setMenu] = useState<{ key: string; anchor: Anchor }>()
  const [adding, setAdding] = useState(false)
  const pins = useRef<HTMLDivElement>(null)
  const { pinned, others } = collect(apps, windows, order || favorites)
  // The server echoes the saved order back. Drop the local copy once it does.
  useEffect(() => setOrder(undefined), [favorites.join()])

  const commit = async (ids: string[]) => {
    setOrder(ids)
    if (!(await save(ids))) setOrder(undefined)
  }
  const openMenu = (item: Item, el: HTMLElement) => setMenu({ key: item.key, anchor: el.getBoundingClientRect() })
  const press = usePress<Item>((item, el) => {
    if (item.windows.length > 1) openMenu(item, el)
    else if (item.windows.length) act("focus", item.windows[0].id)
    else act("launch", item.pin!.id)
  }, openMenu)

  function reorder(e: PointerEvent, key: string) {
    if (e.button !== 0) return
    e.preventDefault()
    const { pointerId } = e
    const scroller = pins.current!.parentElement!
    const start = pinned.map((p) => p.key)
    let next = start
    setDragging(key)
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const view = scroller.getBoundingClientRect()
      if (ev.clientY > view.bottom - 40) scroller.scrollTop += 12
      if (ev.clientY < view.top + 40) scroller.scrollTop -= 12
      const box = pins.current!.getBoundingClientRect()
      const index = Math.max(0, Math.min(start.length - 1, Math.floor(((ev.clientY - box.top) / box.height) * start.length)))
      next = start.filter((k) => k !== key)
      next.splice(index, 0, key)
      setOrder(next)
    }
    const end = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", end)
      setDragging("")
      if (ev.type === "pointerup" && next.join() !== start.join()) commit(next)
      else setOrder(undefined)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", end)
  }

  const entry = (item: Item) => {
    const active = item.windows.some((w) => w.active)
    const movable = editing && !!item.pin
    return (
      <div key={item.key} className={"app" + (active ? " active" : "") + (dragging === item.key ? " dragging" : "")}>
        <button
          aria-label={item.name + (item.windows.length ? ", open" : "")}
          title={item.name}
          disabled={!online || (editing && !item.pin)}
          {...(movable ? { onPointerDown: (e: PointerEvent) => reorder(e, item.key) } : press(item))}
        >
          <AppIcon app={item.icon} />
        </button>
        {item.windows.length > 0 && <i className="dots">{item.windows.slice(0, 3).map((w) => <b key={w.id} />)}</i>}
        {movable && <button ref={touchTap} className="remove" aria-label={"Unpin " + item.name} onClick={() => commit(pinned.filter((p) => p !== item).map((p) => p.key))}><X /></button>}
      </div>
    )
  }
  const selected = menu && [...pinned, ...others].find((i) => i.key === menu.key)
  return (
    <nav className={"rail" + (editing ? " editing" : "")} aria-label="Apps">
      <div className="rail-scroll">
        <div ref={pins} className="pins">{pinned.map(entry)}</div>
        {pinned.length > 0 && others.length > 0 && <hr />}
        {others.map(entry)}
      </div>
      <button className="icon add-app" aria-label="Pin an app" disabled={!online} onClick={() => setAdding(true)}><Plus /></button>
      {menu && selected && (
        <Popover anchor={menu.anchor} side="right" label={selected.name} close={() => setMenu(undefined)}>
          <h4>{selected.name}</h4>
          {selected.windows.map((w) => (
            <button role="menuitem" key={w.id} className={w.active ? "current" : ""} onClick={() => { setMenu(undefined); act("focus", w.id) }}><AppWindow /><span>{w.title}</span></button>
          ))}
          {selected.windows.length > 0 && selected.shortcut && <hr />}
          {selected.shortcut && <button role="menuitem" onClick={() => { setMenu(undefined); act("launch", selected.shortcut!.id) }}><ExternalLink /><span>{selected.windows.length ? "Open another" : "Open"}</span></button>}
          {selected.shortcut && (selected.pin
            ? <button role="menuitem" onClick={() => { setMenu(undefined); commit(pinned.filter((p) => p !== selected).map((p) => p.key)) }}><PinOff /><span>Unpin</span></button>
            : <button role="menuitem" onClick={() => { setMenu(undefined); commit([...favorites, selected.shortcut!.id]) }}><Pin /><span>Pin</span></button>)}
        </Popover>
      )}
      {adding && <PinSheet apps={apps} favorites={order || favorites} commit={commit} close={() => setAdding(false)} />}
    </nav>
  )
}

function PinSheet({ apps, favorites, commit, close }: { apps: App[]; favorites: string[]; commit: (ids: string[]) => void; close: () => void }) {
  const [query, setQuery] = useState("")
  const words = query.toLowerCase().split(" ").filter(Boolean)
  const found = apps.filter((a) => words.every((w) => a.name.toLowerCase().includes(w)))
  return (
    <Sheet title="Pinned apps" close={close}>
      <input type="search" placeholder="Search Start menu" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="list">
        {found.map((a) => {
          const on = favorites.includes(a.id)
          return (
            <button key={a.id} aria-pressed={on} onClick={() => commit(on ? favorites.filter((id) => id !== a.id) : [...favorites, a.id])}>
              <AppIcon app={a} /><span>{a.name}</span><small>{on ? "Pinned" : "Add"}</small>
            </button>
          )
        })}
        {!found.length && <p>No matching shortcut</p>}
      </div>
    </Sheet>
  )
}
