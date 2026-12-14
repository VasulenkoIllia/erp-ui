import { useAuthenticated } from "@/lib/ra-core"
import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState, type RefObject } from "react"
import { useParams } from "react-router"

import { AccessButton } from "@/components/erp/access-button"
import { CopyableValue } from "@/components/erp/copyable-value"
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
import { useEditLock, type EditLock } from "@/hooks/use-edit-lock"
import { useHistoryRefresh } from "@/hooks/use-history-refresh"
import { usePageHeading } from "@/hooks/use-page-heading"
import { useExtensionFields } from "@/lib/extension-fields"
import {
  applyKeyedChanges,
  mapKeyedChanges,
  type KeyedChanges,
} from "@/lib/extensions"
import { formatPhone } from "@/lib/phone"

import {
  LeadConversionDialog,
  LeadFormDialog,
  usePreloadLeadConversion,
  usePreloadLeadForm,
} from "../components/form-dialogs"
import { useLeaveAfterHandover } from "../components/handover"
import { leadName } from "../components/lead-columns"
import { LeadConverted } from "../components/lead-converted"
import { DealsDeleteAction } from "../components/record-delete"
import { useRecordFields } from "../components/record-fields"
import { useLeadSources, useLeadStatuses } from "../components/statuses"
import { CONVERT_LEAD, DEALS, LEADS, type Lead } from "../contract"
import type { LeadActionId, LeadFieldId, LeadSectionId } from "../extension"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

/**
 * Картка ліда на шаблоні Object Page (SPEC §7; ADR-0019, ADR-0116): стан, компанія, телефон і email посиланнями,
 * джерело й відповідальний у шапці, «Нотатки», секції розширення; праворуч — стрічка зі слота `aside` чи «Історія».
 * «Змінити» — форма в діалозі з блокуванням (ADR-0051). «Конвертувати» (ADR-0117) — діалог: контакт, компанія й угода
 * з ліда; конвертований лід замість кнопки має секцію «Конвертовано» з посиланнями.
 */
export function LeadPage() {
  const { id = "" } = useParams()
  const { isPending } = useAuthenticated()
  return isPending ? <PageSkeleton rows={4} /> : <LeadCard key={id} id={id} />
}

function LeadCard({ id }: { id: string }) {
  const t = useDealsT()
  const { extension, paths } = useDealsModule()
  const leaveAfterHandover = useLeaveAfterHandover("lead", LEADS, paths.leads)
  const card = useCardRecord<Lead>(LEADS, id)
  const lead = card.record
  useHistoryRefresh(lead?.version)
  const heading = usePageHeading(
    lead?.name ?? t("lead.title"),
    !card.isPending || card.pageError !== undefined,
  )
  const slots = useRecordSlots({
    record: lead,
    resource: LEADS,
    sections: extension.leads?.sections,
    actions: extension.leads?.actions,
    aside: extension.leads?.aside,
  })
  const [isEditing, setEditing] = useState(false)
  const editButton = useRef<HTMLElement | null>(null)
  usePreloadLeadForm("update")
  const conversion = useConversionDialog(heading)
  const lock = useEditLock({
    resource: LEADS,
    id,
    enabled: extension.leads?.editLock !== false,
  })
  const header = useLeadHeader(lead, slots.actions, lock, {
    onEdit: (target) => {
      editButton.current = target
      void lock.acquire().then((acquired) => {
        if (acquired) setEditing(true)
      })
    },
    onConvert: conversion.open,
  })
  const sections: (ObjectPageSectionItem & { id: LeadSectionId })[] = lead
    ? [
        ...(lead.convertedAt
          ? [
              {
                id: "conversion" as const,
                title: t("lead.sections.conversion"),
                content: <LeadConverted lead={lead} />,
              },
            ]
          : []),
        {
          id: "description",
          title: t("lead.sections.description"),
          content: lead.description ? (
            <p className="whitespace-pre-line">{lead.description}</p>
          ) : (
            <p className="text-muted-foreground">{t("lead.noDescription")}</p>
          ),
        },
      ]
    : []
  return (
    <>
      <ObjectPage
        title={t("lead.title")}
        headingRef={heading}
        back={<BackToList to={paths.leads} label={t("lead.back")} />}
        isPending={card.isPending}
        error={card.pageError}
        onRetry={card.retry}
        header={header}
        notice={<EditLockNotice holder={lock.holder} />}
        sections={applyKeyedChanges(sections, slots.sections)}
        aside={
          slots.aside ??
          (extension.leads?.history === false
            ? undefined
            : {
                label: t("lead.history"),
                content: (
                  <RecordHistory
                    target={{ type: LEADS, id, name: lead?.name }}
                  />
                ),
              })
        }
      />
      {isEditing && lead ? (
        <LeadFormDialog
          lead={lead}
          finalFocus={editButton}
          onClose={() => {
            setEditing(false)
            lock.release()
          }}
          onSaved={(saved) => {
            setEditing(false)
            lock.release()
            leaveAfterHandover(saved)
          }}
        />
      ) : null}
      {conversion.isOpen && lead ? (
        <LeadConversionDialog
          lead={lead}
          finalFocus={conversion.opener}
          onClose={conversion.close}
          onConverted={conversion.converted}
        />
      ) : null}
    </>
  )
}

/**
 * Діалог конвертації: хто його відкрив (фокус після закриття) і що перечитати потім — лід і угоди, а також контакти й
 * клієнтів, де з'явились записи. Невдалу спробу (лід уже конвертував колега) картка теж перечитує. Після конвертації
 * кнопки вже немає: фокус — на заголовок картки.
 */
function useConversionDialog(heading: RefObject<HTMLElement | null>) {
  const queryClient = useQueryClient()
  const { clients, contacts } = useDealsModule()
  usePreloadLeadConversion()
  const [isOpen, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const refresh = () => {
    for (const resource of [LEADS, DEALS, contacts.resource, clients.resource])
      void queryClient.invalidateQueries({ queryKey: [resource] })
  }
  return {
    isOpen,
    opener,
    open: (target: HTMLElement) => {
      opener.current = target
      setOpen(true)
    },
    close: () => {
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: [LEADS] })
    },
    converted: () => {
      opener.current = heading.current
      setOpen(false)
      refresh()
    },
  }
}

/** Поля шапки ліда: компанія, телефон, email, джерело й відповідальний. */
function useLeadFields(
  lead: Lead | undefined,
): (RecordField & { id: LeadFieldId })[] {
  const t = useDealsT()
  const sources = useLeadSources()
  const { responsible } = useRecordFields()
  if (!lead) return []
  return [
    {
      id: "organizationName",
      label: t("lead.fields.organizationName"),
      value: lead.organizationName,
    },
    {
      id: "phone",
      label: t("lead.fields.phone"),
      // Посилання лише на номер і адресу без параметрів листа (`?cc=`): дані ліда можуть прийти з імпорту чи API.
      value: lead.phone ? (
        <CopyableValue
          value={lead.phone}
          display={formatPhone(lead.phone)}
          label={t("lead.fields.phone")}
          kind="phone"
        />
      ) : null,
    },
    {
      id: "email",
      label: t("lead.fields.email"),
      value: lead.email ? (
        <CopyableValue
          value={lead.email}
          label={t("lead.fields.email")}
          kind="email"
        />
      ) : null,
    },
    {
      id: "source",
      label: t("lead.fields.source"),
      value: lead.source
        ? (sources.byId.get(lead.source)?.label ?? lead.source)
        : null,
    },
    responsible.headerField(lead),
  ]
}

/** Шапка: ім'я, стан, компанія, телефон, email, джерело, відповідальний і поля розширення. */
function useLeadHeader(
  lead: Lead | undefined,
  slotActions: KeyedChanges<ObjectPageAction, LeadActionId> | undefined,
  lock: EditLock,
  {
    onEdit,
    onConvert,
  }: {
    onEdit: (opener: HTMLElement) => void
    onConvert: (opener: HTMLElement) => void
  },
): ObjectPageHeader | undefined {
  const t = useDealsT()
  const { extension } = useDealsModule()
  const statuses = useLeadStatuses()
  const extensionFields = useExtensionFields(extension.leads?.fields)
  const fields = useLeadFields(lead)
  if (!lead) return undefined
  const actions: (ObjectPageAction & { id: LeadActionId })[] = [
    ...(lead.convertedAt
      ? []
      : [
          {
            id: "convert" as const,
            node: (
              <AccessButton
                resource={LEADS}
                action={CONVERT_LEAD}
                icon="convert"
                label={t("lead.convert.button")}
                deniedReason={t("lead.convert.denied")}
                variant="default"
                record={lead}
                lockReason={lock.reason}
                onClick={(event) => {
                  onConvert(event.currentTarget)
                }}
              />
            ),
          },
        ]),
    {
      id: "edit",
      node: (
        <AccessButton
          resource={LEADS}
          action="update"
          icon="edit"
          label={t("lead.edit")}
          deniedReason={t("lead.editDenied")}
          record={lead}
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
          resource={LEADS}
          record={lead}
          name={leadName(lead)}
          variant="button"
        />
      ),
    },
    {
      id: "delete",
      node: (
        <DealsDeleteAction
          entity="lead"
          record={lead}
          lockReason={lock.reason}
        />
      ),
    },
  ]
  return {
    title: lead.name,
    status: (
      <StatusBadge status={statuses.byId.get(lead.status) ?? lead.status} />
    ),
    fields: applyKeyedChanges(
      fields,
      mapKeyedChanges(extension.leads?.recordFields, (field) =>
        extensionFields.displayEntry(field, lead),
      ),
    ),
    actions: applyKeyedChanges(actions, slotActions),
  }
}
