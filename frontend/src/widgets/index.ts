import { Activity, CalendarDays, Clock, CloudSun, ListTodo, Mail, Timer, type LucideIcon } from "lucide-react"
import type { Grid, Layout, Size } from "../board/grid"

type Widget = { title: string; about: string; icon: LucideIcon; min: Size; pref: Size; bare?: boolean }
/** Sizes are grid cells. `bare` widgets sit on the background without a card. */
export const widgets: Record<string, Widget> = {
  agenda: { title: "Calendar", about: "Upcoming events on sticky notes", icon: CalendarDays, min: { w: 2, h: 2 }, pref: { w: 7, h: 3 }, bare: true },
  inbox: { title: "Inbox", about: "Latest Gmail messages", icon: Mail, min: { w: 3, h: 2 }, pref: { w: 5, h: 4 } },
  tasks: { title: "Tasks", about: "Your list, written on the PC", icon: ListTodo, min: { w: 3, h: 2 }, pref: { w: 5, h: 4 } },
  weather: { title: "Weather", about: "Now and the next hours", icon: CloudSun, min: { w: 2, h: 1 }, pref: { w: 4, h: 2 } },
  system: { title: "System", about: "CPU, GPU and memory", icon: Activity, min: { w: 2, h: 1 }, pref: { w: 3, h: 2 } },
  focus: { title: "Focus", about: "Adjustable countdown", icon: Timer, min: { w: 2, h: 1 }, pref: { w: 4, h: 2 } },
  clock: { title: "Clock", about: "Large local time and date", icon: Clock, min: { w: 2, h: 1 }, pref: { w: 4, h: 2 }, bare: true },
}
export const minSize = (key: string) => widgets[key].min

export type Orientation = "landscape" | "portrait"
export const grids: Record<Orientation, Grid> = { landscape: { cols: 12, rows: 8 }, portrait: { cols: 8, rows: 12 } }
export const defaults: Record<Orientation, Layout> = {
  landscape: {
    agenda: { x: 0, y: 0, w: 7, h: 4 },
    inbox: { x: 7, y: 0, w: 5, h: 4 },
    weather: { x: 0, y: 4, w: 4, h: 2 },
    system: { x: 4, y: 4, w: 3, h: 2 },
    tasks: { x: 7, y: 4, w: 5, h: 4 },
    focus: { x: 0, y: 6, w: 7, h: 2 },
  },
  portrait: {
    agenda: { x: 0, y: 0, w: 8, h: 3 },
    inbox: { x: 0, y: 3, w: 8, h: 3 },
    tasks: { x: 0, y: 6, w: 8, h: 3 },
    weather: { x: 0, y: 9, w: 5, h: 2 },
    system: { x: 5, y: 9, w: 3, h: 2 },
    focus: { x: 0, y: 11, w: 8, h: 1 },
  },
}
