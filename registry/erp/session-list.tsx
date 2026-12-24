import * as React from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/registry/erp/confirm-dialog"
import { DeniedAction } from "@/registry/erp/denied-action"
import { PageState, SectionSkeleton } from "@/registry/erp/page-state"
import {
  DeviceIcon,
  deviceLabel,
  type SessionDevice,
} from "@/registry/erp/session-device"
import {
  authFailureText,
  useSettleAuthRequest,
} from "@/registry/hooks/use-auth-request"
import type { AuthFormResult } from "@/registry/lib/auth-failure"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT, type ErpUiTranslate } from "@/registry/lib/i18n"
import { ukAccess } from "@/registry/lib/i18n-uk-access"
import { ukSecurity } from "@/registry/lib/i18n-uk-security"
import { ukSignIn } from "@/registry/lib/i18n-uk-sign-in"
import { Badge } from "@/registry/ui/badge"
import { Button } from "@/registry/ui/button"
import { Spinner } from "@/registry/ui/spinner"

/** Сесія зі свого сервера проекту; `AccountSession` і `AdminSession` кіта підходять як є. */
export interface SessionItem {
  id: string
  /** Сесія, з якої дивляться: завершити її тут не можна. */
  current: boolean
  device: SessionDevice
  ip?: string
  /** Приблизно за IP: «Київ, Україна». */
  location?: string
  /** Коли востаннє працювали, ISO. */
  lastActiveAt: string
  /** Адміністратор, що працює від імені людини. */
  impersonatedBy?: string
  /** Чия сесія: показує список кількох людей (`showUser`), озвучує кнопка «Завершити». */
  user?: { name: string; email: string }
}

/** Чиї сесії: свої («Вийти») чи іншої людини в адміністратора («Завершити»). */
type SessionOwner = "self" | "other"

/** Підписи списку за власником сесій. */
function ownerTexts(owner: SessionOwner, t: ErpUiTranslate) {
  return owner === "self"
    ? {
        title: t("auth.devices.sessionsTitle"),
        current: t("auth.devices.thisDevice"),
        end: t("auth.devices.signOut"),
        ended: t("auth.devices.signedOutDevice"),
        endFor: (_session: SessionItem, device: string) =>
          t("auth.devices.signOutDevice", { device }),
      }
    : {
        title: t("userAccess.sessionsTitle"),
        current: t("userAccess.current"),
        end: t("userAccess.endSession"),
        ended: t("userAccess.sessionEnded"),
        endFor: (session: SessionItem, device: string) =>
          t("userAccess.endSessionFor", {
            name: session.user?.name ?? "",
            device,
          }),
      }
}

function SessionRow({
  session,
  texts,
  showUser,
  action,
}: {
  session: SessionItem
  texts: ReturnType<typeof ownerTexts>
  showUser: boolean
  /** Кнопка завершення; у поточної сесії її немає. */
  action: (device: string) => React.ReactNode
}) {
  const t = useErpUiT(ukAccess, ukSecurity)
  const format = useFormat()
  const device = deviceLabel(session.device, t)
  const details = [
    session.location,
    session.ip ? t("auth.signIns.ip", { ip: session.ip }) : "",
    session.current
      ? t("auth.devices.activeNow")
      : t("auth.devices.lastActive", {
          when: format.relative(session.lastActiveAt),
        }),
  ]
  const user = showUser ? session.user : undefined
  return (
    <li className="flex flex-col gap-3 p-3 @md:flex-row @md:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <DeviceIcon device={session.device} />
        <div className="min-w-0 flex-1">
          {user ? (
            <p className="truncate font-medium">
              {user.name}
              <span className="font-normal text-muted-foreground">
                {` · ${user.email}`}
              </span>
            </p>
          ) : null}
          <p
            className={
              user
                ? "flex flex-wrap items-center gap-2 text-sm"
                : "flex flex-wrap items-center gap-2 font-medium"
            }
          >
            {device}
            {session.current ? (
              <Badge variant="success">{texts.current}</Badge>
            ) : null}
          </p>
          <p className="text-sm text-muted-foreground">
            {details.filter(Boolean).join(" · ")}
          </p>
          {session.impersonatedBy ? (
            <p className="text-sm text-warning-foreground">
              {t("auth.devices.impersonatedBy", {
                name: session.impersonatedBy,
              })}
            </p>
          ) : null}
        </div>
      </div>
      {session.current ? null : action(device)}
    </li>
  )
}

export interface SessionListProps<T extends SessionItem = SessionItem> {
  /** Поточна сесія — першою; undefined — ще вантажаться. */
  sessions: readonly T[] | undefined
  /** Список не завантажився: стан помилки з «Спробувати ще» (`onRetry`). */
  isError?: boolean
  onRetry?: () => void
  owner?: SessionOwner
  /** Ім'я й email у рядку: сесії кількох людей. */
  showUser?: boolean
  /** Назва списку для скрінрідера; за замовчуванням «Де ви увійшли» чи «Активні сесії». */
  label?: string
  /** Завершити сесію на сервері; причина відмови — сповіщенням. */
  onEnd: (session: T) => AuthFormResult
  /** «Вийти на інших пристроях» з підтвердженням; без нього кнопки немає. */
  onEndOthers?: () => AuthFormResult
  /** Завершено одну сесію чи всі інші (null): перечитати список. Поки він читається, кнопка рядка зайнята. */
  onEnded?: (session: T | null) => unknown
  /** Чому завершити не можна: «Завершити» неактивна з причиною (SPEC §8.4). */
  deniedReason?: string
  /** Ще невідомо, чи можна завершити. */
  disabled?: boolean
}

/**
 * Де виконано вхід (PF01, ADR-0011, ADR-0119): пристрій, місце, остання активність і «Вийти» на кожному, крім цього.
 * Без ra-core й провайдера входу: сесії й запити дає проект. `owner="other"` — той самий список для адміністратора.
 *
 *   <SessionList
 *     sessions={sessions}
 *     onEnd={async ({ id }) => (await deleteSession(id)).ok ? undefined : { kind: "server" }}
 *     onEndOthers={…}
 *     onEnded={reload}
 *   />
 */
export function SessionList<T extends SessionItem>({
  sessions,
  isError = false,
  onRetry,
  owner = "self",
  showUser = false,
  label,
  onEnd,
  onEndOthers,
  onEnded,
  deniedReason,
  disabled = false,
}: SessionListProps<T>) {
  const t = useErpUiT(ukAccess, ukSecurity, ukSignIn)
  const texts = ownerTexts(owner, t)
  const [ending, setEnding] = React.useState<string | null>(null)
  const [confirmOthers, setConfirmOthers] = React.useState(false)
  const root = React.useRef<HTMLDivElement>(null)
  const settle = useSettleAuthRequest()

  // Рядок зник разом із кнопкою у фокусі — фокус на список, а не на початок сторінки (WCAG 2.4.3).
  const focusList = React.useRef(false)
  React.useEffect(() => {
    if (!focusList.current) return
    focusList.current = false
    const active = document.activeElement
    if (!active || active === document.body) root.current?.focus()
  }, [sessions])

  // Помилка важливіша за попередній список: у ньому могла лишитись сесія, яку щойно завершили.
  if (isError)
    return <PageState kind="error" className="min-h-40" onRetry={onRetry} />
  if (!sessions) return <SectionSkeleton rows={2} />

  /** Запит, сповіщення про успіх чи причину відмови, далі — перечитати список. */
  const finish = async (
    session: T | null,
    request: () => AuthFormResult,
    successText: string,
  ) => {
    const failure = await settle(request)
    if (failure) {
      toast.error(authFailureText(t, failure))
      return
    }
    setConfirmOthers(false)
    toast.success(successText)
    focusList.current = true
    try {
      await onEnded?.(session)
    } catch (error) {
      // Сесію вже завершено, не вдалося лише перечитати список: стан помилки показує проект (`isError`).
      console.error("erp-ui: session list reload failed", error)
    }
  }
  const end = async (session: T) => {
    setEnding(session.id)
    try {
      await finish(session, () => onEnd(session), texts.ended)
    } finally {
      setEnding(null)
    }
  }
  const hasOthers = sessions.some((session) => !session.current)

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="@container space-y-4 outline-none"
      data-slot="session-list"
    >
      {sessions.length ? (
        <ul
          className="divide-y rounded-lg border"
          aria-label={label ?? texts.title}
        >
          {sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              texts={texts}
              showUser={showUser}
              action={(device) =>
                deniedReason ? (
                  <DeniedAction
                    reason={deniedReason}
                    size="sm"
                    className="self-start @md:self-center"
                    aria-label={texts.endFor(session, device)}
                  >
                    {texts.end}
                  </DeniedAction>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="self-start @md:self-center"
                    disabled={disabled || ending !== null}
                    focusableWhenDisabled={ending === session.id}
                    aria-label={texts.endFor(session, device)}
                    onClick={() => {
                      void end(session)
                    }}
                  >
                    {ending === session.id ? <Spinner aria-hidden /> : null}
                    {texts.end}
                  </Button>
                )
              }
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("userAccess.noSessions")}
        </p>
      )}
      {onEndOthers ? (
        hasOthers && deniedReason ? (
          <DeniedAction reason={deniedReason}>
            {t("auth.devices.signOutOthers")}
          </DeniedAction>
        ) : hasOthers ? (
          <Button
            variant="outline"
            disabled={disabled || ending !== null}
            onClick={() => {
              setConfirmOthers(true)
            }}
          >
            {t("auth.devices.signOutOthers")}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("auth.devices.noOthers")}
          </p>
        )
      ) : null}
      {onEndOthers ? (
        <ConfirmDialog
          open={confirmOthers}
          title={t("auth.devices.signOutOthersTitle")}
          description={t("auth.devices.signOutOthersDescription")}
          confirmLabel={t("auth.devices.signOutOthers")}
          destructive
          onClose={() => {
            setConfirmOthers(false)
          }}
          onConfirm={() =>
            finish(null, onEndOthers, t("auth.devices.signedOutOthers"))
          }
          returnFocus={() => root.current}
        />
      ) : null}
    </div>
  )
}
