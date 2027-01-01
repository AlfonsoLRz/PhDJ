import { useCallback, useEffect, useRef, useState } from "react"
import { HubConnectionBuilder } from "@microsoft/signalr"
import { post, type App, type DeckState, type Locked } from "../types"

const hub = new HubConnectionBuilder().withUrl("/hub/deck").build()

export function useDeck() {
  const [state, setState] = useState<DeckState>()
  const [apps, setApps] = useState<App[]>([])
  const [online, setOnline] = useState(false)
  const [locked, setLocked] = useState(false)
  const [needsPairing, setNeedsPairing] = useState(false)
  const [message, tell] = useState("")
  const connected = useRef(false)
  connected.current = online

  useEffect(() => {
    let busy = false
    async function connect() {
      if (busy || document.hidden || hub.state !== "Disconnected") return
      busy = true
      try {
        const response = await fetch("/api/apps")
        if (response.status === 401) return setNeedsPairing(true)
        if (response.status === 423) setLocked(true)
        else setApps(await response.json())
        await hub.start()
        setNeedsPairing(false)
      } catch {
        setOnline(false)
      } finally {
        busy = false
      }
    }
    hub.on("state", (next: DeckState | Locked) => {
      const shut = "locked" in next
      setLocked(shut)
      // Window titles and the current song must not outlive the lock.
      setState(shut ? undefined : next)
      if (shut) tell("")
      setOnline(true)
    })
    hub.onclose(() => setOnline(false))
    connect()
    const timer = setInterval(connect, 2000)
    document.addEventListener("visibilitychange", connect)
    return () => {
      clearInterval(timer)
      hub.off("state")
      document.removeEventListener("visibilitychange", connect)
    }
  }, [])

  // A device that connects while the PC is locked gets the app list afterwards.
  useEffect(() => {
    if (!online || locked || apps.length) return
    fetch("/api/apps").then((r) => (r.ok ? r.json() : [])).then(setApps).catch(() => {})
  }, [online, locked])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => tell(""), 3500)
    return () => clearTimeout(timer)
  }, [message])

  const act = useCallback(async (command: string, id = "", value = 0) => {
    if (!connected.current) return
    try {
      const problem = await hub.invoke("Act", command, id, value)
      if (problem) tell(problem)
    } catch {
      tell("Connection interrupted")
    }
  }, [])

  const saveFavorites = useCallback(async (ids: string[]) => {
    const ok = await post("/api/favorites", ids, "PUT").then((r) => r.ok, () => false)
    if (!ok) tell(ids.length > 20 ? "You can pin up to 20 apps" : "Could not save pinned apps")
    return ok
  }, [])

  return { state, apps, online, locked, needsPairing, message, tell, act, saveFavorites }
}
