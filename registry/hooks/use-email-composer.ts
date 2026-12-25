/**
 * Стан листа (UI12, ADR-0128), частина `erp/email-composer`: перевірка, підстановка шаблону й значень, надсилання.
 *
 * - Лист із міткою без значення не йде: помилка стоїть біля поля, де мітка лишилась.
 * - Ключ повтору сталий, поки лист той самий: загублена відповідь і друге натискання не надішлють його двічі.
 * - Помилка сервера лишає все введене; `fieldErrors` стають біля своїх полів.
 */
import { zodResolver } from "@hookform/resolvers/zod"
import * as React from "react"
import { useForm, type FieldPath, type UseFormReturn } from "react-hook-form"
import { z } from "zod"

import type { RichTextHandle } from "@/registry/erp/rich-text-editor"
import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { useTimelineRequestId } from "@/registry/hooks/use-timeline"
import { isApiError } from "@/registry/lib/api"
import {
  EMAIL_MAX_RECIPIENTS,
  EMAIL_SUBJECT_MAX_LENGTH,
  emailSubjectSchema,
  withParsedAddresses,
  type EmailInput,
  type EmailRecipientsValue,
} from "@/registry/lib/email"
import { useErpUiT, type Language } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import {
  fillLetterBody,
  fillLetterText,
  letterTokenKeys,
  letterTokensIn,
  letterTokenText,
  letterValuesOf,
  type LetterValues,
  type LetterVariable,
  type LetterVariableGroup,
} from "@/registry/lib/letter-variables"
import type { MessageTemplate } from "@/registry/lib/message-templates"
import {
  isRichTextEmpty,
  toRichText,
  type RichTextDoc,
} from "@/registry/lib/rich-text"

export interface EmailDraft {
  to: EmailRecipientsValue
  cc: EmailRecipientsValue
  bcc: EmailRecipientsValue
  subject: string
  body: RichTextDoc
}

export type EmailRecipientField = "to" | "cc" | "bcc"
const RECIPIENT_FIELDS: readonly EmailRecipientField[] = ["to", "cc", "bcc"]

const recipientsSchema = z.object({
  addresses: z.array(z.string()).readonly(),
  draft: z.string(),
})
const draftSchema = z.object({
  to: recipientsSchema,
  cc: recipientsSchema,
  bcc: recipientsSchema,
  subject: z.string(),
  body: z.custom<RichTextDoc>(),
})

/** Адреси поля разом із набраною, але ще не доданою міткою. */
const addressesOf = (value: EmailRecipientsValue) =>
  withParsedAddresses(value, value.draft)

/** Адреса з картки може бути порожня чи з помилкою: така лишається в полі недописаною, а не йде з листом. */
export const recipientsOf = (
  addresses: readonly string[] = [],
): EmailRecipientsValue =>
  withParsedAddresses({ addresses: [], draft: "" }, addresses.join(", "))

const EMPTY_DRAFT: EmailDraft = {
  to: recipientsOf(),
  cc: recipientsOf(),
  bcc: recipientsOf(),
  subject: "",
  body: { type: "doc", content: [] },
}

function useDraftSchema(signature: RichTextDoc) {
  const t = useErpUiT(ukEmail)
  return React.useMemo(
    () =>
      draftSchema.superRefine((draft, context) => {
        const issue = (path: keyof EmailDraft, message: string) => {
          context.addIssue({ code: "custom", path: [path], message })
        }
        const blanks = (count: number) =>
          t("emailComposer.errors.variables", { count })
        for (const field of RECIPIENT_FIELDS) {
          const { draft: address } = addressesOf(draft[field])
          if (address)
            issue(field, t("emailComposer.errors.address", { address }))
        }
        const counts = RECIPIENT_FIELDS.map(
          (field) => addressesOf(draft[field]).addresses.length,
        )
        if (!counts[0] && !draft.to.draft.trim())
          issue("to", t("emailComposer.errors.recipients"))
        if (
          counts.reduce((sum, count) => sum + count, 0) > EMAIL_MAX_RECIPIENTS
        )
          issue(
            "to",
            t("emailComposer.errors.tooMany", { max: EMAIL_MAX_RECIPIENTS }),
          )
        const subject = draft.subject.trim()
        const inSubject = letterTokensIn(subject).length
        if (!subject) issue("subject", t("emailComposer.errors.subject"))
        else if (subject.length > EMAIL_SUBJECT_MAX_LENGTH)
          issue(
            "subject",
            t("emailComposer.errors.subjectTooLong", {
              max: EMAIL_SUBJECT_MAX_LENGTH,
            }),
          )
        else if (!emailSubjectSchema.safeParse(subject).success)
          issue("subject", t("emailComposer.errors.subjectInvalid"))
        else if (inSubject) issue("subject", blanks(inSubject))
        const letter = signedBody(draft.body, signature)
        const inBody = letterTokenKeys("", letter).length
        if (isRichTextEmpty(draft.body))
          issue("body", t("emailComposer.errors.body"))
        else if (inBody) issue("body", blanks(inBody))
      }),
    [t, signature],
  )
}

/** Текст із підписом наприкінці. */
export const signedBody = (
  body: RichTextDoc,
  signature: RichTextDoc,
): RichTextDoc =>
  signature.content.length
    ? { type: "doc", content: [...body.content, ...signature.content] }
    : body

/** Поле форми для помилки сервера `to.0`, `subject`. */
const fieldOf = (name: string): FieldPath<EmailDraft> | undefined => {
  const [root = ""] = name.split(".")
  return Object.hasOwn(draftSchema.shape, root)
    ? (root as FieldPath<EmailDraft>)
    : undefined
}

export interface EmailComposerOptions {
  readonly defaultTo?: readonly string[]
  readonly defaultSubject?: string
  readonly defaultBody?: unknown
  /** Мова листа, коли шаблон своєї не має. */
  readonly language: Language
  readonly variables?: (language: Language) => readonly LetterVariableGroup[]
  /** Підпис людини: мітки в ньому стають значеннями, як і в тексті. */
  readonly signature?: unknown
  readonly onSend: (letter: EmailInput) => Promise<unknown>
  readonly onSent?: () => void
  /** Помилка біля поля: форма показує вкладку з полями. */
  readonly onInvalid?: () => void
}

/**
 * `onSent` після рендера з чистою формою: інакше захист незбережених змін ще бачить написаний лист і зупиняє
 * перехід, який робить `onSent`.
 */
function useSentCallback(isDirty: boolean, onSent: (() => void) | undefined) {
  const [sent, setSent] = React.useState(0)
  const notified = React.useRef(0)
  const notify = React.useEffectEvent(() => {
    onSent?.()
  })
  React.useEffect(() => {
    if (isDirty || notified.current === sent) return
    notified.current = sent
    notify()
  }, [sent, isDirty])
  return () => {
    setSent((count) => count + 1)
  }
}

/**
 * Змінні мовою листа й підпис зі значеннями. Підпис не редагують, тож вписані людиною значення стають і в нього:
 * інакше мітка в підписі зупинила б лист без виходу.
 */
function useLetterValues(
  { variables, signature }: EmailComposerOptions,
  language: Language,
) {
  const [typed, setTyped] = React.useState<LetterValues>({})
  const groups = React.useMemo(
    () => variables?.(language) ?? [],
    [variables, language],
  )
  /** Вписане людиною — для цього листа: діє й на шаблон чи відповідь, які підставлять потім. */
  const valuesOf = React.useCallback(
    (from: readonly LetterVariableGroup[]) => ({
      ...letterValuesOf(from),
      ...typed,
    }),
    [typed],
  )
  const filled = React.useMemo(
    () => fillLetterBody(signature, valuesOf(groups)),
    [signature, groups, valuesOf],
  )
  return {
    groups,
    valuesOf,
    signature: filled,
    keep: (values: LetterValues) => {
      setTyped((current) => ({ ...current, ...values }))
    },
    forget: () => {
      setTyped({})
    },
  }
}

/** Мітку заповнили лише в підписі: помилка біля тексту зникає без нового натискання «Надіслати». */
function useSignatureCheck(
  form: UseFormReturn<EmailDraft>,
  signature: unknown,
) {
  const recheck = React.useEffectEvent(() => {
    // Помилки ще немає — і не додаємо: після надсилання підпис теж змінюється, а форма вже порожня. Помилку
    // сервера своя перевірка мовчки стерла б.
    const { error } = form.getFieldState("body")
    // Документ теж має поле `type`, і тип помилки react-hook-form із ним змішано.
    const errorType: unknown = error?.type
    if (error && errorType !== "server") void form.trigger("body")
  })
  React.useEffect(() => {
    recheck()
  }, [signature])
}

/** Дії, що змінюють текст листа: заповнити порожнє місце, підставити шаблон, відповідь чи змінну. */
function useLetterText(
  form: UseFormReturn<EmailDraft>,
  { groups, valuesOf, keep }: ReturnType<typeof useLetterValues>,
  body: React.RefObject<RichTextHandle | null>,
  {
    language,
    variables,
    onTemplateLanguage,
  }: Pick<EmailComposerOptions, "language" | "variables"> & {
    onTemplateLanguage: (language: Language | null) => void
  },
) {
  const { isSubmitted } = form.formState
  const setText = (text: Partial<Pick<EmailDraft, "subject" | "body">>) => {
    const how = { shouldDirty: true, shouldValidate: isSubmitted }
    if (text.subject !== undefined) form.setValue("subject", text.subject, how)
    if (text.body !== undefined) form.setValue("body", text.body, how)
  }
  /** На місце курсора; редактор ще не завантажився — у кінець тексту. */
  const insertBody = (template: unknown) => {
    const content = fillLetterBody(template, valuesOf(groups))
    if (body.current?.insert) body.current.insert(content)
    else
      setText({
        body: {
          type: "doc",
          content: [...form.getValues("body").content, ...content.content],
        },
      })
  }
  return {
    fill: (values: LetterValues) => {
      const draft = form.getValues()
      keep(values)
      setText({
        subject: fillLetterText(draft.subject, values),
        body: fillLetterBody(draft.body, values),
      })
    },
    applyTemplate: (template: MessageTemplate) => {
      const values = valuesOf(variables?.(template.language ?? language) ?? [])
      // Шаблон без мови її не закріплює: лист і далі йде мовою, яку дав проект.
      onTemplateLanguage(template.language)
      setText({
        subject: fillLetterText(template.subject, values),
        body: fillLetterBody(template.body, values),
      })
    },
    insertReply: (reply: MessageTemplate) => {
      insertBody(reply.body)
    },
    insertVariable: ({ key }: LetterVariable) => {
      insertBody(letterTokenText(key))
    },
  }
}

export function useEmailComposer(options: EmailComposerOptions) {
  const { onSend, onInvalid } = options
  const errorText = useApiErrorMessage()
  const requestIds = useTimelineRequestId()
  const [error, setError] = React.useState<string | null>(null)
  // Мова шаблону, якщо його підставили: нею ж підставляємо й решту значень.
  const [templateLanguage, setTemplateLanguage] =
    React.useState<Language | null>(null)
  const language = templateLanguage ?? options.language
  const body = React.useRef<RichTextHandle>(null)
  const letter = useLetterValues(options, language)
  const { groups, signature } = letter
  const form = useForm<EmailDraft>({
    mode: "onTouched",
    resolver: zodResolver(useDraftSchema(signature)),
    defaultValues: {
      to: recipientsOf(options.defaultTo),
      cc: recipientsOf(),
      bcc: recipientsOf(),
      subject: options.defaultSubject ?? "",
      body: toRichText(options.defaultBody),
    },
  })
  const { isDirty } = form.formState
  const isSent = React.useRef(false)
  const reportSent = useSentCallback(isDirty, options.onSent)
  useSignatureCheck(form, signature)

  const inputOf = (draft: EmailDraft): Omit<EmailInput, "requestId"> => ({
    to: [...addressesOf(draft.to).addresses],
    cc: [...addressesOf(draft.cc).addresses],
    bcc: [...addressesOf(draft.bcc).addresses],
    subject: draft.subject.trim(),
    body: signedBody(draft.body, signature),
    language,
  })

  const send = async (draft: EmailDraft) => {
    setError(null)
    const input = inputOf(draft)
    try {
      await onSend({
        requestId: requestIds.next(JSON.stringify(input)),
        ...input,
      })
      isSent.current = true
    } catch (failure) {
      const names = isApiError(failure) ? failure.fieldErrors : undefined
      const field = Object.keys(names ?? {})
        .map(fieldOf)
        .find(Boolean)
      const message = errorText(failure)
      if (!field) {
        setError(message)
        return
      }
      onInvalid?.()
      form.setError(field, { type: "server", message }, { shouldFocus: true })
    }
  }

  /**
   * Порожня форма, а не початкова: друге натискання надіслало б той самий лист ще раз. Чистимо після
   * `handleSubmit`: він сам позначає форму надісланою, і порожні поля одразу стали б помилками.
   */
  const submit = async (event?: React.BaseSyntheticEvent) => {
    isSent.current = false
    await form.handleSubmit(send, onInvalid)(event)
    if (!isSent.current) return
    requestIds.clear()
    form.reset(EMPTY_DRAFT)
    setTemplateLanguage(null)
    letter.forget()
    reportSent()
  }

  return {
    form,
    submit,
    error,
    language,
    groups,
    signature,
    bodyRef: body,
    ...useLetterText(form, letter, body, {
      language: options.language,
      variables: options.variables,
      onTemplateLanguage: setTemplateLanguage,
    }),
  }
}
export type EmailComposerState = ReturnType<typeof useEmailComposer>
