import { useEffect, useState } from "react"
import { TriangleAlert } from "lucide-react"

type Load = { cpu: number | null; gpu: number | null; memory: number | null; used: number | null; total: number | null }
const BUSY = 90
export function System() {
  const [load, setLoad] = useState<Load>()
  useEffect(() => {
    let stopped = false
    async function refresh() {
      if (document.hidden) return
      try {
        const response = await fetch("/api/system")
        if (!response.ok) throw Error()
        const sample = await response.json()
        if (!stopped) setLoad(sample)
      } catch {
        if (!stopped) setLoad(undefined)
      }
    }
    refresh()
    const timer = setInterval(refresh, 2000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])
  const rows = [
    { name: "CPU", value: load?.cpu, title: "Processor" },
    { name: "GPU", value: load?.gpu, title: "Busiest GPU engine" },
    { name: "RAM", value: load?.memory, title: load?.total ? `${load.used} of ${load.total} GiB` : "Memory" },
  ]
  return (
    <div className="meters">
      {rows.map(({ name, value, title }) => (
        <div key={name} title={title} className={(value ?? 0) >= BUSY ? "busy" : ""}>
          <label>{name}{(value ?? 0) >= BUSY && <TriangleAlert aria-label="High" />}</label>
          <div className="meter" role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? undefined}><i style={{ width: (value ?? 0) + "%" }} /></div>
          <strong>{value == null ? "—" : value}<small>{value == null ? "" : "%"}</small></strong>
        </div>
      ))}
    </div>
  )
}
