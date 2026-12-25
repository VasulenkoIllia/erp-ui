import * as React from "react"
import { RotateCwIcon } from "lucide-react"
import { toast } from "sonner"

import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import type { TimelineActions } from "@/registry/hooks/use-timeline"
import { announce } from "@/registry/lib/announce"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukTimeline } from "@/registry/lib/i18n-uk-timeline"
import { Button } from "@/registry/ui/button"
import { Spinner } from "@/registry/ui/spinner"

/**
 * «Надіслати ще раз» біля повідомлення, що не пішло (ADR-0128), частина `erp/timeline-entry`. Після успіху стан стає
 * «Надсилаємо», кнопка зникає, і фокус переходить на сам запис (WCAG 2.4.3).
 */
export function TimelineResend({
  entryId,
  time,
  actions,
  entryRef,
}: {
  entryId: string
  /** Коли його писали: кнопок на сторінці може бути кілька. */
  time: string
  actions: Pick<TimelineActions, "resend">
  entryRef: React.RefObject<HTMLElement | null>
}) {
  const t = useErpUiT(ukTimeline)
  const errorText = useApiErrorMessage()
  const [isSending, setIsSending] = React.useState(false)
  const button = React.useRef<HTMLButtonElement>(null)
  const resend = async () => {
    setIsSending(true)
    const own = button.current
    try {
      await actions.resend(entryId)
      announce(t("timeline.resent"))
      const active = document.activeElement
      // Людина могла вже перейти далі, зокрема до такої самої кнопки іншого запису.
      if (!active || active === document.body || active === own)
        entryRef.current?.focus()
    } catch (failure) {
      toast.error(errorText(failure))
    } finally {
      setIsSending(false)
    }
  }
  return (
    <Button
      ref={button}
      type="button"
      variant="outline"
      size="sm"
      data-slot="timeline-resend"
      disabled={isSending}
      focusableWhenDisabled
      onClick={() => {
        void resend()
      }}
    >
      {isSending ? <Spinner aria-hidden /> : <RotateCwIcon aria-hidden />}
      {t("timeline.resend")}
      <span className="sr-only">, {time}</span>
    </Button>
  )
}
