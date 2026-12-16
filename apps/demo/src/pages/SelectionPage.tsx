import { useState } from "react"

import { SegmentedControl } from "@/registry/erp/segmented-control"
import { LAYOUT_ICONS } from "@/registry/lib/icons"

import { PageHeader } from "./PageHeader"
import { Section } from "./Section"
import {
  ContextMenuSection,
  DataColorPickerSection,
  DataColorSection,
} from "./selection-sections"
import { useSelectionT } from "./selection-model"
import { DemoGroup } from "./selection-shared"

type View = "table" | "board" | "calendar"
type Access = "open" | "readOnly" | "closed"

function SegmentedSection() {
  const t = useSelectionT()
  const [view, setView] = useState<View>("table")
  const [scope, setScope] = useState<"all" | "mine">("all")
  const [visibility, setVisibility] = useState<"all" | "mine" | null>(null)
  const [access, setAccess] = useState<Access>("readOnly")
  const views = (["table", "board", "calendar"] as const).map((value) => {
    const Icon = LAYOUT_ICONS[value]
    return { value, Icon, label: t(`segmented.${value}`) }
  })
  const accessOptions = (["open", "readOnly", "closed"] as const).map(
    (value) => ({ value, label: t(`segmented.${value}`) }),
  )
  return (
    <Section
      title={t("segmented.title")}
      description={t("segmented.description")}
    >
      <div className="grid gap-6 @2xl:grid-cols-2">
        <DemoGroup
          label={t("segmented.view")}
          hint={t("stored", { value: view })}
        >
          {(aria) => (
            <SegmentedControl<View>
              {...aria}
              value={view}
              onValueChange={setView}
              options={views.map(({ value, Icon, label }) => ({
                value,
                label: (
                  <>
                    <Icon aria-hidden />
                    {label}
                  </>
                ),
                disabled: value === "calendar",
              }))}
            />
          )}
        </DemoGroup>
        <DemoGroup label={t("segmented.iconsOnly")}>
          {(aria) => (
            <SegmentedControl<View>
              {...aria}
              value={view}
              onValueChange={setView}
              options={views.map(({ value, Icon, label }) => ({
                value,
                label: <Icon aria-hidden />,
                ariaLabel: label,
              }))}
            />
          )}
        </DemoGroup>
        <DemoGroup
          label={t("segmented.access")}
          hint={t("stored", { value: access })}
        >
          {(aria) => (
            <SegmentedControl<Access>
              {...aria}
              value={access}
              onValueChange={setAccess}
              options={accessOptions}
            />
          )}
        </DemoGroup>
        <div className="max-w-60">
          <DemoGroup label={t("segmented.fullWidth")}>
            {(aria) => (
              <SegmentedControl<Access>
                {...aria}
                fullWidth
                value={access}
                onValueChange={setAccess}
                options={accessOptions}
              />
            )}
          </DemoGroup>
        </div>
        <DemoGroup label={t("segmented.scope")}>
          {(aria) => (
            <SegmentedControl
              {...aria}
              value={scope}
              onValueChange={setScope}
              options={[
                { value: "all", label: t("segmented.all") },
                { value: "mine", label: t("segmented.mine") },
              ]}
            />
          )}
        </DemoGroup>
        <DemoGroup label={t("segmented.readOnlyLabel")}>
          {(aria) => (
            <SegmentedControl<Access>
              {...aria}
              readOnly
              value="closed"
              options={accessOptions}
            />
          )}
        </DemoGroup>
        <DemoGroup label={t("segmented.disabled")}>
          {(aria) => (
            <SegmentedControl<Access>
              {...aria}
              disabled
              value="open"
              options={accessOptions}
            />
          )}
        </DemoGroup>
        <DemoGroup
          label={t("segmented.invalid")}
          error={visibility ? null : t("segmented.invalidError")}
          hint={visibility ? t("stored", { value: visibility }) : null}
        >
          {(aria) => (
            <SegmentedControl
              {...aria}
              value={visibility}
              onValueChange={setVisibility}
              options={[
                { value: "all", label: t("segmented.all") },
                { value: "mine", label: t("segmented.mine") },
              ]}
            />
          )}
        </DemoGroup>
      </div>
    </Section>
  )
}

export function SelectionPage() {
  const t = useSelectionT()
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} lead={t("lead")} />
      <SegmentedSection />
      <ContextMenuSection />
      <DataColorSection />
      <DataColorPickerSection />
    </div>
  )
}
