import { useEffect, useRef, useState } from "react"
import { onPc, post } from "../types"

export type Message = { id: string; sender: string; subject: string; time: number; unread: boolean }
export type CalendarEvent = { id: string; title: string; start: string }
export type ResearchData = { status: string; mail: Message[]; events: CalendarEvent[]; mailError: boolean; calendarError: boolean }
/** What to show while there is nothing to list. */
export function googleStatus(data: ResearchData) {
  if (data.status === "waiting") return "Waiting for your PC"
  if (data.status === "error") return "Reconnect Google on the PC"
  if (data.status === "connecting" || data.status === "loading") return "Connecting…"
  return data.status === "linked" ? "" : "Connect it from the menu on your PC"
}
const blank: ResearchData = { status: "offline", mail: [], events: [], mailError: false, calendarError: false }

type Picture = { type: string; bytes: ArrayBuffer }
/** Read (undefined), replace (File) or delete (null) the background kept in this browser. */
async function wallpaper(file?: File | null): Promise<Blob | undefined> {
  // Private Safari windows refuse to store files, but accept their bytes.
  const value: Picture | null | undefined = file && { type: file.type, bytes: await new Response(file).arrayBuffer() }
  const saved = await new Promise<Blob | Picture | undefined>((resolve, reject) => {
    const request = indexedDB.open("deck-appearance", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("images")
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction("images", value === undefined ? "readonly" : "readwrite")
      const store = tx.objectStore("images")
      const op = value === undefined ? store.get("background") : value ? store.put(value, "background") : store.delete("background")
      tx.oncomplete = () => {
        db.close()
        resolve(value === undefined ? op.result : value || undefined)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
  // Earlier versions stored the file itself.
  return saved && "bytes" in saved && !(saved instanceof Blob) ? new Blob([saved.bytes], { type: saved.type }) : (saved as Blob | undefined)
}

export function useWallpaper() {
  const [file, setFile] = useState<Blob>()
  const [url, setUrl] = useState("")
  const [info, notice] = useState("")
  useEffect(() => {
    wallpaper().then(setFile).catch(() => {})
  }, [])
  useEffect(() => {
    if (!file) return setUrl("")
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  async function choose(next: File | null) {
    try {
      if (next) {
        const src = URL.createObjectURL(next)
        try {
          const image = new Image()
          image.src = src
          await image.decode()
        } finally {
          URL.revokeObjectURL(src)
        }
      }
      setFile(await wallpaper(next))
      notice(next ? "Background saved on this device." : "Background removed.")
    } catch {
      notice("Could not save this image. Try a smaller JPEG or PNG.")
    }
  }
  return { url, choose, info }
}

export function useResearch(online: boolean, tell: (message: string) => void) {
  const [quiet, silence] = useState(localStorage.getItem("quiet") === "1")
  const [data, setData] = useState<ResearchData>({ ...blank, status: "waiting" })
  const [busy, setBusy] = useState(false)
  const [info, notice] = useState("")
  const last = useRef<number | null>(null)
  useEffect(() => {
    if (!online) return setData({ ...blank, status: "waiting" })
    let closed = false
    async function update() {
      try {
        const response = await fetch("/api/research")
        if (!response.ok) return
        const next: ResearchData = await response.json()
        if (closed) return
        setData(next)
        if (next.status === "offline") last.current = null
        if (next.status === "linked" && !next.mailError) {
          const previous = last.current
          const incoming = next.mail.filter((m) => m.unread && previous !== null && m.time > previous)
          last.current = Math.max(previous || 0, ...next.mail.map((m) => m.time))
          if (!quiet && !document.hidden && incoming.length)
            tell(incoming.length > 1 ? incoming.length + " new emails" : "New mail from " + incoming[0].sender)
        }
      } catch {
        // Keep the last preview. The next poll retries.
      }
    }
    update()
    const timer = setInterval(update, 10000)
    document.addEventListener("visibilitychange", update)
    return () => {
      closed = true
      clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [online, quiet])
  async function connect(file: File) {
    setBusy(true)
    try {
      const client = JSON.parse(await file.text()).installed
      if (!client?.client_id || !client.client_secret) throw Error()
      notice("Finish Google sign-in in your PC browser.")
      const response = await post("/admin/google/connect", { clientId: client.client_id, clientSecret: client.client_secret })
      if (!response.ok) throw Error()
      notice("Connected. Checking mail and calendar…")
    } catch {
      notice("Could not connect. Select a Google Desktop OAuth JSON file and approve both permissions.")
    } finally {
      setBusy(false)
    }
  }
  async function disconnect() {
    if (!(await fetch("/admin/google/disconnect", { method: "POST" })).ok) return
    setData(blank)
    notice("Google credentials removed from DjResearch.")
  }
  function toggleQuiet() {
    silence(!quiet)
    localStorage.setItem("quiet", quiet ? "0" : "1")
    tell(quiet ? "Mail banners on" : "Mail banners silenced")
  }
  return { data, quiet, toggleQuiet, connect, disconnect, busy, info }
}

/** Short ID of this paired browser, to find it in the PC's device list. */
export function useDeviceId(online: boolean) {
  const [id, setId] = useState("")
  useEffect(() => {
    if (online && !onPc) fetch("/api/device").then((r) => r.json()).then((d) => setId(d.id)).catch(() => {})
  }, [online])
  return id
}
