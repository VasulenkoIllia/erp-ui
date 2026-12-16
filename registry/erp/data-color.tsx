import * as React from "react"

import { isDataColor, type DataColor } from "@/registry/lib/data-colors"
import { cn } from "@/registry/lib/utils"
import { Badge } from "@/registry/ui/badge"

/**
 * Колір із даних (ADR-0118): колір послуги, пріоритету, мітки з набору кіта (`lib/data-colors`).
 *
 * - `DataColorDot` — кружечок поруч із назвою запису; прикраса, назва — у тексті поруч (колір не єдина ознака,
 *   WCAG 1.4.1). З фоном сторінки, картки й меню ≥ 3:1 у світлій і темній темі.
 * - `DataColorBadge` — мітка: м'який фон кольору, текст його ж кольором (≥ 4.5:1) і кружечок попереду; довгий
 *   підпис обрізається трикрапкою, повний — у `title` і для скрінрідера.
 * - Невідома назва (старий запис, колір поза набором) — сірий, без помилки.
 */

const DOT: Record<DataColor, string> = {
  gray: "bg-data-gray",
  brown: "bg-data-brown",
  orange: "bg-data-orange",
  yellow: "bg-data-yellow",
  green: "bg-data-green",
  teal: "bg-data-teal",
  blue: "bg-data-blue",
  purple: "bg-data-purple",
  pink: "bg-data-pink",
  red: "bg-data-red",
}

const LABEL: Record<DataColor, string> = {
  gray: "bg-data-gray-soft text-data-gray-foreground",
  brown: "bg-data-brown-soft text-data-brown-foreground",
  orange: "bg-data-orange-soft text-data-orange-foreground",
  yellow: "bg-data-yellow-soft text-data-yellow-foreground",
  green: "bg-data-green-soft text-data-green-foreground",
  teal: "bg-data-teal-soft text-data-teal-foreground",
  blue: "bg-data-blue-soft text-data-blue-foreground",
  purple: "bg-data-purple-soft text-data-purple-foreground",
  pink: "bg-data-pink-soft text-data-pink-foreground",
  red: "bg-data-red-soft text-data-red-foreground",
}

/** Колір із даних або сірий, якщо назви в наборі немає. */
function dataColorOf(color: string | null | undefined): DataColor {
  return isDataColor(color) ? color : "gray"
}

/** Клас заливки кружечка кольору: для свого елемента, як-от кружечок у виборі кольору. */
function dataColorFill(color: DataColor): string {
  return DOT[color]
}

type DataColorProps = Omit<React.ComponentProps<"span">, "color"> & {
  /** Назва кольору з даних (`DataColor`); невідома — сірий. */
  color: string | null | undefined
}

function DataColorDot({ color, className, ...props }: DataColorProps) {
  const resolved = dataColorOf(color)
  return (
    <span
      aria-hidden
      data-slot="data-color-dot"
      data-color={resolved}
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full forced-colors:border",
        DOT[resolved],
        className,
      )}
      {...props}
    />
  )
}

function DataColorBadge({
  color,
  className,
  children,
  title,
  ...props
}: DataColorProps) {
  const resolved = dataColorOf(color)
  return (
    <Badge
      variant="secondary"
      data-slot="data-color-badge"
      data-color={resolved}
      title={title ?? (typeof children === "string" ? children : undefined)}
      className={cn("max-w-full min-w-0 shrink", LABEL[resolved], className)}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 shrink-0 rounded-full forced-colors:border",
          DOT[resolved],
        )}
      />
      <span className="truncate">{children}</span>
    </Badge>
  )
}

export { DataColorBadge, DataColorDot, dataColorFill }
