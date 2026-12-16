import { Fragment, useState } from "react"

import { DataColorBadge, DataColorDot } from "@/registry/erp/data-color"
import { DataColorPicker } from "@/registry/erp/data-color-picker"
import { DATA_COLORS, type DataColor } from "@/registry/lib/data-colors"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukDataColors } from "@/registry/lib/i18n-uk-data-colors"
import { ACTION_ICONS } from "@/registry/lib/icons"
import { Button } from "@/registry/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/registry/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/registry/ui/dropdown-menu"

import { Section } from "./Section"
import { useSelectionT } from "./selection-model"
import { DemoGroup } from "./selection-shared"

const INVOICES = ["РАХ-2026-0012", "РАХ-2026-0013", "РАХ-2026-0014"] as const

/** Дії рядка — один перелік для кнопки «⋯» і контекстного меню: меню правим кліком лише повторює видимі. */
const ROW_ACTIONS = ["open", "duplicate", "archive", "delete"] as const
type RowAction = (typeof ROW_ACTIONS)[number]

function RowMenuItems({
  kind,
  onAction,
}: {
  kind: "dropdown" | "context"
  onAction: (action: RowAction) => void
}) {
  const t = useSelectionT()
  const Item = kind === "dropdown" ? DropdownMenuItem : ContextMenuItem
  const Separator =
    kind === "dropdown" ? DropdownMenuSeparator : ContextMenuSeparator
  return ROW_ACTIONS.map((action) => (
    <Fragment key={action}>
      {action === "delete" ? <Separator /> : null}
      <Item
        variant={action === "delete" ? "destructive" : "default"}
        disabled={action === "archive"}
        onClick={() => {
          onAction(action)
        }}
      >
        {t(`contextMenu.${action}`)}
      </Item>
    </Fragment>
  ))
}

export function ContextMenuSection() {
  const t = useSelectionT()
  const [last, setLast] = useState<{ action: RowAction; name: string }>()
  const MoreIcon = ACTION_ICONS.more
  return (
    <Section
      title={t("contextMenu.title")}
      description={t("contextMenu.description")}
    >
      <ul
        aria-label={t("contextMenu.list")}
        className="divide-y rounded-lg border"
      >
        {INVOICES.map((name) => {
          const onAction = (action: RowAction) => {
            setLast({ action, name })
          }
          return (
            <li key={name}>
              <ContextMenu>
                <ContextMenuTrigger className="flex min-h-row items-center justify-between gap-3 px-3 py-1 tabular-nums">
                  {name}
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("contextMenu.more", { name })}
                        />
                      }
                    >
                      <MoreIcon aria-hidden />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-auto">
                      <RowMenuItems kind="dropdown" onAction={onAction} />
                    </DropdownMenuContent>
                  </DropdownMenu>
                </ContextMenuTrigger>
                <ContextMenuContent
                  aria-label={t("contextMenu.more", { name })}
                >
                  <RowMenuItems kind="context" onAction={onAction} />
                </ContextMenuContent>
              </ContextMenu>
            </li>
          )
        })}
      </ul>
      <p role="status" className="text-sm text-muted-foreground">
        {last
          ? t("contextMenu.done", {
              action: t(`contextMenu.${last.action}`),
              name: last.name,
            })
          : t("contextMenu.none")}
      </p>
    </Section>
  )
}

type Service = "consulting" | "bookkeeping" | "reports" | "payroll" | "audit"

const SERVICES: readonly { key: Service; color: string }[] = [
  { key: "consulting", color: "blue" },
  { key: "bookkeeping", color: "green" },
  { key: "reports", color: "orange" },
  { key: "payroll", color: "purple" },
  // Колір поза набором кіта (старий запис проекту): показ сірим, без помилки.
  { key: "audit", color: "#3355dd" }, // erp-ui: allow-raw-value — код кольору як дані, які кіт не показує
]

export function DataColorSection() {
  const t = useSelectionT()
  const kitT = useErpUiT(ukDataColors)
  return (
    <Section title={t("colors.title")} description={t("colors.description")}>
      <div className="grid gap-6 @2xl:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-medium">{t("colors.services")}</h3>
          <ul className="space-y-1.5">
            {SERVICES.map(({ key, color }) => (
              <li key={key} className="flex items-center gap-2 text-sm">
                <DataColorDot color={color} />
                {t(`services.${key}`)}
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{t("colors.unknown")}</p>
        </div>
        <div className="min-w-0 space-y-2">
          <h3 className="text-sm font-medium">{t("colors.badges")}</h3>
          <ul className="flex flex-wrap gap-1.5">
            {DATA_COLORS.map((color) => (
              <li key={color} className="flex">
                <DataColorBadge color={color}>
                  {kitT(`dataColors.${color}`)}
                </DataColorBadge>
              </li>
            ))}
          </ul>
          <div className="max-w-56">
            <DataColorBadge color="teal">{t("colors.long")}</DataColorBadge>
          </div>
        </div>
      </div>
    </Section>
  )
}

export function DataColorPickerSection() {
  const t = useSelectionT()
  const [color, setColor] = useState<DataColor>("blue")
  const [priority, setPriority] = useState<DataColor | null>(null)
  return (
    <Section title={t("picker.title")} description={t("picker.description")}>
      <div className="grid gap-6 @2xl:grid-cols-2">
        <DemoGroup
          label={t("picker.label")}
          hint={t("stored", { value: color })}
        >
          {(aria) => (
            <DataColorPicker {...aria} value={color} onValueChange={setColor} />
          )}
        </DemoGroup>
        <DemoGroup
          label={t("picker.invalid")}
          error={priority ? null : t("picker.required")}
          hint={priority ? t("stored", { value: priority }) : null}
        >
          {(aria) => (
            <DataColorPicker
              {...aria}
              value={priority}
              onValueChange={setPriority}
            />
          )}
        </DemoGroup>
        <DemoGroup label={t("picker.readOnly")}>
          {(aria) => <DataColorPicker {...aria} readOnly value="green" />}
        </DemoGroup>
        <DemoGroup label={t("picker.disabled")}>
          {(aria) => <DataColorPicker {...aria} disabled value="red" />}
        </DemoGroup>
      </div>
    </Section>
  )
}
