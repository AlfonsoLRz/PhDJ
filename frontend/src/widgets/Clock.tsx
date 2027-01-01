import { clockTime, useNow } from "../hooks/useNow"

export function Clock() {
  const now = useNow()
  return (
    <div className="clock">
      <time>{clockTime(now)}</time>
      <span><b>{now.toLocaleDateString(undefined, { weekday: "long" })}</b> {now.toLocaleDateString(undefined, { month: "long", day: "numeric" })}</span>
    </div>
  )
}
