import { useId, useState, type ReactNode } from "react"

import { PalettePicker } from "@/registry/erp/palette-picker"
import { ProjectPalette } from "@/registry/erp/project-palette"
import { SegmentedControl } from "@/registry/erp/segmented-control"
import { UserMenu, type MenuUser } from "@/registry/erp/user-menu"
import type { Palette } from "@/registry/lib/appearance"
import { FieldError } from "@/registry/ui/field"

import { PageHeader } from "./PageHeader"
import { Section } from "./Section"
import {
  SAVE_MODES,
  useLightAppearanceT,
  useServerPalette,
  type SaveMode,
} from "./light-appearance-model"

const PERSON: MenuUser = {
  name: "Леся Гончар",
  email: "lesia@zoriana.example",
}

function State({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </div>
  )
}

/** Вибір палітри окремо, без збереження: своя форма чи майстер. */
function PickerSection() {
  const t = useLightAppearanceT()
  const id = useId()
  const [palette, setPalette] = useState<Palette | null>(null)
  return (
    <Section title={t("picker.title")} description={t("picker.description")}>
      <State title={t("picker.empty")}>
        <PalettePicker
          aria-label={t("picker.empty")}
          value={palette}
          onValueChange={setPalette}
        />
      </State>
      <State title={t("picker.readOnly")}>
        <PalettePicker
          aria-label={t("picker.readOnly")}
          defaultValue="teal"
          readOnly
        />
      </State>
      <State title={t("picker.disabled")}>
        <PalettePicker
          aria-label={t("picker.disabled")}
          defaultValue="terracotta"
          disabled
        />
      </State>
      <State title={t("picker.invalid")}>
        <PalettePicker
          aria-label={t("picker.invalid")}
          aria-invalid
          aria-describedby={id}
        />
        <FieldError id={id}>{t("picker.invalidText")}</FieldError>
      </State>
    </Section>
  )
}

/**
 * Легкий набір у демо, палітра проекту (ADR-0121): розділ адміністратора, «Як у проекті» в меню людини, стани.
 * Сервер — у сторінці (`light-appearance-model`), без моків і шару даних кіта.
 */
export function LightAppearancePage() {
  const t = useLightAppearanceT()
  const [mode, setMode] = useState<SaveMode>("works")
  const server = useServerPalette(mode, t("project.limit"))
  const [retries, setRetries] = useState(0)
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} lead={t("lead")} />
      <Section
        title={t("project.title")}
        description={t("project.description")}
      >
        <SegmentedControl<SaveMode>
          aria-label={t("project.modeLabel")}
          value={mode}
          onValueChange={setMode}
          options={SAVE_MODES.map((value) => ({
            value,
            label: t(`project.modes.${value}`),
          }))}
        />
        <ProjectPalette value={server.palette} onSave={server.save} />
      </Section>
      <Section title={t("menu.title")} description={t("menu.description")}>
        <UserMenu user={PERSON} showProjectPalette />
      </Section>
      <Section title={t("states.title")}>
        <State title={t("states.denied")}>
          <ProjectPalette
            value={server.palette}
            onSave={server.save}
            deniedReason={t("states.deniedReason")}
          />
        </State>
        <State title={t("states.loading")}>
          <ProjectPalette value={undefined} onSave={server.save} />
        </State>
        <State title={t("states.error")}>
          <ProjectPalette
            value={undefined}
            isError
            onRetry={() => {
              setRetries((count) => count + 1)
            }}
            onSave={server.save}
          />
          <p role="status" className="text-sm text-muted-foreground">
            {retries ? t("states.retried", { count: retries }) : null}
          </p>
        </State>
      </Section>
      <PickerSection />
    </div>
  )
}
