import * as React from "react"
import { toast } from "sonner"

import { DeniedAction } from "@/registry/erp/denied-action"
import { PageState, SectionSkeleton } from "@/registry/erp/page-state"
import { PalettePicker } from "@/registry/erp/palette-picker"
import {
  usePaletteChoice,
  useProjectPalette,
} from "@/registry/hooks/use-project-palette"
import { useRequest } from "@/registry/hooks/use-request"
import {
  previewPalette,
  setProjectPalette,
  type Palette,
} from "@/registry/lib/appearance"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukProjectPalette } from "@/registry/lib/i18n-uk-project-palette"
import type { RequestFailure } from "@/registry/lib/request-failure"
import { Alert, AlertDescription } from "@/registry/ui/alert"
import { Button } from "@/registry/ui/button"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Палітра проекту (SPEC §6.2, ADR-0121): розділ сторінки налаштувань, де адміністратор обирає одну з п'яти палітр
 * кіта для всіх. Без ra-core: палітру й запит дає проект зі свого сервера.
 *
 *   <ProjectPalette
 *     value={settings ? (settings.palette ?? null) : undefined}
 *     onSave={(palette) => saveSettings({ palette })}
 *   />
 *
 * - Вибір одразу видно на сторінці, але лише в адміністратора; «Зберегти для всіх» надсилає його на сервер, «Скасувати»
 *   чи перехід на іншу сторінку повертає, як було.
 * - Адміністратор обрав собі свою палітру (`erp/user-menu`) — палітра проекту на його екрані не діє: розділ каже про це
 *   й пропонує «Показувати мені палітру проекту». Сам нічого не скидає.
 * - Відмова — `RequestFailure` чи кинута помилка: причина над кнопками, вибір лишається; перейшли на іншу сторінку, не
 *   дочекавшись, — сповіщенням. Зберегли — `value` перечитує
 *   проект; решті людей палітру дає `useProjectPalette` у корені застосунку.
 * - Стани: вантажиться (`value` ще `undefined`), не завантажилось (`isError`), без права (`deniedReason`), зберігається,
 *   відмова, збережено. Право перевіряє й сервер: розділ — лише зручність.
 */
export interface ProjectPaletteProps {
  /** Палітра з сервера; `undefined` — ще вантажиться, `null` — не обирали: діє типова (`initAppearance`). */
  value: string | null | undefined
  /** Налаштування не завантажились: стан помилки з «Спробувати ще» (`onRetry`). */
  isError?: boolean
  onRetry?: () => void
  /** Зберегти на сервері для всіх. */
  onSave: (palette: Palette) => Promise<RequestFailure | undefined | void>
  /** Чому змінити не можна: «Доступно для ролі «Адміністратор»» (SPEC §8.4). */
  deniedReason?: string
}

export function ProjectPalette({
  value,
  isError = false,
  onRetry,
  onSave,
  deniedReason,
}: ProjectPaletteProps) {
  // Розділ може стояти на сторінці, що перечитує налаштування сама, тож значення застосовує й він.
  useProjectPalette(value)
  if (value !== undefined)
    return <PaletteForm onSave={onSave} deniedReason={deniedReason} />
  if (isError)
    return <PageState kind="error" className="min-h-40" onRetry={onRetry} />
  return <SectionSkeleton rows={2} />
}

function PaletteForm({
  onSave,
  deniedReason,
}: Pick<ProjectPaletteProps, "onSave" | "deniedReason">) {
  const t = useErpUiT(ukProjectPalette)
  const id = React.useId()
  const send = useRequest()
  const { project, own, resetOwn } = usePaletteChoice()
  /** Вибір, якого ще не зберегли. */
  const [draft, setDraft] = React.useState<Palette | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [failure, setFailure] = React.useState<string>()
  const changed = draft !== null && draft !== project

  // Посеред примірки людина обрала палітру собі (у меню користувача): видно має бути її, а не незбережену.
  const [previousOwn, setPreviousOwn] = React.useState(own)
  if (own !== previousOwn) {
    setPreviousOwn(own)
    if (own) {
      setDraft(null)
      setFailure(undefined)
    }
  }

  React.useEffect(() => {
    if (!changed) return
    previewPalette(draft)
    return () => {
      previewPalette(null)
    }
  }, [changed, draft])

  // Кнопка зникла разом із фокусом — він іде на вибір палітри, а не на початок сторінки (WCAG 2.4.3).
  const root = React.useRef<HTMLDivElement>(null)
  const focusPicker = React.useRef(false)
  React.useEffect(() => {
    if (!focusPicker.current) return
    focusPicker.current = false
    root.current
      ?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
      ?.focus()
  })

  const save = async () => {
    if (busy) return
    const palette = draft ?? project
    setBusy(true)
    setFailure(undefined)
    const outcome = await send("project palette request", () => onSave(palette))
    setBusy(false)
    if (outcome.status === "failed") {
      if (root.current) setFailure(outcome.message)
      else toast.error(t("projectPalette.failed", { message: outcome.message }))
    }
    if (outcome.status !== "done") {
      // Поки зберігалось, повернулись до чинної палітри: незбереженого вибору більше немає.
      setDraft((current) => (current === project ? null : current))
      return
    }
    setProjectPalette(palette)
    // Поки сервер відповідав, могли обрати вже іншу: вона лишається незбереженою.
    setDraft((current) => (current === palette ? null : current))
    toast.success(t("projectPalette.saved"))
  }

  return (
    <div
      ref={root}
      data-slot="project-palette"
      className="@container grid gap-4"
    >
      <div className="grid gap-1">
        <p id={`${id}-label`} className="text-sm font-medium">
          {t("projectPalette.label")}
        </p>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {t("projectPalette.hint")}
        </p>
      </div>
      <PalettePicker
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        value={draft ?? project}
        readOnly={Boolean(deniedReason)}
        onValueChange={(palette) => {
          // Повернулись до чинної — незбереженого немає; поки йде збереження, чинна ось-ось зміниться.
          setDraft(palette === project && !busy ? null : palette)
          setFailure(undefined)
        }}
      />
      {own ? (
        <Alert role={undefined}>
          <AlertDescription className="grid justify-items-start gap-2">
            {t("projectPalette.own", { palette: t(`palettes.${own}`) })}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                focusPicker.current = true
                resetOwn()
              }}
            >
              {t("projectPalette.resetOwn")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {failure ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {t("projectPalette.failed", { message: failure })}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {deniedReason ? (
          <DeniedAction reason={deniedReason}>
            {t("projectPalette.save")}
          </DeniedAction>
        ) : (
          <Button
            disabled={busy}
            focusableWhenDisabled
            onClick={() => {
              void save()
            }}
          >
            {busy ? <Spinner aria-hidden /> : null}
            {t("projectPalette.save")}
          </Button>
        )}
        {changed ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              focusPicker.current = true
              setDraft(null)
              setFailure(undefined)
            }}
          >
            {t("confirm.cancel")}
          </Button>
        ) : null}
        <p role="status" className="text-sm text-muted-foreground">
          {changed ? t("projectPalette.preview") : null}
        </p>
      </div>
    </div>
  )
}
