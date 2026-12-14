import { useCanAccess, useDataProvider } from "@/lib/ra-core"
import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useState } from "react"
import { Link, useNavigate } from "react-router"
import { toast } from "sonner"

import { DeniedAction } from "@/components/erp/permission-gate"
import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useApiErrorMessage } from "@/hooks/use-api-error-message"
import { useRecordAccess } from "@/hooks/use-record-access"
import type { ErpDataProvider } from "@/lib/data-provider"
import { ACTION_ICONS } from "@/lib/icons"
import { RECORD_DENIAL_REASONS } from "@/lib/record-access"

import {
  CREATE_QUOTE,
  DEALS,
  dealQuoteResponseSchema,
  type Deal,
  type DealsQuotes,
} from "../contract"
import { useDealsT } from "../use-deals-t"

/** Ресурс пропозицій модуля B3: «Створити пропозицію» потребує ще й права створювати їх. */
const QUOTES = "quotes"

const Icon = ACTION_ICONS.createDocument

/**
 * «Створити пропозицію» на картці угоди (ADR-0117): `POST /deals/:id/quote` з версією — чернетка з клієнтом угоди, далі
 * картка пропозиції. Пропозицію вже створено — «Відкрити пропозицію»; угода без клієнта — кнопка неактивна з
 * причиною; без права `deals:quote` чи `quotes:create` — так само. Подвійне натискання другої пропозиції не дає:
 * сервер відповідає 403 `linked`, картка перечитується й показує «Відкрити пропозицію».
 */
export function DealQuoteAction({
  deal,
  quotes,
}: {
  deal: Deal
  quotes: DealsQuotes
}) {
  const t = useDealsT()
  // Код `linked` для дії `quote` — «пропозицію вже створено», а не «є проведені документи» кіта.
  const moduleText = useCallback(
    (action: string, code: string) =>
      action === CREATE_QUOTE && code === RECORD_DENIAL_REASONS.linked
        ? t("deal.quote.linked")
        : undefined,
    [t],
  )
  const access = useRecordAccess({
    resource: DEALS,
    action: CREATE_QUOTE,
    record: deal,
    moduleText,
  })
  const createQuote = useCanAccess({ resource: QUOTES, action: "create" })
  const create = useCreateQuote(deal, quotes)
  if (deal.quoteId)
    return (
      <Link
        to={quotes.href(deal.quoteId)}
        className={buttonVariants({ variant: "outline" })}
      >
        <Icon aria-hidden />
        {t("deal.quote.open")}
      </Link>
    )
  if (access.isPending || createQuote.isPending) return null
  const reason = !access.canAccess
    ? (access.recordReason ?? t("deal.quote.denied"))
    : createQuote.canAccess !== true
      ? t("deal.quote.denied")
      : !deal.clientId
        ? t("deal.quote.noClient")
        : undefined
  if (reason)
    return (
      <DeniedAction reason={reason}>
        <Icon aria-hidden />
        {t("deal.quote.create")}
      </DeniedAction>
    )
  return (
    <Button
      variant="outline"
      disabled={create.isBusy}
      focusableWhenDisabled
      onClick={() => void create.run()}
    >
      {create.isBusy ? <Spinner aria-hidden /> : <Icon aria-hidden />}
      {t("deal.quote.create")}
    </Button>
  )
}

function useCreateQuote(deal: Deal, quotes: DealsQuotes) {
  const t = useDealsT()
  const navigate = useNavigate()
  const dataProvider = useDataProvider<ErpDataProvider>()
  const queryClient = useQueryClient()
  const errorMessage = useApiErrorMessage()
  const [isBusy, setBusy] = useState(false)
  const run = async () => {
    if (isBusy) return
    setBusy(true)
    try {
      const created = await dataProvider.runTransition(
        DEALS,
        deal.id,
        CREATE_QUOTE,
        { version: deal.version },
      )
      toast.success(t("deal.quote.created"))
      void queryClient.invalidateQueries({ queryKey: [DEALS] })
      // Відповідь — створена пропозиція; без її `id` лишаємось на угоді: картка покаже посилання з `quoteId`.
      const quote = dealQuoteResponseSchema.safeParse(created)
      if (quote.success) void navigate(quotes.href(quote.data.id))
      else setBusy(false)
    } catch (error) {
      toast.error(errorMessage(error))
      // Пропозицію вже створив інший чи угоду змінили: картка покаже, що збережено зараз.
      void queryClient.invalidateQueries({ queryKey: [DEALS] })
      // Після успіху кнопка лишається зайнятою до переходу: друге натискання дало б 403.
      setBusy(false)
    }
  }
  return { isBusy, run }
}
