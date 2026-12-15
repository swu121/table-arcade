import { useEffect, useRef } from 'react'

// Table numbers belong to staff, so the way to them is a deliberate hold rather
// than anything a guest can hit by accident.
//
// A tap on the same control is the guest's half, when the caller wants one.
// The pointer-up that ends a hold also fires a click, so a hold that went all
// the way through swallows the tap behind it — otherwise reassigning a tablet
// would open the guest's leave dialog on the way out.
export function useHold(onHold, { ms = 1200, onTap } = {}) {
  const timer = useRef(null)
  const fired = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  const stop = () => clearTimeout(timer.current)

  return {
    onPointerDown: () => {
      stop()
      fired.current = false
      timer.current = setTimeout(() => {
        fired.current = true
        onHold()
      }, ms)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (event) => event.preventDefault(),
    onClick: () => {
      if (!fired.current) onTap?.()
    }
  }
}
