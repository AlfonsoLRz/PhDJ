import { useEffect, useState } from "react"
import { RotateCcw } from "lucide-react"
import { Board } from "./board/Board"
import { useLayout } from "./board/useLayout"
import type { Cell, Size } from "./board/grid"
import { useDeck } from "./hooks/useDeck"
import { useDeviceId, useResearch, useWallpaper } from "./hooks/useResearch"
import { useUpdateCheck } from "./hooks/useUpdateCheck"
import { useWakeLock } from "./hooks/useWakeLock"
import { AppRail } from "./shell/AppRail"
import { Devices } from "./shell/Devices"
import { BackgroundSheet, GoogleSheet, Menu, type Panel } from "./shell/Menu"
import { Sheet, type Anchor } from "./shell/overlays"
import { LockScreen } from "./shell/LockScreen"
import { PairScreen, PairSheet } from "./shell/Pairing"
import { StoppedScreen, StopSheet } from "./shell/Stop"
import { EditBar, TopBar } from "./shell/TopBar"
import { widgets } from "./widgets"
import { Agenda } from "./widgets/Agenda"
import { Clock } from "./widgets/Clock"
import { Focus } from "./widgets/Focus"
import { Inbox } from "./widgets/Inbox"
import { System } from "./widgets/System"
import { Tasks } from "./widgets/Tasks"
import { Weather } from "./widgets/Weather"

export function Deck() {
  const { state, apps, online, locked, needsPairing, message, tell, act, saveFavorites } = useDeck()
  const research = useResearch(online && !locked, tell)
  const wallpaper = useWallpaper()
  const wake = useWakeLock(tell)
  const deviceId = useDeviceId(online)
  const updateReady = useUpdateCheck(online)
  const board = useLayout()
  const [editMode, setEditMode] = useState(false)
  const [menu, setMenu] = useState<Anchor>()
  const [panel, open] = useState<Panel>("")
  const [adding, setAdding] = useState<{ cell?: Cell }>()
  const [stopped, setStopped] = useState(false)
  useEffect(() => {
    if (online) setStopped(false)
  }, [online])
  const editing = editMode && !board.phone
  if (stopped && !online) return <StoppedScreen />
  if (needsPairing) return <PairScreen />

  const close = () => open("")
  function startEditing() {
    board.forget()
    setEditMode(true)
  }
  function render(key: string, size: Size) {
    switch (key) {
      case "agenda": return <Agenda data={research.data} act={act} size={size} />
      case "inbox": return <Inbox data={research.data} act={act} />
      case "tasks": return <Tasks tasks={state?.tasks || []} act={act} tell={tell} />
      case "weather": return <Weather size={size} />
      case "system": return <System />
      case "focus": return <Focus />
      case "clock": return <Clock />
    }
  }
  // The lock covers the desk without unmounting it, so a running focus timer keeps going.
  return (
    <main className={"deck" + (online ? "" : " offline")} data-online={online} data-locked={locked}>
      <div className="wallpaper" style={wallpaper.url ? { backgroundImage: `url(${wallpaper.url})` } : undefined} />
      {editing
        ? <EditBar canAdd={board.missing.length > 0} canUndo={board.canUndo} add={() => setAdding({})} undo={board.undo} reset={board.reset} done={() => setEditMode(false)} />
        : <TopBar {...{ state, online, act }} quiet={research.quiet} awake={wake.held} menuOpen={!!menu} openMenu={(el) => setMenu(el.getBoundingClientRect())} />}
      <AppRail apps={apps} windows={state?.windows || []} favorites={state?.favorites || []} {...{ online, editing, act }} save={saveFavorites} />
      <Board layout={board.layout} grid={board.grid} phone={board.phone} editing={editing} canAdd={board.missing.length > 0} edit={startEditing} commit={board.commit} remove={board.remove} gap={(cell) => setAdding({ cell })} render={render} />

      {menu && <Menu anchor={menu} close={() => setMenu(undefined)} canEdit={!board.phone} edit={startEditing} quiet={research.quiet} toggleQuiet={research.toggleQuiet} awake={wake.held} toggleAwake={wake.toggle} open={open} deviceId={deviceId} />}
      {panel === "background" && <BackgroundSheet wallpaper={wallpaper} close={close} />}
      {panel === "google" && <GoogleSheet research={research} close={close} />}
      {panel === "devices" && <Sheet title="Connected devices" close={close}><Devices pair={() => open("pair")} /></Sheet>}
      {panel === "pair" && <PairSheet back={() => open("devices")} close={close} tell={tell} />}
      {panel === "stop" && <StopSheet close={close} stopped={() => setStopped(true)} />}
      {adding && (
        <Sheet title="Add a widget" close={() => setAdding(undefined)}>
          <div className="list">
            {board.missing.map((key) => {
              const { title, about, icon: Icon } = widgets[key]
              return (
                <button key={key} onClick={() => {
                  if (!board.add(key, adding.cell)) tell("No room left. Make another widget smaller first.")
                  setAdding(undefined)
                }}><Icon /><span><b>{title}</b>{about}</span></button>
              )
            })}
          </div>
        </Sheet>
      )}
      {updateReady && <button className="update-ready" onClick={() => location.reload()}><RotateCcw />Update PhDJ</button>}
      {message && <output>{message}</output>}
      {locked && <LockScreen wallpaper={wallpaper.url} online={online} />}
    </main>
  )
}
