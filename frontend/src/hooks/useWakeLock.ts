import { useEffect, useState } from "react"

export function useWakeLock(tell: (message: string) => void) {
  const [wanted, setWanted] = useState(false)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!wanted) return
    let lock: WakeLockSentinel | undefined
    let disposed = false
    async function hold() {
      if (document.hidden) return
      try {
        lock = await navigator.wakeLock.request("screen")
        if (disposed) return void lock.release()
        setHeld(!lock.released)
        lock.addEventListener("release", () => !disposed && setHeld(false))
      } catch {
        setWanted(false)
        tell("Not available here. On the iPad set Auto-Lock to Never in Settings.")
      }
    }
    hold()
    document.addEventListener("visibilitychange", hold)
    return () => {
      disposed = true
      document.removeEventListener("visibilitychange", hold)
      setHeld(false)
      void lock?.release()
    }
  }, [wanted])
  return { held, toggle: () => setWanted(!wanted) }
}
