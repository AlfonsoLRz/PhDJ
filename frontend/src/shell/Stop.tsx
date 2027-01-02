import { useState } from "react"
import { post } from "../types"
import { Sheet } from "./overlays"

/** Only on the PC: a tablet could not start it again. */
export function StopSheet({ close, stopped }: { close: () => void; stopped: () => void }) {
  const [failed, setFailed] = useState(false)
  async function stop() {
    const ok = await post("/admin/stop").then((r) => r.ok, () => false)
    if (!ok) return setFailed(true)
    close()
    stopped()
    // Works in the window of the desktop icon. A browser tab may refuse, and then shows the screen below.
    window.close()
  }
  return (
    <Sheet title="Stop PhDJ" close={close}>
      <p>Your iPad disconnects and nothing keeps running in the background. Open the PhDJ icon on your desktop to start it again.</p>
      <button className="primary" onClick={stop}>Stop PhDJ</button>
      {failed && <p role="alert">Could not stop it.</p>}
    </Sheet>
  )
}

export function StoppedScreen() {
  return (
    <main className="pair">
      <img src="/phdj-180.png" alt="" />
      <h1>PhDJ is stopped</h1>
      <p>Open the PhDJ icon on your desktop to start it again.</p>
    </main>
  )
}
