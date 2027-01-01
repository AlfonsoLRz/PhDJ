import { Mail } from "lucide-react"
import type { Act } from "../types"
import { googleStatus, type ResearchData } from "../hooks/useResearch"
import { clockTime } from "../hooks/useNow"

function received(time: number) {
  const d = new Date(time)
  return d.toDateString() === new Date().toDateString() ? clockTime(d) : d.toLocaleDateString(undefined, { day: "numeric", month: "short" })
}
export function Inbox({ data, act }: { data: ResearchData; act: Act }) {
  const unread = data.mail.filter((m) => m.unread).length
  const note = data.mailError ? "Inbox unavailable" : googleStatus(data) || (data.mail.length ? "" : "Inbox empty")
  return (
    <>
      <button className="inbox-head" aria-label="Open Gmail on PC" onClick={() => act("gmail")}>
        <Mail /><b>Inbox</b>{unread > 0 && <em>{unread}</em>}
      </button>
      {note ? <p className="hint">{note}</p> : (
        <div className="mails">
          {data.mail.map((m) => (
            <button key={m.id} className={m.unread ? "unread" : ""} aria-label={"Open message from " + m.sender + " on PC"} onClick={() => act("mail", m.id)}>
              <b>{m.sender}</b><small>{received(m.time)}</small><span>{m.subject || "(No subject)"}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
