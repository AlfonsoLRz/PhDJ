import { useRef, type MouseEvent, type PointerEvent } from "react"

const HOLD_MS = 450
const SLOP = 10

/** Runs `held` after a still finger has rested for a moment. Scrolling or lifting cancels it. */
export function watchHold(e: PointerEvent, held: (x: number, y: number) => void) {
  const { pointerId, clientX, clientY } = e
  let x = clientX, y = clientY
  const stop = () => {
    clearTimeout(timer)
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", stop)
    window.removeEventListener("pointercancel", stop)
  }
  const move = (ev: globalThis.PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    x = ev.clientX
    y = ev.clientY
    if (Math.hypot(x - clientX, y - clientY) > SLOP) stop()
  }
  const timer = setTimeout(() => {
    stop()
    held(x, y)
  }, HOLD_MS)
  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", stop)
  window.addEventListener("pointercancel", stop)
}

/** Tap for the main action. Hold or right-click for the rest. */
export function usePress<T>(tap: (item: T, el: HTMLElement) => void, hold: (item: T, el: HTMLElement) => void) {
  const consumed = useRef(false)
  return (item: T) => ({
    onPointerDown(e: PointerEvent<HTMLElement>) {
      consumed.current = false
      const el = e.currentTarget
      if (e.button === 0)
        watchHold(e, () => {
          consumed.current = true
          hold(item, el)
        })
    },
    onClick(e: MouseEvent<HTMLElement>) {
      if (!consumed.current) tap(item, e.currentTarget)
      consumed.current = false
    },
    onContextMenu(e: MouseEvent<HTMLElement>) {
      e.preventDefault()
      if (!consumed.current) hold(item, e.currentTarget)
    },
  })
}

/** Some touch browsers suppress the compatibility click right after a drag, so act on touchend. Use as a ref. */
export function touchTap(button: HTMLButtonElement | null) {
  if (!button) return
  function end(e: TouchEvent) {
    const point = e.changedTouches[0]
    if (!point || e.touches.length || !e.cancelable || button!.disabled) return
    if (button!.contains(document.elementFromPoint(point.clientX, point.clientY))) {
      e.preventDefault()
      button!.click()
    }
  }
  button.addEventListener("touchend", end, { passive: false })
  return () => button.removeEventListener("touchend", end)
}
