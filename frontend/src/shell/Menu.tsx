import { Bell, CalendarDays, Check, Image, LayoutGrid, Power, Sun, TabletSmartphone } from "lucide-react"
import { onPc } from "../types"
import type { useResearch, useWallpaper } from "../hooks/useResearch"
import { Popover, Sheet, type Anchor } from "./overlays"

export type Panel = "" | "background" | "google" | "devices" | "pair" | "stop"
type Props = {
  anchor: Anchor
  close: () => void
  canEdit: boolean
  edit: () => void
  quiet: boolean
  toggleQuiet: () => void
  awake: boolean
  toggleAwake: () => void
  open: (panel: Panel) => void
  deviceId: string
}
export function Menu({ anchor, close, canEdit, edit, quiet, toggleQuiet, awake, toggleAwake, open, deviceId }: Props) {
  const go = (action: () => void) => () => {
    close()
    action()
  }
  return (
    <Popover anchor={anchor} side="below" label="Menu" close={close}>
      {canEdit && <button role="menuitem" onClick={go(edit)}><LayoutGrid /><span>Edit layout</span></button>}
      {canEdit && <hr />}
      <button role="menuitemcheckbox" aria-checked={!quiet} onClick={toggleQuiet}><Bell /><span>Mail banners</span>{!quiet && <Check />}</button>
      <button role="menuitemcheckbox" aria-checked={awake} onClick={toggleAwake}><Sun /><span>Keep screen awake</span>{awake && <Check />}</button>
      <hr />
      <button role="menuitem" onClick={go(() => open("background"))}><Image /><span>Background</span></button>
      <button role="menuitem" onClick={go(() => open("google"))}><CalendarDays /><span>Gmail and Calendar</span></button>
      {onPc && <button role="menuitem" onClick={go(() => open("devices"))}><TabletSmartphone /><span>Connected devices</span></button>}
      {onPc && <button role="menuitem" onClick={go(() => open("stop"))}><Power /><span>Stop PhDJ</span></button>}
      {deviceId && <p>Device ID <code>{deviceId}</code></p>}
    </Popover>
  )
}

function FileButton({ label, accept, disabled, pick }: { label: string; accept: string; disabled?: boolean; pick: (file: File) => void }) {
  return (
    <label className="file">
      {label}
      <input type="file" accept={accept} disabled={disabled} onChange={(e) => {
        const file = e.target.files?.[0]
        if (file) pick(file)
        e.target.value = ""
      }} />
    </label>
  )
}

export function BackgroundSheet({ wallpaper, close }: { wallpaper: ReturnType<typeof useWallpaper>; close: () => void }) {
  return (
    <Sheet title="Background" close={close}>
      <p>Stored only on this device.</p>
      <FileButton label="Choose image" accept="image/jpeg,image/png,image/webp,image/heic" pick={wallpaper.choose} />
      {wallpaper.url && <button onClick={() => wallpaper.choose(null)}>Remove background</button>}
      <p role="status">{wallpaper.info}</p>
    </Sheet>
  )
}

export function GoogleSheet({ research, close }: { research: ReturnType<typeof useResearch>; close: () => void }) {
  return (
    <Sheet title="Gmail and Calendar" close={close}>
      {onPc ? (
        <>
          <p>All linked devices can see senders, subjects, times, unread status and upcoming event titles and times. No message bodies.</p>
          <p>Enable the Gmail and Calendar APIs in Google Cloud, then choose your Desktop OAuth client JSON to sign in.</p>
          <FileButton label="Google client JSON" accept=".json" disabled={research.busy} pick={research.connect} />
          {!["offline", "waiting"].includes(research.data.status) && <button disabled={research.busy} onClick={research.disconnect}>Disconnect Google</button>}
        </>
      ) : (
        <p>Connect or remove Google from this menu on the PC.</p>
      )}
      {research.data.status === "error" && <p role="alert">Google access has expired. Reconnect it on the PC.</p>}
      <p role="status">{research.info}</p>
    </Sheet>
  )
}
