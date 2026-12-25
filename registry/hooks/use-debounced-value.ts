import * as React from "react"

/** Значення, що змінилось `delayMs` тому й більше не змінювалось. Об'єкт має бути сталим між рендерами (`useMemo`). */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = React.useState(() => value)
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(() => value)
    }, delayMs)
    return () => {
      clearTimeout(timer)
    }
  }, [value, delayMs])
  return settled
}
