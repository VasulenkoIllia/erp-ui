import * as React from "react"
import { useWatch } from "react-hook-form"

import {
  EmailRecipients,
  type EmailContact,
} from "@/registry/erp/email-recipients"
import { FormField } from "@/registry/erp/form-field"
import {
  LetterVariableMenu,
  MissingVariables,
} from "@/registry/erp/letter-variable-menu"
import { MessageTemplateMenu } from "@/registry/erp/message-template-menu"
import { RichTextField } from "@/registry/erp/rich-text-field"
import { RichTextView } from "@/registry/erp/rich-text-view"
import {
  signedBody,
  type EmailComposerState,
  type EmailRecipientField,
} from "@/registry/hooks/use-email-composer"
import { announce } from "@/registry/lib/announce"
import { EMAIL_SUBJECT_MAX_LENGTH } from "@/registry/lib/email"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import { letterTokenKeys } from "@/registry/lib/letter-variables"
import { isRichTextEmpty } from "@/registry/lib/rich-text"
import { Button } from "@/registry/ui/button"
import { Input } from "@/registry/ui/input"

/** Поля листа, частина `erp/email-composer` (ADR-0128). */

/** Мітка, що лишилась у листі, значення не має: інакше її вже замінено. */
const missingLook = () => "missing" as const

function RecipientsField({
  state,
  name,
  contacts,
  inputRef,
}: {
  state: EmailComposerState
  name: EmailRecipientField
  contacts?: readonly EmailContact[]
  inputRef?: React.Ref<HTMLInputElement>
}) {
  const t = useErpUiT(ukEmail)
  return (
    <FormField
      control={state.form.control}
      name={name}
      label={t(`emailComposer.${name}`)}
      render={({ field, control }) => (
        <EmailRecipients
          id={control.id}
          aria-invalid={control["aria-invalid"]}
          aria-describedby={control["aria-describedby"]}
          contacts={contacts}
          value={field.value}
          onValueChange={field.onChange}
          onBlur={field.onBlur}
          ref={(node) => {
            field.ref(node)
            if (typeof inputRef === "function") inputRef(node)
          }}
        />
      )}
    />
  )
}

/** Копії сховано за кнопками: більшості листів вони не потрібні. */
function CopyFields({
  state,
  contacts,
}: {
  state: EmailComposerState
  contacts?: readonly EmailContact[]
}) {
  const t = useErpUiT(ukEmail)
  const [shown, setShown] = React.useState<readonly EmailRecipientField[]>([])
  const opened = React.useRef<EmailRecipientField>(null)
  const copies = ["cc", "bcc"] as const
  const hidden = copies.filter((name) => !shown.includes(name))
  return (
    <>
      {copies
        .filter((name) => shown.includes(name))
        .map((name) => (
          <RecipientsField
            key={name}
            state={state}
            name={name}
            contacts={contacts}
            inputRef={(node) => {
              // Кнопка зникла: фокус — у поле, яке вона відкрила.
              if (!node || opened.current !== name) return
              opened.current = null
              node.focus()
            }}
          />
        ))}
      {hidden.length ? (
        <div className="flex flex-wrap gap-2">
          {hidden.map((name) => (
            <Button
              key={name}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                opened.current = name
                setShown((current) => [...current, name])
              }}
            >
              {t(`emailComposer.${name}`)}
            </Button>
          ))}
        </div>
      ) : null}
    </>
  )
}

function LetterBlanks({ state }: { state: EmailComposerState }) {
  const t = useErpUiT(ukEmail)
  const [subject, body] = useWatch({
    control: state.form.control,
    name: ["subject", "body"],
  })
  const joined = letterTokenKeys(
    subject,
    signedBody(body, state.signature),
  ).join(" ")
  const tokenKeys = React.useMemo(
    () => (joined ? joined.split(" ") : []),
    [joined],
  )
  const { bodyRef } = state
  const focusBody = React.useCallback(() => {
    bodyRef.current?.focus()
  }, [bodyRef])
  return (
    <MissingVariables
      tokenKeys={tokenKeys}
      groups={state.groups}
      onComplete={focusBody}
      onFill={(key, value) => {
        state.fill({ [key]: value })
        announce(t("letterVariables.filled", { name: value }))
      }}
    />
  )
}

export function EmailFields({
  state,
  contacts,
  resource,
  hasReplies,
}: {
  state: EmailComposerState
  contacts?: readonly EmailContact[]
  resource?: string
  hasReplies: boolean
}) {
  const t = useErpUiT(ukEmail)
  const { control } = state.form
  return (
    <div className="space-y-4">
      <RecipientsField state={state} name="to" contacts={contacts} />
      <CopyFields state={state} contacts={contacts} />
      <FormField
        control={control}
        name="subject"
        label={t("emailComposer.subject")}
        render={({ field, control: aria }) => (
          <Input
            {...aria}
            {...field}
            autoComplete="off"
            maxLength={EMAIL_SUBJECT_MAX_LENGTH}
            onKeyDown={(event) => {
              // Enter у темі надіслав би недописаний лист: далі — текст.
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return
              event.preventDefault()
              state.bodyRef.current?.focus()
            }}
          />
        )}
      />
      <LetterBlanks state={state} />
      <FormField
        control={control}
        name="body"
        label={t("emailComposer.body")}
        render={({ field, control: aria, labelId }) => (
          <div className="space-y-2">
            <RichTextField
              {...aria}
              aria-labelledby={labelId}
              // Згадка колеги у листі клієнту — ім'я без сенсу: відбір людей тут вимкнено.
              mentions={false}
              tokenLook={missingLook}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={(editor) => {
                field.ref(editor)
                state.bodyRef.current = editor
              }}
            />
            <div className="flex flex-wrap gap-2">
              {hasReplies ? (
                <MessageTemplateMenu
                  kind="reply"
                  resource={resource}
                  onPick={state.insertReply}
                />
              ) : null}
              <LetterVariableMenu
                groups={state.groups}
                hint="value"
                onPick={state.insertVariable}
              />
            </div>
          </div>
        )}
      />
      {isRichTextEmpty(state.signature) ? null : (
        <div className="space-y-1 rounded-lg border border-dashed p-3 text-sm">
          <p className="text-xs text-muted-foreground">
            {t("emailComposer.signature")}
          </p>
          <RichTextView value={state.signature} />
        </div>
      )}
    </div>
  )
}
