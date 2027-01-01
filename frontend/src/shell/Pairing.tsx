import { useEffect, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { post } from "../types"
import { Sheet } from "./overlays"

/** Shown on a device that is not linked yet. */
export function PairScreen() {
  const [pin, setPin] = useState("")
  const [match, setMatch] = useState("")
  const [error, setError] = useState("")
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    const response = await post("/api/pair", { code: pin }).catch(() => undefined)
    if (response?.ok) setMatch((await response.json()).number)
    else setError("Check the code or generate a new one on your PC.")
  }
  return (
    <main className="pair">
      <img src="/djresearch-180.png" alt="" />
      <h1>Pair with DjResearch</h1>
      {match ? (
        <>
          <h1 className="code">{match}</h1>
          <p>Approve this number on your PC within two minutes.</p>
          <button onClick={() => { setMatch(""); setPin("") }}>Start over</button>
        </>
      ) : (
        <form onSubmit={submit}>
          <p>Enter the six digits shown on your PC.</p>
          <input aria-label="Code" className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} />
          <button className="primary" disabled={pin.length !== 6}>Connect</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {!match && <p className="note-private">Paired before? A private tab forgets it when it closes. Use a normal tab, or add this page to the Home Screen and pair there.</p>}
    </main>
  )
}

type Offer = { remote: string; code: string; fingerprint?: string }
/** PC side: show the code, then compare the number. */
export function PairSheet({ back, close, tell }: { back: () => void; close: () => void; tell: (message: string) => void }) {
  const [offer, setOffer] = useState<Offer>()
  const [match, setMatch] = useState("")
  async function generate() {
    setMatch("")
    setOffer(await (await post("/admin/code")).json())
  }
  useEffect(() => {
    generate()
    const timer = setInterval(async () => {
      const response = await fetch("/admin/pending").catch(() => undefined)
      if (response?.ok) setMatch((await response.json()).number || "")
    }, 900)
    return () => clearInterval(timer)
  }, [])
  return (
    <Sheet title="Pair device" close={close}>
      {offer && !offer.remote && <p>Local mode. Start DjResearch with the private sharing script to connect your iPad.</p>}
      {offer?.remote && (
        <>
          <QRCodeSVG value={"https://" + offer.remote} marginSize={3} />
          <p>https://{offer.remote}</p>
          {match ? (
            <>
              <strong>Does your iPad show {match}?</strong>
              <button className="primary" onClick={async () => {
                const ok = (await post("/admin/approve", { code: match })).ok
                close()
                tell(ok ? "Device linked" : "Request expired")
              }}>Approve matching device</button>
            </>
          ) : (
            <>
              {offer.fingerprint && <p className="fingerprint">Verify the certificate SHA-256 before pairing<br />{offer.fingerprint}</p>}
              <h1 className="code">{offer.code}</h1>
              <p>Valid for two minutes</p>
            </>
          )}
          <button onClick={generate}>Reset pairing code</button>
        </>
      )}
      <button onClick={back}>Back to devices</button>
    </Sheet>
  )
}
