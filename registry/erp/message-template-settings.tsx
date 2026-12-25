import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/registry/erp/confirm-dialog"
import { MessageTemplateForm } from "@/registry/erp/message-template-form"
import { PageState, SectionSkeleton } from "@/registry/erp/page-state"
import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { useCompanyId } from "@/registry/hooks/use-company"
import { useHasPermission } from "@/registry/hooks/use-me"
import { useMessageTemplates } from "@/registry/hooks/use-message-templates"
import { errorStateKind, isApiError } from "@/registry/lib/api"
import { companyScope } from "@/registry/lib/company-scope"
import type { EmailBrand } from "@/registry/lib/email-html"
import { useErpUiT, type Language } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import { LANGUAGE_NAMES } from "@/registry/lib/language-names"
import {
  commonGroups,
  type MessageTemplateScope,
} from "@/registry/lib/message-template-scope"
import {
  MESSAGE_TEMPLATE_KINDS,
  MESSAGE_TEMPLATES,
  type MessageTemplate,
  type MessageTemplateKind,
} from "@/registry/lib/message-templates"
import { useCanAccess, useDelete } from "@/registry/lib/ra-core"
import { richTextToPlain } from "@/registry/lib/rich-text"
import { Alert, AlertDescription } from "@/registry/ui/alert"
import { Badge } from "@/registry/ui/badge"
import { Button } from "@/registry/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/registry/ui/tabs"

/**
 * Шаблони листів і готові відповіді компанії (UI12, ADR-0128): дві вкладки, список, створення, зміна й видалення.
 *
 *   <MessageTemplateSettings scopes={[{ resource: "invoices", label: t("invoices"), variables: sampleVariables }]}
 *     brand={emailBrandOf(company)} />
 *
 * - `scopes` — для яких записів бувають шаблони і які там змінні; «Для будь-яких» кіт додає сам.
 * - Без `message-templates:read` — «немає доступу»; без прав на зміну — лише перегляд із поясненням.
 */
export interface MessageTemplateSettingsProps {
  scopes?: readonly MessageTemplateScope[]
  /** Вигляд листа: з ним у формі є «Приклад листа». */
  brand?: EmailBrand
  /** Рівень заголовків станів: 2 — під h1 сторінки, 3 — у розділі під h2. */
  headingLevel?: 2 | 3
}

const NO_SCOPES: readonly MessageTemplateScope[] = []

/** Після цих відповідей повтор нічого не дасть: шаблон уже видалили чи право забрали. */
const FINAL_STATUSES: ReadonlySet<number> = new Set([403, 404])

export function MessageTemplateSettings({
  scopes = NO_SCOPES,
  brand,
  headingLevel = 2,
}: MessageTemplateSettingsProps) {
  const t = useErpUiT(ukEmail)
  const access = useCanAccess({ resource: MESSAGE_TEMPLATES, action: "read" })
  const allScopes = React.useMemo(
    () =>
      scopes.some(({ resource }) => resource === null)
        ? scopes
        : [
            {
              resource: null,
              label: t("messageTemplates.anyResource"),
              variables: (language: Language) => commonGroups(scopes, language),
            },
            ...scopes,
          ],
    [scopes, t],
  )
  if (access.isPending) return <SectionSkeleton rows={4} />
  if (!access.canAccess)
    return (
      <PageState
        kind="forbidden"
        headingLevel={headingLevel}
        className="min-h-40"
      />
    )
  return (
    <Tabs
      defaultValue={MESSAGE_TEMPLATE_KINDS[0]}
      data-slot="message-templates"
      className="gap-4"
    >
      <TabsList aria-label={t("messageTemplates.kindsLabel")}>
        {MESSAGE_TEMPLATE_KINDS.map((kind) => (
          <TabsTrigger key={kind} value={kind}>
            {t(`messageTemplates.kinds.${kind}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      {MESSAGE_TEMPLATE_KINDS.map((kind) => (
        <TabsContent key={kind} value={kind}>
          <TemplatesOfKind
            kind={kind}
            scopes={allScopes}
            brand={brand}
            headingLevel={headingLevel}
          />
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** Відкрита форма: шаблон, що змінюють, чи новий. */
type Editing = MessageTemplate | "new" | null

function TemplatesOfKind({
  kind,
  scopes,
  brand,
  headingLevel,
}: {
  kind: MessageTemplateKind
  scopes: readonly MessageTemplateScope[]
  brand?: EmailBrand
  headingLevel: 2 | 3
}) {
  const t = useErpUiT(ukEmail)
  const { data, total, isPending, error, refetch, fetchStatus } =
    useMessageTemplates(kind)
  const canCreate = useHasPermission(MESSAGE_TEMPLATES, "create")
  const canUpdate = useHasPermission(MESSAGE_TEMPLATES, "update")
  const canDelete = useHasPermission(MESSAGE_TEMPLATES, "delete")
  const [editing, setEditing] = React.useState<Editing>(null)
  const [removing, setRemoving] = React.useState<MessageTemplate | null>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const isOffline = isPending && fetchStatus === "paused"
  if (isPending && !isOffline) return <SectionSkeleton rows={4} />
  if (!data)
    return (
      <PageState
        kind={error ? errorStateKind(error) : "offline"}
        headingLevel={headingLevel}
        className="min-h-40"
        onRetry={() => {
          void refetch()
        }}
      />
    )
  const createButton = canCreate ? (
    <Button
      onClick={() => {
        setEditing("new")
      }}
    >
      <PlusIcon aria-hidden />
      {t(`messageTemplates.create.${kind}`)}
    </Button>
  ) : null
  return (
    <div ref={list} tabIndex={-1} className="@container space-y-4 outline-none">
      {canCreate || canUpdate || canDelete ? null : (
        <Alert>
          <AlertDescription>{t("messageTemplates.readOnly")}</AlertDescription>
        </Alert>
      )}
      {data.length ? (
        <>
          {createButton}
          <ul
            className="divide-y rounded-lg border"
            aria-label={t(`messageTemplates.list.${kind}`)}
          >
            {data.map((template) => (
              <TemplateRow
                key={template.id}
                template={template}
                scopeLabel={
                  scopes.find(({ resource }) => resource === template.resource)
                    ?.label ?? template.resource
                }
                onEdit={
                  canUpdate
                    ? () => {
                        setEditing(template)
                      }
                    : undefined
                }
                onRemove={
                  canDelete
                    ? () => {
                        setRemoving(template)
                      }
                    : undefined
                }
              />
            ))}
          </ul>
          {total !== undefined && total > data.length ? (
            <p className="text-sm text-muted-foreground">
              {t("messageTemplates.shown", { shown: data.length, total })}
            </p>
          ) : null}
        </>
      ) : (
        <PageState
          kind="empty"
          title={t(`messageTemplates.empty.${kind}`)}
          description={t(`messageTemplates.emptyDescription.${kind}`)}
          headingLevel={headingLevel}
          className="min-h-40"
          action={createButton}
        />
      )}
      {editing ? (
        <MessageTemplateForm
          key={editing === "new" ? "new" : editing.id}
          kind={kind}
          template={editing === "new" ? undefined : editing}
          scopes={scopes}
          brand={brand}
          onClose={() => {
            setEditing(null)
          }}
        />
      ) : null}
      <RemoveTemplateDialog
        template={removing}
        onClose={() => {
          setRemoving(null)
        }}
        returnFocus={() => list.current}
      />
    </div>
  )
}

function TemplateRow({
  template,
  scopeLabel,
  onEdit,
  onRemove,
}: {
  template: MessageTemplate
  scopeLabel: string | null
  onEdit?: () => void
  onRemove?: () => void
}) {
  const t = useErpUiT(ukEmail)
  const { name, subject, body, language } = template
  return (
    <li className="flex items-start gap-3 p-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium break-words">{name}</p>
        {subject ? <p className="text-sm break-words">{subject}</p> : null}
        <p className="line-clamp-2 text-sm break-words text-muted-foreground">
          {richTextToPlain(body)}
        </p>
        <div className="flex flex-wrap gap-1">
          {scopeLabel ? <Badge variant="outline">{scopeLabel}</Badge> : null}
          {language ? (
            <Badge variant="outline">{LANGUAGE_NAMES[language]}</Badge>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        {onEdit ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("messageTemplates.editFor", { name })}
            onClick={onEdit}
          >
            <PencilIcon aria-hidden />
          </Button>
        ) : null}
        {onRemove ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("messageTemplates.removeFor", { name })}
            onClick={onRemove}
          >
            <Trash2Icon aria-hidden />
          </Button>
        ) : null}
      </div>
    </li>
  )
}

function RemoveTemplateDialog({
  template,
  onClose,
  returnFocus,
}: {
  template: MessageTemplate | null
  onClose: () => void
  /** Рядка після видалення немає: куди піде фокус. */
  returnFocus: () => HTMLElement | null
}) {
  const t = useErpUiT(ukEmail)
  const errorText = useApiErrorMessage()
  const companyId = useCompanyId()
  const queryClient = useQueryClient()
  const [remove] = useDelete<MessageTemplate>()
  // Назва лишається, поки діалог зникає.
  const [shown, setShown] = React.useState(template)
  if (template && template !== shown) setShown(template)
  const finish = () => {
    onClose()
    void queryClient.invalidateQueries({ queryKey: [MESSAGE_TEMPLATES] })
  }
  return (
    <ConfirmDialog
      open={template !== null}
      title={t("messageTemplates.removeTitle", { name: shown?.name ?? "" })}
      description={t("messageTemplates.removeDescription")}
      confirmLabel={t("messageTemplates.remove")}
      destructive
      lockWhileBusy
      onClose={onClose}
      returnFocus={returnFocus}
      onConfirm={async () => {
        if (!template) return
        try {
          await remove(
            MESSAGE_TEMPLATES,
            {
              id: template.id,
              previousData: template,
              meta: companyScope(companyId),
            },
            { mutationMode: "pessimistic", returnPromise: true },
          )
          toast.success(t("messageTemplates.removed"))
          finish()
        } catch (failure: unknown) {
          toast.error(errorText(failure))
          if (isApiError(failure) && FINAL_STATUSES.has(failure.status))
            finish()
        }
      }}
    />
  )
}
