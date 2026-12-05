import * as React from "react"

/** True from the `lg` breakpoint up — where the sidebar replaces the tab bar. */
export function useIsDesktop() {
  const [desktop, setDesktop] = React.useState(false)
  React.useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)")
    const update = () => setDesktop(mql.matches)
    update()
    mql.addEventListener("change", update)
    return () => mql.removeEventListener("change", update)
  }, [])
  return desktop
}
