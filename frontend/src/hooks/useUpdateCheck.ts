import { useEffect, useState } from "react"

/** SignalR reconnects without replacing the JavaScript already running in Safari, so look for a newer build. */
export function useUpdateCheck(online: boolean) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const selector = 'script[type="module"][src]'
    const loaded = document.querySelector(selector)?.getAttribute("src")
    let checking = false
    async function check() {
      if (!loaded || document.hidden || checking) return
      checking = true
      try {
        const response = await fetch("/", { cache: "no-store" })
        if (!response.ok) return
        const page = new DOMParser().parseFromString(await response.text(), "text/html")
        const latest = page.querySelector(selector)?.getAttribute("src")
        if (latest) setReady(latest !== loaded)
      } catch {
        // The companion may still be restarting. Retry on the next interval.
      } finally {
        checking = false
      }
    }
    check()
    const timer = setInterval(check, 60000)
    document.addEventListener("visibilitychange", check)
    window.addEventListener("pageshow", check)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("pageshow", check)
    }
  }, [online])
  return ready
}
