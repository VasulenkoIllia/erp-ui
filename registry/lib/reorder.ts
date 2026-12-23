/**
 * Порядок елементів, які людина переставляє (фото, колонки дошки; ADR-0103, ADR-0122): чисті функції без React.
 */

/** Місце елемента з `from`, який кинули перед елементом `over` чи після нього: решта зсувається на його місце. */
export function dropIndex(
  from: number,
  over: number,
  edge: "before" | "after",
): number {
  const target = edge === "before" ? over : over + 1
  return target > from ? target - 1 : target
}

/**
 * Список, у якому елемент з місця `from` стоїть на місці `to` (поза межами — на краю). Немає такого елемента, зокрема
 * `from` = -1 від `findIndex`, — той самий порядок.
 */
export function moveItem<T>(
  items: readonly T[],
  from: number,
  to: number,
): T[] {
  const moved = [...items]
  if (from < 0) return moved
  const [item] = moved.splice(from, 1)
  if (item !== undefined)
    moved.splice(Math.min(Math.max(to, 0), moved.length), 0, item)
  return moved
}
