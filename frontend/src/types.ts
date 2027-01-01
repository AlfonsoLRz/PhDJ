export type App = { name: string; id: string; title: string; icon: string; active: boolean; target?: string | null }
/** `left`: minutes until a ticked task goes away. Null while it is still to do. */
export type Task = { id: string; text: string; left: number | null }
export type DeckState = {
  tasks: Task[]
  desktop: number
  desktopCount: number
  windows: App[]
  favorites: string[]
  volume: number
  muted: boolean
  /** Name of the device the sound comes out of, or empty. */
  output: string
  headphones: boolean
  playing: boolean
  song: string
  artist: string
  artwork?: string
}
/** All a paired device gets while Windows is locked. */
export type Locked = { locked: true }
export type Act = (command: string, id?: string, value?: number) => Promise<void>
/** The PC itself uses port 5180. Paired devices come in through 5182. */
export const onPc = location.port === "5180"
export const post = (path: string, data?: unknown, method = "POST") =>
  fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
export const stored = <T,>(key: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback
  } catch {
    return fallback
  }
}
