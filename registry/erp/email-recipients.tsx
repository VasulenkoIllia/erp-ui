import * as React from "react"
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox"
import { XIcon } from "lucide-react"

import { announce } from "@/registry/lib/announce"
import {
  isEmailAddress,
  parseEmailAddresses,
  sameEmailAddress,
  withParsedAddresses,
  type EmailRecipientsValue,
} from "@/registry/lib/email"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import { Button } from "@/registry/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxItem,
  ComboboxList,
} from "@/registry/ui/combobox"

/**
 * Отримувачі листа мітками (UI12, ADR-0128), частина `erp/email-composer`: контакт зі списку чи будь-яка адреса.
 *
 * - Набране стає міткою за комою, крапкою з комою, пробілом після готової адреси, Enter, виходом із поля чи
 *   вставленням кількох адрес одразу. Enter тут ніколи не надсилає лист.
 * - Те, що адресою не є, лишається в полі (`draft`): форма показує помилку, а не губить його мовчки.
 * - Backspace у порожньому полі знімає останню мітку, стрілка ліворуч переходить до міток. Escape закриває лише
 *   список: Base UI на закритому полі очистив би всіх отримувачів.
 */
export interface EmailContact {
  readonly email: string
  readonly name?: string
}

export interface EmailRecipientsProps {
  value: EmailRecipientsValue
  onValueChange: (value: EmailRecipientsValue) => void
  /** Кого пропонувати: контакти організації, учасники документа. */
  contacts?: readonly EmailContact[]
  onBlur?: () => void
  disabled?: boolean
  id?: string
  ref?: React.Ref<HTMLInputElement>
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

/**
 * Вигляд поля — як `ComboboxChips` з ui/combobox, але частини Base UI взято напряму: інакше мітки їхали б у
 * спільному чанку на кожну сторінку зі списком-пошуком.
 */
const FIELD =
  "flex min-h-control flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent bg-clip-padding p-1 text-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring has-aria-invalid:border-destructive has-aria-invalid:not-focus-within:ring-3 has-aria-invalid:not-focus-within:ring-destructive/20 dark:bg-input/30 dark:has-aria-invalid:not-focus-within:ring-destructive/40"

/** Більше в списку не прочитати: далі звужує пошук. */
const SHOWN_CONTACTS = 50
const LIST_SLOT = '[data-slot="combobox-content"]'

const sameContact = (a: EmailContact, b: EmailContact) => a.email === b.email

/** Набрана адреса першою, далі контакти, яких ще немає серед отримувачів. */
function suggestions(
  contacts: readonly EmailContact[],
  { addresses, draft }: EmailRecipientsValue,
): readonly EmailContact[] {
  const typed = draft.trim()
  const needle = typed.toLocaleLowerCase()
  const isTaken = (email: string) =>
    addresses.some((address) => sameEmailAddress(address, email))
  const found = contacts
    .filter(
      ({ email, name }) =>
        !isTaken(email) &&
        `${name ?? ""} ${email}`.toLocaleLowerCase().includes(needle),
    )
    .slice(0, SHOWN_CONTACTS)
  const isNew =
    isEmailAddress(typed) &&
    !isTaken(typed) &&
    !found.some(({ email }) => sameEmailAddress(email, typed))
  return isNew ? [{ email: typed }, ...found] : found
}

/** Розділювач наприкінці набраного: людина закінчила адресу. */
const isFinished = (text: string) =>
  /[,;]\s*$/.test(text) || (/\s$/.test(text) && isEmailAddress(text.trim()))

/** Текст поля після вставлення: замість виділеного; після готової адреси вставлене — ще одна адреса. */
function pastedDraft(input: HTMLInputElement, text: string): string {
  const { value, selectionStart, selectionEnd } = input
  const before = value.slice(0, selectionStart ?? value.length)
  const after = value.slice(selectionEnd ?? value.length)
  const join = (left: string, right: string) =>
    isEmailAddress(left.trim()) && right.trim() ? `${left}, ` : left
  return join(before, text) + join(text, after) + after
}

function useRecipientText({
  value,
  onValueChange,
}: Pick<EmailRecipientsProps, "value" | "onValueChange">) {
  const t = useErpUiT(ukEmail)
  const commit = (text: string) => {
    const next = withParsedAddresses(value, text)
    const added = next.addresses.slice(value.addresses.length)
    if (added.length || next.draft !== value.draft) onValueChange(next)
    if (added.length)
      announce(t("emailComposer.recipientsAdded", { emails: added.join(", ") }))
  }
  /** Чи закінчив розділювач набір адреси: нової чи тієї, що вже є. */
  const type = (text: string): boolean => {
    // «"Коваль,» — ще не адреса: кома лишається в полі, доки перед нею немає жодної готової.
    if (isFinished(text) && parseEmailAddresses(text).addresses.length) {
      commit(text)
      return true
    }
    onValueChange({ ...value, draft: text })
    return false
  }
  return { commit, type }
}

function RecipientChips({ emails }: { emails: readonly EmailContact[] }) {
  const t = useErpUiT(ukEmail)
  return emails.map(({ email }) => (
    <ComboboxPrimitive.Chip
      key={email}
      className="flex min-h-6 max-w-full items-center gap-1 rounded-sm bg-muted ps-1.5 text-xs font-medium whitespace-nowrap"
    >
      <span className="min-w-0 truncate">{email}</span>
      <ComboboxPrimitive.ChipRemove
        render={<Button type="button" variant="ghost" size="icon-xs" />}
        aria-label={t("emailComposer.removeRecipient", { email })}
      >
        <XIcon aria-hidden />
      </ComboboxPrimitive.ChipRemove>
    </ComboboxPrimitive.Chip>
  ))
}

function ContactOption({
  contact,
  isNew,
}: {
  contact: EmailContact
  isNew: boolean
}) {
  const t = useErpUiT(ukEmail)
  const title = isNew
    ? t("emailComposer.addRecipient", { email: contact.email })
    : (contact.name ?? contact.email)
  return (
    <ComboboxItem
      value={contact}
      className="items-start py-1.5 pointer-coarse:min-h-touch"
    >
      <span className="min-w-0">
        <span className="block break-words">{title}</span>
        {contact.name ? (
          <span className="block break-all text-muted-foreground">
            {contact.email}
          </span>
        ) : null}
      </span>
    </ComboboxItem>
  )
}

export function EmailRecipients({
  value,
  onValueChange,
  contacts = [],
  onBlur,
  disabled,
  id,
  ref,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: EmailRecipientsProps) {
  const t = useErpUiT(ukEmail)
  const anchor = React.useRef<HTMLDivElement>(null)
  const [isOpen, setIsOpen] = React.useState(false)
  const highlighted = React.useRef<EmailContact | undefined>(undefined)
  const { commit, type } = useRecipientText({ value, onValueChange })
  const closeList = () => {
    highlighted.current = undefined
    setIsOpen(false)
  }
  const shown = suggestions(contacts, value)
  const isListShown = isOpen && shown.length > 0
  const isKnown = (email: string) =>
    contacts.some((contact) => contact.email === email)
  return (
    <Combobox
      multiple
      items={shown}
      filter={null}
      value={value.addresses.map((email): EmailContact => ({ email }))}
      isItemEqualToValue={sameContact}
      itemToStringLabel={(contact: EmailContact) => contact.email}
      onValueChange={(next: EmailContact[], { reason }) => {
        if (reason === "escape-key") return
        const addresses = next.map(({ email }) => email)
        // Зняти мітку — не привід губити набране; вибраний зі списку контакт набране замінює.
        const isAdded = addresses.length > value.addresses.length
        const removed = value.addresses.filter(
          (address) => !addresses.includes(address),
        )
        if (removed.length)
          announce(
            t("emailComposer.recipientsRemoved", {
              emails: removed.join(", "),
            }),
          )
        onValueChange({ addresses, draft: isAdded ? "" : value.draft })
      }}
      inputValue={value.draft}
      onInputValueChange={(text, details) => {
        // Закриття списку чистило б недописану адресу: текст міняє лише людина.
        if (details.reason !== "input-change") return
        // Адресу закінчено, поле порожнє: у відкритому списку наступний Enter додав би першого-ліпшого контакта.
        // `cancel` — бо після цієї події Base UI сам відкриває список.
        if (!type(text)) return
        details.cancel()
        closeList()
      }}
      open={isListShown}
      onOpenChange={setIsOpen}
      onItemHighlighted={(contact) => {
        highlighted.current = contact
      }}
      autoHighlight
      disabled={disabled}
    >
      <ComboboxPrimitive.Chips ref={anchor} className={FIELD}>
        <ComboboxPrimitive.Value>
          {(emails: EmailContact[]) => <RecipientChips emails={emails} />}
        </ComboboxPrimitive.Value>
        <ComboboxPrimitive.Input
          ref={ref}
          id={id}
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          placeholder={
            value.addresses.length
              ? undefined
              : t("emailComposer.recipientsPlaceholder")
          }
          // 16 px на дотиковому екрані, 14 px з мишею, як ui/input (ADR-0096 п. 3).
          className="min-w-32 flex-1 px-1 text-base outline-none pointer-fine:text-sm"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === "Escape" && !isListShown)
              event.preventBaseUIHandler()
            if (event.key !== "Enter") return
            event.preventDefault()
            if (isListShown && highlighted.current) return
            commit(value.draft)
            closeList()
          }}
          onPaste={(event) => {
            const pasted = pastedDraft(
              event.currentTarget,
              event.clipboardData.getData("text"),
            )
            if (!parseEmailAddresses(pasted).addresses.length) return
            event.preventDefault()
            commit(pasted)
            closeList()
          }}
          onBlur={(event) => {
            // Перехід у список — ще не вихід із поля: набране замінить вибраний контакт.
            if (event.relatedTarget?.closest(LIST_SLOT)) return
            if (value.draft.trim()) commit(value.draft)
            onBlur?.()
          }}
        />
      </ComboboxPrimitive.Chips>
      <ComboboxContent anchor={anchor} aria-label={t("emailComposer.contacts")}>
        <ComboboxList className="max-h-64">
          {(contact: EmailContact) => (
            <ContactOption
              key={contact.email}
              contact={contact}
              isNew={!isKnown(contact.email)}
            />
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
