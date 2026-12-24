import { useAuthenticated } from "@/lib/ra-core"
import { useRef, useState } from "react"
import { useParams } from "react-router"

import { AccessButton } from "@/components/erp/access-button"
import { EditLockNotice } from "@/components/erp/edit-lock-notice"
import { PageSkeleton } from "@/components/erp/page-state"
import { PinToggle } from "@/components/erp/pin-toggle"
import type { RecordField } from "@/components/erp/record-header"
import { RecordHistory } from "@/components/erp/record-history"
import { BackToList } from "@/components/erp/record-link"
import { StatusBadge } from "@/components/erp/status-badge"
import {
  ObjectPage,
  useRecordSlots,
  type ObjectPageAction,
  type ObjectPageHeader,
  type ObjectPageSectionItem,
} from "@/components/templates/object-page"
import { useCardRecord } from "@/hooks/use-card-record"
import { useCompanyToday } from "@/hooks/use-company-today"
import { useEditLock, type EditLock } from "@/hooks/use-edit-lock"
import { useHistoryRefresh } from "@/hooks/use-history-refresh"
import { usePageHeading } from "@/hooks/use-page-heading"
import { useExtensionFields } from "@/lib/extension-fields"
import {
  applyKeyedChanges,
  mapKeyedChanges,
  type KeyedChanges,
} from "@/lib/extensions"
import { RecordLabel } from "@/lib/record-label"

import { dealTitle } from "../components/deal-columns"
import { DealQuoteAction } from "../components/deal-quote"
import { CloseDate, DealAmount } from "../components/deal-values"
import { DealFormDialog, usePreloadDealForm } from "../components/form-dialogs"
import { useLeaveAfterHandover } from "../components/handover"
import { DealsDeleteAction } from "../components/record-delete"
import { SourceRecordValue, useRecordFields } from "../components/record-fields"
import { useDealStatuses } from "../components/statuses"
import {
  CLIENT_ID,
  DEALS,
  LOST_DEAL_STATUS,
  REASONS,
  type Deal,
} from "../contract"
import type { DealActionId, DealFieldId, DealSectionId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

/**
 * Картка угоди на шаблоні Object Page (SPEC §7; ADR-0019, ADR-0116): стадія, клієнт, сума у валюті компанії,
 * очікуване закриття й відповідальний у шапці, «Опис», секції розширення; праворуч — стрічка зі слота `aside`
 * (ADR-0054), без неї — «Історія» з журналу аудиту. «Змінити» — форма в діалозі (ADR-0026) з блокуванням (ADR-0051).
 * Програна угода показує причину й коментар; «Створити пропозицію» — коли фабрика знає адресу пропозиції (ADR-0117).
 */
export function DealPage() {
  const { id = "" } = useParams()
  // Без сесії ra-core перенаправить на вхід і повернеться сюди після входу.
  const { isPending } = useAuthenticated()
  return isPending ? <PageSkeleton rows={4} /> : <DealCard key={id} id={id} />
}

function DealCard({ id }: { id: string }) {
  const t = useDealsT()
  const { extension, paths } = useDealsModule()
  const leaveAfterHandover = useLeaveAfterHandover("deal", DEALS, paths.deals)
  const card = useCardRecord<Deal>(DEALS, id)
  const deal = card.record
  useHistoryRefresh(deal?.version)
  const heading = usePageHeading(
    deal?.title ?? t("deal.title"),
    !card.isPending || card.pageError !== undefined,
  )
  const slots = useRecordSlots({
    record: deal,
    resource: DEALS,
    sections: extension.deals?.sections,
    actions: extension.deals?.actions,
    aside: extension.deals?.aside,
  })
  const [isEditing, setEditing] = useState(false)
  const editButton = useRef<HTMLElement | null>(null)
  usePreloadDealForm("update")
  const lock = useEditLock({
    resource: DEALS,
    id,
    enabled: extension.deals?.editLock !== false,
  })
  const header = useDealHeader(deal, slots.actions, lock, (target) => {
    editButton.current = target
    void lock.acquire().then((acquired) => {
      if (acquired) setEditing(true)
    })
  })
  const closeForm = () => {
    setEditing(false)
    lock.release()
  }
  const sections: (ObjectPageSectionItem & { id: DealSectionId })[] = deal
    ? [
        {
          id: "description",
          title: t("deal.sections.description"),
          content: deal.description ? (
            <p className="whitespace-pre-line">{deal.description}</p>
          ) : (
            <p className="text-muted-foreground">{t("deal.noDescription")}</p>
          ),
        },
      ]
    : []
  const history =
    extension.deals?.history === false
      ? undefined
      : {
          label: t("deal.history"),
          content: (
            <RecordHistory target={{ type: DEALS, id, name: deal?.title }} />
          ),
        }
  return (
    <>
      <ObjectPage
        title={t("deal.title")}
        headingRef={heading}
        back={<BackToList to={paths.deals} label={t("deal.back")} />}
        isPending={card.isPending}
        error={card.pageError}
        onRetry={card.retry}
        header={header}
        notice={<EditLockNotice holder={lock.holder} />}
        sections={applyKeyedChanges(sections, slots.sections)}
        // Бекенд без журналу змін — картка без «Історії» (`history: false` у розширенні).
        aside={slots.aside ?? history}
      />
      {isEditing && deal ? (
        <DealFormDialog
          deal={deal}
          finalFocus={editButton}
          onClose={closeForm}
          onSaved={(saved) => {
            closeForm()
            leaveAfterHandover(saved)
          }}
        />
      ) : null}
    </>
  )
}

/** Причина програшу назвою з довідника й коментар під нею. */
function LostReasonValue({ deal }: { deal: Deal }) {
  if (!deal.lostReasonId) return null
  return (
    <span className="grid">
      <RecordLabel
        resource={REASONS}
        id={deal.lostReasonId}
        labelField="name"
      />
      {deal.lostComment ? (
        <span className="whitespace-pre-line text-muted-foreground">
          {deal.lostComment}
        </span>
      ) : null}
    </span>
  )
}

/** Поля шапки угоди: клієнт, сума, очікуване закриття, відповідальний, у «Програно» — причина. */
function useDealFields(
  deal: Deal | undefined,
): (RecordField & { id: DealFieldId })[] {
  const t = useDealsT()
  const { clients } = useDealsModule()
  const { today } = useCompanyToday()
  const { client, responsible } = useRecordFields()
  if (!deal) return []
  return [
    deal.clientId
      ? {
          id: CLIENT_ID,
          label: t("deal.fields.clientId"),
          value: <SourceRecordValue source={clients} id={deal.clientId} />,
        }
      : client.headerField(deal),
    {
      id: "amount",
      label: t("deal.fields.amount"),
      value: <DealAmount amount={deal.amount} />,
    },
    {
      id: "closeDate",
      label: t("deal.fields.closeDate"),
      value: (
        <CloseDate
          closeDate={deal.closeDate}
          status={deal.status}
          today={today}
        />
      ),
    },
    responsible.headerField(deal),
    ...(deal.status === LOST_DEAL_STATUS
      ? [
          {
            id: "lostReasonId" as const,
            label: t("deal.fields.lostReasonId"),
            value: <LostReasonValue deal={deal} />,
          },
        ]
      : []),
  ]
}

/** Шапка: назва, стадія, клієнт, сума, закриття, відповідальний, причина програшу і поля розширення. */
function useDealHeader(
  deal: Deal | undefined,
  slotActions: KeyedChanges<ObjectPageAction, DealActionId> | undefined,
  lock: EditLock,
  onEdit: (opener: HTMLElement) => void,
): ObjectPageHeader | undefined {
  const t = useDealsT()
  const { extension, quotes } = useDealsModule()
  const statuses = useDealStatuses()
  const extensionFields = useExtensionFields(extension.deals?.fields)
  const fields = useDealFields(deal)
  if (!deal) return undefined
  const actions: (ObjectPageAction & { id: DealActionId })[] = [
    ...(quotes
      ? [
          {
            id: "quote" as const,
            node: <DealQuoteAction deal={deal} quotes={quotes} />,
          },
        ]
      : []),
    {
      id: "edit",
      node: (
        <AccessButton
          resource={DEALS}
          action="update"
          icon="edit"
          label={t("deal.edit")}
          deniedReason={t("deal.editDenied")}
          record={deal}
          lockReason={lock.reason}
          busy={lock.isAcquiring}
          onClick={(event) => {
            onEdit(event.currentTarget)
          }}
        />
      ),
    },
    {
      id: "pin",
      node: (
        <PinToggle
          resource={DEALS}
          record={deal}
          name={dealTitle(deal)}
          variant="button"
        />
      ),
    },
    {
      id: "delete",
      node: (
        <DealsDeleteAction
          entity="deal"
          record={deal}
          lockReason={lock.reason}
        />
      ),
    },
  ]
  return {
    title: deal.title,
    status: (
      <StatusBadge status={statuses.byId.get(deal.status) ?? deal.status} />
    ),
    fields: applyKeyedChanges(
      fields,
      mapKeyedChanges(extension.deals?.recordFields, (field) =>
        extensionFields.displayEntry(field, deal),
      ),
    ),
    actions: applyKeyedChanges(actions, slotActions),
  }
}
