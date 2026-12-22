import {
  MonitorIcon,
  SmartphoneIcon,
  TabletIcon,
  type LucideIcon,
} from "lucide-react"

import type { ErpUiTranslate } from "@/registry/lib/i18n"

/** Пристрій сесії чи входу: значок і підпис «Chrome, Windows» (ADR-0011). Рядки — `lib/i18n-uk-security`. */
export interface SessionDevice {
  type: "desktop" | "mobile" | "tablet"
  /** «Chrome», «Safari»… */
  browser?: string
  /** «Windows», «iOS»… */
  os?: string
}

const DEVICE_ICONS: Record<SessionDevice["type"], LucideIcon> = {
  desktop: MonitorIcon,
  mobile: SmartphoneIcon,
  tablet: TabletIcon,
}

/** «Chrome, Windows»; без подробиць — тип пристрою. */
export function deviceLabel(device: SessionDevice, t: ErpUiTranslate): string {
  const parts = [device.browser, device.os].filter(Boolean)
  return parts.length
    ? parts.join(", ")
    : t(`auth.devices.types.${device.type}`)
}

export function DeviceIcon({ device }: { device: SessionDevice }) {
  const Icon = DEVICE_ICONS[device.type]
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
      <Icon aria-hidden className="size-4" />
    </span>
  )
}
