import { useState } from "react"
import { Check, ListTodo, Plus, X } from "lucide-react"
import { onPc, post, type Act, type Task } from "../types"

/** Written on the PC, ticked off anywhere. A ticked task goes away on its own after half an hour. */
export function Tasks({ tasks, act, tell }: { tasks: Task[]; act: Act; tell: (message: string) => void }) {
  const [draft, setDraft] = useState("")
  const open = tasks.filter((t) => t.left === null).length
  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.trim()) return
    const ok = await post("/admin/tasks", { text: draft }).then((r) => r.ok, () => false)
    if (ok) setDraft("")
    else tell("Could not add the task")
  }
  return (
    <>
      <div className="tasks-head"><ListTodo /><b>Tasks</b>{open > 0 && <em>{open}</em>}</div>
      <div className="tasks">
        {tasks.map((t) => (
          <div key={t.id} className={t.left === null ? "" : "done"}>
            <button role="checkbox" aria-checked={t.left !== null} aria-label={t.text} onClick={() => act("task", t.id, t.left === null ? 1 : 0)}>
              <i>{t.left !== null && <Check />}</i>
              <span>{t.text}</span>
              {t.left !== null && <small>{t.left} min</small>}
            </button>
            {onPc && <button className="drop" aria-label={"Delete " + t.text} onClick={() => post("/admin/tasks/" + t.id, undefined, "DELETE").catch(() => tell("Could not delete the task"))}><X /></button>}
          </div>
        ))}
        {!tasks.length && <p className="hint">{onPc ? "Nothing to do. Add a task below." : "Nothing to do. Add tasks on your PC."}</p>}
      </div>
      {onPc && (
        <form className="tasks-add" onSubmit={add}>
          <input aria-label="New task" placeholder="New task" maxLength={200} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="icon" aria-label="Add task" disabled={!draft.trim()}><Plus /></button>
        </form>
      )}
    </>
  )
}
