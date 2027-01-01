import { useEffect, useState } from "react"
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, MapPin, Moon, Snowflake, Sun } from "lucide-react"
import { stored } from "../types"
import type { Size } from "../board/grid"
import { Sheet } from "../shell/overlays"

type City = { name: string; country: string; admin1?: string; latitude: number; longitude: number }
type Point = { time: string; temperature_2m: number; weather_code: number; is_day: number }
type Forecast = { current: Point; hourly: { [K in keyof Point]: Point[K][] } }

function condition(code: number, day: number) {
  if (code === 0) return day ? (["Clear", Sun] as const) : (["Clear", Moon] as const)
  if (code < 3) return ["Partly cloudy", CloudSun] as const
  if (code < 45) return ["Cloudy", Cloud] as const
  if (code < 50) return ["Fog", CloudFog] as const
  if (code >= 95) return ["Thunderstorms", CloudLightning] as const
  if ((code >= 71 && code <= 77) || code >= 85) return ["Snow", Snowflake] as const
  return ["Rain", CloudRain] as const
}

function useForecast(city: City | null) {
  const [forecast, setForecast] = useState<Forecast>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    setForecast(undefined)
    fail(false)
    if (!city) return
    const abort = new AbortController()
    async function load(c: City) {
      try {
        const fields = "temperature_2m,weather_code,is_day"
        const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + c.latitude + "&longitude=" + c.longitude + "&timezone=auto&forecast_days=2&current=" + fields + "&hourly=" + fields, { signal: abort.signal, referrerPolicy: "no-referrer" })
        if (!response.ok) throw Error()
        const next = await response.json()
        if (!next.current || !next.hourly?.time) throw Error()
        setForecast(next)
        fail(false)
      } catch {
        if (!abort.signal.aborted) fail(true)
      }
    }
    load(city)
    const timer = setInterval(() => load(city), 900000)
    return () => {
      abort.abort()
      clearInterval(timer)
    }
  }, [city])
  return { forecast, failed }
}

export function Weather({ size }: { size: Size }) {
  const [city, setCity] = useState<City | null>(() => stored<City | null>("desk.city", null))
  const [picking, pick] = useState(false)
  const { forecast, failed } = useForecast(city)
  function choose(next: City | null) {
    setCity(next)
    if (next) localStorage.setItem("desk.city", JSON.stringify(next))
    else localStorage.removeItem("desk.city")
    pick(false)
  }
  const now = forecast?.current
  const [label, Icon] = condition(now?.weather_code ?? 2, now?.is_day ?? 1)
  const hours: number[] = []
  if (forecast && size.h >= 120) {
    const first = forecast.hourly.time.findIndex((t) => t > forecast.current.time)
    const count = Math.max(3, Math.min(8, Math.floor((size.w - 28) / 50)))
    for (let i = 0; i < count; i++) if (forecast.hourly.time[first + i * 2]) hours.push(first + i * 2)
  }
  return (
    <>
      <button className="weather" aria-label="Choose weather city" onClick={() => pick(true)}>
        <div className="weather-now">
          <Icon />
          {now && <strong>{Math.round(now.temperature_2m)}°</strong>}
          <div><b>{city?.name || "Weather"}</b><span>{!city ? "Choose a city" : now ? label : failed ? "Forecast unavailable" : "Loading…"}</span></div>
          {!city && <MapPin className="pin" />}
        </div>
        {hours.length > 0 && (
          <div className="hours">
            {hours.map((n) => {
              const [name, Glyph] = condition(forecast!.hourly.weather_code[n], forecast!.hourly.is_day[n])
              return <div key={n}><small>{forecast!.hourly.time[n].slice(-5, -3)}h</small><Glyph aria-label={name} /><b>{Math.round(forecast!.hourly.temperature_2m[n])}°</b></div>
            })}
          </div>
        )}
      </button>
      {picking && <CitySheet city={city} choose={choose} close={() => pick(false)} />}
    </>
  )
}

function CitySheet({ city, choose, close }: { city: City | null; choose: (c: City | null) => void; close: () => void }) {
  const [query, setQuery] = useState("")
  const [cities, setCities] = useState<City[]>([])
  const [info, tell] = useState("")
  async function find(e: React.FormEvent) {
    e.preventDefault()
    tell("Looking up cities…")
    setCities([])
    try {
      const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=5&name=" + encodeURIComponent(query.trim()), { referrerPolicy: "no-referrer" })
      if (!response.ok) throw Error()
      const data = await response.json()
      setCities(data.results || [])
      tell(data.results?.length ? "" : "No cities found")
    } catch {
      tell("City lookup unavailable. Try again.")
    }
  }
  return (
    <Sheet title="Weather" close={close}>
      <form className="search" onSubmit={find}>
        <input required minLength={2} placeholder="City" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="primary">Search</button>
      </form>
      {info && <p role="status">{info}</p>}
      <div className="list">{cities.map((c) => <button key={c.latitude + ":" + c.longitude} onClick={() => choose(c)}><span>{[c.name, c.admin1, c.country].filter(Boolean).join(", ")}</span></button>)}</div>
      {city && <button onClick={() => choose(null)}>Clear city</button>}
      <p>City searches and the chosen coordinates go to <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>. Saved on this device.</p>
    </Sheet>
  )
}
