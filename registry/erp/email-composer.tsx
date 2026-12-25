import * as React from "react"
import { useWatch } from "react-hook-form"
import { toast } from "sonner"

import { ConfirmDialog } from "@/registry/erp/confirm-dialog"
import { DeniedAction } from "@/registry/erp/denied-action"
import { EmailFields } from "@/registry/erp/email-composer-fields"
import { EmailPreview } from "@/registry/erp/email-preview"
import type { EmailContact } from "@/registry/erp/email-recipients"
import { keepFieldFocus, UnsavedChangesGuard } from "@/registry/erp/form"
import { MessageTemplateMenu } from "@/registry/erp/message-template-menu"
import {
  signedBody,
  useEmailComposer,
  type EmailComposerOptions,
  type EmailComposerState,
} from "@/registry/hooks/use-email-composer"
import type { EmailBrand } from "@/registry/lib/email-html"
import { useErpUiT, useLanguage, type Language } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import type { MessageTemplate } from "@/registry/lib/message-templates"
import { isRichTextEmpty } from "@/registry/lib/rich-text"
import { cn } from "@/registry/lib/utils"
import { Alert, AlertDescription } from "@/registry/ui/alert"
import { Button } from "@/registry/ui/button"
import { Spinner } from "@/registry/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/registry/ui/tabs"

/**
 * Композер листа (UI12, ADR-0128): отримувачі з копіями, тема, текст, шаблон, готові відповіді, змінні документа й
 * перегляд у бренді компанії.
 *
 *   <EmailComposer resource="invoices" defaultTo={[contact.email]} contacts={contacts}
 *     variables={(language) => invoiceVariables(invoice, language)} brand={emailBrandOf(company)}
 *     onSend={(letter) => api.sendInvoice(invoice.id, letter)} onSent={close} onCancel={close} />
 *
 * - Адреси надсилання кіт не має: `onSend` отримує `EmailInput` (`lib/email`), а лист шле сервер модуля. Поки
 *   проміс триває, кнопка зайнята; відхилений — причина над кнопками, введене лишається.
 * - Змінна без значення видна до відправки: мітка в тексті підсвічена, над текстом перелік порожніх місць із полем
 *   для кожного. Лист із порожнім місцем не йде.
 * - Шаблон замінює тему й текст; якщо їх уже писали, спершу питає. Готова відповідь і змінна стають на місце курсора.
 * - Мова листа — із шаблону, далі `language`, далі мова інтерфейсу.
 * - Немає права надсилати — `deniedReason`: лист видно, кнопка неактивна з причиною (SPEC §8.4).
 */
export interface EmailComposerProps extends Omit<
  EmailComposerOptions,
  "language" | "onInvalid"
> {
  language?: Language
  /** Ресурс запису (`invoices`): які шаблони й відповіді пропонувати. */
  resource?: string
  contacts?: readonly EmailContact[]
  /** Шаблони й готові відповіді компанії; `false` — проект без ресурсу `message-templates`. */
  templates?: boolean
  /** Вигляд листа: з ним є вкладка «Перегляд». */
  brand?: EmailBrand
  deniedReason?: string
  onCancel?: () => void
  className?: string
}

/** Лист, яким його бачить отримувач: із підписом, мітки без значення — як є. */
function LetterPreview({
  state,
  brand,
}: {
  state: EmailComposerState
  brand: EmailBrand
}) {
  const { control } = state.form
  const [subject, body] = useWatch({ control, name: ["subject", "body"] })
  const { language, signature } = state
  const content = React.useMemo(
    () => ({ language, subject, body: signedBody(body, signature) }),
    [language, subject, body, signature],
  )
  return <EmailPreview content={content} brand={brand} />
}

/** Заміна написаного — лише з підтвердженням; щойно підставлений і не змінений шаблон замінюємо одразу. */
function useTemplateChoice(state: EmailComposerState) {
  const t = useErpUiT(ukEmail)
  const [pending, setPending] = React.useState<MessageTemplate | null>(null)
  const textOf = () => {
    const { subject, body } = state.form.getValues()
    return JSON.stringify([subject, body])
  }
  const applied = React.useRef<string>(null)
  const apply = (template: MessageTemplate) => {
    state.applyTemplate(template)
    applied.current = textOf()
    toast.success(t("emailComposer.replaced", { name: template.name }))
  }
  const choose = (template: MessageTemplate) => {
    const { subject, body } = state.form.getValues()
    const isBlank = !subject.trim() && isRichTextEmpty(body)
    if (isBlank || applied.current === textOf()) apply(template)
    else setPending(template)
  }
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={t("emailComposer.replaceTitle")}
      description={t("emailComposer.replaceDescription")}
      confirmLabel={t("emailComposer.replace")}
      onClose={() => {
        setPending(null)
      }}
      onConfirm={() => {
        if (pending) apply(pending)
        setPending(null)
      }}
    />
  )
  return { choose, dialog }
}

export function EmailComposer({
  language,
  resource,
  contacts,
  templates = true,
  brand,
  deniedReason,
  onCancel,
  onSent,
  className,
  ...options
}: EmailComposerProps) {
  const t = useErpUiT(ukEmail)
  const ui = useLanguage()
  const [tab, setTab] = React.useState<"write" | "preview">("write")
  const state = useEmailComposer({
    ...options,
    language: language ?? ui.language,
    onSent: () => {
      toast.success(t("emailComposer.sent"))
      onSent?.()
    },
    onInvalid: () => {
      setTab("write")
    },
  })
  const { choose, dialog } = useTemplateChoice(state)
  const { isDirty, isSubmitting } = state.form.formState
  return (
    <form
      noValidate
      aria-label={t("emailComposer.formLabel")}
      aria-busy={isSubmitting || undefined}
      data-slot="email-composer"
      className={cn("@container min-w-0 space-y-4", className)}
      onSubmit={(event) => {
        void state.submit(event)
      }}
    >
      {isDirty ? <UnsavedChangesGuard when /> : null}
      <Tabs
        value={brand ? tab : "write"}
        onValueChange={(value) => {
          setTab(value as typeof tab)
        }}
        className="gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {brand ? (
            <TabsList aria-label={t("emailComposer.tabsLabel")}>
              <TabsTrigger value="write">
                {t("emailComposer.write")}
              </TabsTrigger>
              <TabsTrigger value="preview">
                {t("emailComposer.preview")}
              </TabsTrigger>
            </TabsList>
          ) : null}
          {templates && tab === "write" ? (
            <MessageTemplateMenu
              kind="email"
              resource={resource}
              onPick={choose}
            />
          ) : null}
        </div>
        {/* Поле лишається змонтованим, і без `brand` дерево те саме: профіль компанії, що прийшов пізніше, чи
            перегляд не стирають історії «Скасувати» й відкритих копій. */}
        <TabsContent
          value="write"
          keepMounted
          {...(brand ? {} : { role: undefined, tabIndex: undefined })}
        >
          <EmailFields
            state={state}
            contacts={contacts}
            resource={resource}
            hasReplies={templates}
          />
        </TabsContent>
        {brand ? (
          <TabsContent value="preview">
            <LetterPreview state={state} brand={brand} />
          </TabsContent>
        ) : null}
      </Tabs>
      {state.error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {deniedReason ? (
          <DeniedAction reason={deniedReason} variant="default">
            {t("emailComposer.send")}
          </DeniedAction>
        ) : (
          <Button
            type="submit"
            onMouseDown={keepFieldFocus}
            disabled={isSubmitting}
            focusableWhenDisabled
          >
            {isSubmitting ? <Spinner aria-hidden /> : null}
            {t("emailComposer.send")}
          </Button>
        )}
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onMouseDown={keepFieldFocus}
            disabled={isSubmitting}
            focusableWhenDisabled
            onClick={onCancel}
          >
            {t("emailComposer.cancel")}
          </Button>
        ) : null}
      </div>
      {dialog}
    </form>
  )
}
