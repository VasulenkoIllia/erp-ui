import * as React from "react"

/** Значення, що змінилось `delayMs` тому й більше не змінювалось. */
export function useDebouncedValue(value: string, delayMs: number): string {
  const [settled, setSettled] = React.useState(value)
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value)
    }, delayMs)
    return () => {
      clearTimeout(timer)
    }
  }, [value, delayMs])
  return settled
}
