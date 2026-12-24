/**
 * Віртуальні рядки форми у вікні сторінки (UI05b, ADR-0060): `erp/repeating-rows` понад поріг малює
 * лише рядки на екрані й поруч. Прокручується сама сторінка, а не вкладена область: форма на сторінці
 * з `erp/save-bar` лишається звичайною формою, і на телефоні немає прокрутки в прокрутці.
 *
 * - Рядки, що лишаються в DOM поза екраном (`keep`, `keepLive`): у фокусі, куди зараз піде фокус, з
 *   першою помилкою. Порядок у DOM — порядок рядків.
 * - Список усередині власної прокрутки (діалог, шторка): вікно сторінки там не прокручується, тож
 *   малюються всі рядки.
 * - Висота рядка вимірюється; невиміряні рахуються за середньою з виміряних: таблиця й картки мають
 *   різну висоту, і одна оцінка на обидві не годиться.
 * - Відступ списку від верху сторінки (`scrollMargin`) міряється знову, коли змінюється висота сторінки:
 *   над рядками з'являється зведення помилок чи повідомлення.
 * - До порога в DOM усі рядки: хук запам'ятовує їхні висоти й відступ списку, і на порозі перший кадр
 *   віртуального списку ставить рядки там, де вони вже стоять. З оцінкою замість висот сторінка з
 *   картками на телефоні коротшала б на тисячі пікселів, прокрутка стрибала б угору до перших рядків, а
 *   новий рядок у фокусі опинявся б за екраном. Віртуальний рядок — рядок разом із проміжком списку: він
 *   стоїть абсолютно, і проміжок — його нижній відступ.
 */
import * as React from "react"
import {
  defaultRangeExtractor,
  measureElement,
  useWindowVirtualizer,
  type Range,
} from "@tanstack/react-virtual"

export interface WindowRowsOptions {
  count: number
  /** false — усі рядки в DOM (`items: null`), як і у вкладеній прокрутці. */
  enabled: boolean
  /**
   * Список рядків. До порога його діти — рядки по одному в порядку індексів, а проміжок між ними
   * (`row-gap`) дорівнює нижньому відступу віртуального рядка: з них хук бере висоти для порога.
   */
  listRef: React.RefObject<HTMLElement | null>
  /** Ключ рядка: виміряна висота йде за рядком, коли над ним вставили чи вилучили інший. */
  getItemKey: (index: number) => React.Key
  /** Рядки поза екраном, які лишаються в DOM, зі стану: зміна набору перераховує діапазон. */
  keep: readonly number[]
  /** Те саме з refs: читається, коли діапазон перераховується (прокрутка, зміна кількості). */
  keepLive: () => readonly number[]
  /** Висота рядка до першого виміру, px. */
  estimateSize: number
}

/**
 * Рядків над і під екраном. Одного досить, щоб Tab з останнього видимого рядка потрапив у наступний; більше
 * — дорожча кожна дія з рядками: зсув індексу перепідписує всі поля намальованих рядків на форму.
 */
const OVERSCAN = 1

/** Предок із власною вертикальною прокруткою, яка вже прокручується. */
function hasScrollParent(element: HTMLElement) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node === document.body) return false
    const { overflowY } = getComputedStyle(node)
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight
    )
      return true
  }
  return false
}

/** Видимий діапазон і рядки, що лишаються в DOM, без повторів і в порядку рядків. */
const withKept = (visible: readonly number[], kept: readonly number[]) =>
  [...new Set([...visible, ...kept])].sort((a, b) => a - b)

/** Остання висота кожного рядка за ключем і їхня сума: середня рахується з рядків, а не з вимірів. */
interface MeasuredRows {
  readonly sizes: Map<React.Key, number>
  total: number
}

function rememberSize(measured: MeasuredRows, key: React.Key, size: number) {
  measured.total += size - (measured.sizes.get(key) ?? 0)
  measured.sizes.set(key, size)
}

/**
 * Висоти рядків, поки в DOM усі рядки по порядку: з проміжком списку й округлені, як TanStack Virtual
 * округлює виміряний віртуальний рядок. Набір збирається заново: вилучені рядки не тягнуть середню. Рядок
 * без розкладки (висота 0) пропускається.
 */
function rememberPlainRows(
  list: HTMLElement,
  getItemKey: (index: number) => React.Key,
  measured: MeasuredRows,
) {
  const gap = Number.parseFloat(getComputedStyle(list).rowGap) || 0
  measured.sizes.clear()
  measured.total = 0
  Array.from(list.children).forEach((row, index) => {
    const { height } = row.getBoundingClientRect()
    if (height > 0)
      rememberSize(measured, getItemKey(index), Math.round(height + gap))
  })
}

/** Новий відступ списку від верху сторінки; зсув менше пікселя лишає старий, без нового рендера. */
const nextMargin = (list: HTMLElement) => {
  const margin = list.getBoundingClientRect().top + window.scrollY
  return (current: number) =>
    Math.abs(current - margin) < 1 ? current : margin
}

/**
 * До порога: висоти рядків і відступ списку для першого кадру віртуального списку. ResizeObserver кличе
 * після розкладки, тож читання розмірів не розкладає сторінку вдруге. Підписка оновлюється з кожною
 * зміною складу рядків (`getItemKey`) і одразу перемірює їх.
 */
function useRowsBeforeThreshold(
  enabled: boolean,
  listRef: React.RefObject<HTMLElement | null>,
  getItemKey: (index: number) => React.Key,
  measured: React.RefObject<MeasuredRows>,
  setScrollMargin: React.Dispatch<React.SetStateAction<number>>,
) {
  React.useLayoutEffect(() => {
    const list = listRef.current
    if (enabled || !list || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => {
      rememberPlainRows(list, getItemKey, measured.current)
      setScrollMargin(nextMargin(list))
    })
    observer.observe(list)
    // Над рядками з'являється зведення помилок: список зсувається, а його розмір той самий.
    observer.observe(document.body)
    return () => {
      observer.disconnect()
    }
  }, [enabled, getItemKey, listRef, measured, setScrollMargin])
}

export function useWindowRows({
  count,
  enabled,
  listRef,
  getItemKey,
  keep,
  keepLive,
  estimateSize,
}: WindowRowsOptions) {
  const [isNested, setIsNested] = React.useState(false)
  const isActive = enabled && !isNested
  const [scrollMargin, setScrollMargin] = React.useState(0)
  React.useLayoutEffect(() => {
    const list = listRef.current
    if (!isActive || !list) return
    const update = () => {
      // Висота рядків спершу оцінна: контейнер може почати прокручуватись, коли рядки виміряно.
      if (hasScrollParent(list)) {
        setIsNested(true)
        return
      }
      setScrollMargin(nextMargin(list))
    }
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    // У вкладеній прокрутці розмір body не змінюється, а розмір списку — так.
    observer.observe(list)
    return () => {
      observer.disconnect()
    }
  }, [isActive, listRef])

  const measured = React.useRef<MeasuredRows>({ sizes: new Map(), total: 0 })
  useRowsBeforeThreshold(
    enabled,
    listRef,
    getItemKey,
    measured,
    setScrollMargin,
  )
  const rangeExtractor = React.useCallback(
    (range: Range) =>
      withKept(
        defaultRangeExtractor(range),
        [...keep, ...keepLive()].filter(
          (index) => index >= 0 && index < range.count,
        ),
      ),
    [keep, keepLive],
  )
  const virtualizer = useWindowVirtualizer<HTMLLIElement>({
    count: isActive ? count : 0,
    enabled: isActive,
    getItemKey,
    // Рядок, виміряний до порога, — своя висота; решта — середня з виміряних.
    estimateSize: (index) => {
      const { sizes, total } = measured.current
      return (
        sizes.get(getItemKey(index)) ??
        (sizes.size ? total / sizes.size : estimateSize)
      )
    },
    measureElement: (element, entry, instance) => {
      const size = measureElement(element, entry, instance)
      rememberSize(
        measured.current,
        getItemKey(instance.indexFromElement(element)),
        size,
      )
      return size
    },
    overscan: OVERSCAN,
    scrollMargin,
    rangeExtractor,
    // Без розміру вікна перший кадр після ввімкнення не має діапазону й не малює навіть закріплених
    // рядків: сотий доданий рядок не отримав би фокус.
    initialRect:
      typeof window === "undefined"
        ? undefined
        : { width: window.innerWidth, height: window.innerHeight },
  })
  return {
    /** null — віртуалізації немає, малюються всі рядки. */
    items: isActive ? virtualizer.getVirtualItems() : null,
    totalSize: virtualizer.getTotalSize(),
    /** Зсув рядка всередині списку: `start` рахується від верху сторінки. */
    offsetOf: (start: number) => start - scrollMargin,
    measureElement: virtualizer.measureElement,
  }
}
