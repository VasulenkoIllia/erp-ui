import * as React from "react"
import { toast } from "sonner"

import { formatMinutesSeconds } from "@/registry/hooks/use-countdown"
import { useErpUiT } from "@/registry/lib/i18n"
import {
  lastActivity,
  markActivity,
  trackActivity,
} from "@/registry/lib/session"
import { Button } from "@/registry/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/registry/ui/dialog"

const SECOND_MS = 1000
const MINUTE_MS = 60_000
/** «Продовжити роботу» записується й тоді, коли попередній запис був щойно (межа частоти lib/session). */
const EXTEND_MARK_AHEAD_MS = 10_000

export interface SessionTimeoutProps {
  /** Автовихід після бездіяльності, хв; null чи без нього — лише за `expiresAt`. */
  idleMinutes?: number | null
  /** Коли сесія закінчиться на сервері, ISO; null чи без нього — невідомо. */
  expiresAt?: string | null
  /** За скільки секунд до виходу попередити. */
  warnSeconds?: number
  /** «Продовжити роботу»: запит, що подовжує сесію на сервері. */
  onExtend: () => Promise<unknown>
  /**
   * «Вийти»: завершити сесію на сервері й перейти на вхід; відхилений проміс — «Не вдалося вийти» (`fetch` на 500
   * проміс не відхиляє: перевірте `res.ok`).
   */
  onSignOut: () => Promise<unknown>
  /**
   * Час вийшов: сховати дані й показати вхід, навіть якщо сервер не відповідає — людина могла відійти від
   * комп'ютера. Кличеться один раз.
   */
  onExpire: () => void
}

/** Секунди до миті `at`; невідома чи нерозібрана мить — нескінченно. */
function secondsUntil(at: number, now: number): number {
  const seconds = Math.ceil((at - now) / SECOND_MS)
  return Number.isNaN(seconds) ? Number.POSITIVE_INFINITY : seconds
}

/**
 * Автовихід (ADR-0010, ADR-0119): попередження з відліком за `warnSeconds` до кінця сесії чи до виходу через
 * бездіяльність, «Продовжити роботу» і «Вийти», на нулі — `onExpire`. Без ra-core й провайдера входу; ставиться
 * один раз там, де людина вже увійшла (не на сторінці входу). `erp/session-guard` ставить його на вхід кіта.
 *
 *   <SessionTimeout idleMinutes={30} onExtend={ping} onSignOut={signOut} onExpire={leave} />
 *
 * - Бездіяльність рахується по всіх вкладках разом (lib/session): клавіатура, вказівник, прокрутка.
 * - Вхід — теж активність: форми кіта позначають його самі, своя форма чи вхід через провайдера — викликом
 *   `broadcastAuthEvent({ type: "login" })` (lib/session). Сторінку, відкриту знову після довгої перерви, виводить
 *   одразу. Строк самої сесії тримає сервер.
 */
export function SessionTimeout({
  idleMinutes,
  expiresAt,
  warnSeconds = 60,
  onExtend,
  onSignOut,
  onExpire,
}: SessionTimeoutProps) {
  const t = useErpUiT()
  const [now, setNow] = React.useState(() => Date.now())
  // Людина вже вийшла чи час скінчився. Вихід кнопкою, що ще триває, сюди не входить: сервер може не відповісти
  // зовсім, а дані з екрана мають зникнути вчасно.
  const isOver = React.useRef(false)
  const isSigningOut = React.useRef(false)
  const extendRef = React.useRef<HTMLButtonElement>(null)

  React.useEffect(() => trackActivity(), [])
  React.useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
    }, SECOND_MS)
    return () => {
      clearInterval(timer)
    }
  }, [])

  const sessionLeft = expiresAt
    ? secondsUntil(Date.parse(expiresAt), now)
    : Number.POSITIVE_INFINITY
  const idleLeft = idleMinutes
    ? secondsUntil(lastActivity() + idleMinutes * MINUTE_MS, now)
    : Number.POSITIVE_INFINITY
  const left = Math.min(sessionLeft, idleLeft)

  const expire = React.useEffectEvent(() => {
    if (isOver.current) return
    isOver.current = true
    onExpire()
  })
  React.useEffect(() => {
    if (left <= 0) expire()
  }, [left])

  const extend = () => {
    markActivity(Date.now() + EXTEND_MARK_AHEAD_MS)
    onExtend().catch(() => {
      // Сесія вже закінчилась — відлік дійде до нуля й поведе на вхід.
    })
  }
  const signOut = () => {
    if (isSigningOut.current) return
    isSigningOut.current = true
    onSignOut()
      .then(
        () => {
          isOver.current = true
        },
        (error: unknown) => {
          // Сесія на сервері лишилась: людина має знати, що не вийшла (чужий комп'ютер).
          console.error("erp-ui: sign-out failed", error)
          toast.error(t("auth.session.signOutFailed"))
        },
      )
      .finally(() => {
        isSigningOut.current = false
      })
  }

  return (
    <Dialog
      open={left <= warnSeconds && left > 0}
      onOpenChange={(next) => {
        if (!next) extend()
      }}
    >
      {/* Фокус на «Продовжити роботу»: вікно з'являється саме, і пробіл чи Enter того, хто друкує, не має виводити. */}
      <DialogContent
        showCloseButton={false}
        role="alertdialog"
        initialFocus={extendRef}
      >
        <DialogHeader>
          <DialogTitle>
            {idleLeft <= sessionLeft
              ? t("auth.session.idleTitle")
              : t("auth.session.title")}
          </DialogTitle>
          <DialogDescription>
            {t("auth.session.description", {
              time: formatMinutesSeconds(
                Number.isFinite(left) ? Math.max(0, left) : 0,
              ),
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={signOut}>
            {t("auth.session.signOut")}
          </Button>
          <Button ref={extendRef} onClick={extend}>
            {t("auth.session.extend")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
