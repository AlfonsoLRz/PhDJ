import { createPortal } from "react-dom"
import { Lock } from "lucide-react"
import { clockTime, useNow } from "../hooks/useNow"

/** Shown on paired devices while Windows is locked. The server sends nothing else meanwhile. */
export function LockScreen({ wallpaper, online }: { wallpaper: string; online: boolean }) {
  const now = useNow()
  return createPortal(
    <div className="lock">
      <div className="wallpaper" style={wallpaper ? { backgroundImage: `url(${wallpaper})` } : undefined} />
      <time>{clockTime(now)}</time>
      <span>{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</span>
      <p role="status"><Lock />{online ? "Unlock your PC to continue" : "Looking for your PC…"}</p>
    </div>,
    document.body,
  )
}
