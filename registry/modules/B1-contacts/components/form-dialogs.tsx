import {
  LazyFormDialog,
  usePreloadForm as usePreloadChunk,
} from "@/components/erp/lazy-form-dialog"
import { lazyWithPreload } from "@/lib/lazy"

import { CONTACTS, ORGANIZATIONS, SEGMENTS } from "../contract"
import { useContactsT } from "../use-contacts-t"
import type { AddressFormDialogProps } from "./address-form"
import type { BankAccountFormDialogProps } from "./bank-account-form"
import type { ContactFormDialogProps } from "./contact-form"
import type { OrganizationFormDialogProps } from "./organization-form"
import type { SegmentFormDialogProps } from "./segment-form"

// Форми тягнуть react-hook-form, резолвер zod і поля вводу: окремими чанками, а не в сторінці
// списку чи картки (ADR-0009, ADR-0026, ADR-0116).
const OrganizationForm = lazyWithPreload(() =>
  import("./organization-form").then((m) => m.OrganizationFormDialog),
)
const ContactForm = lazyWithPreload(() =>
  import("./contact-form").then((m) => m.ContactFormDialog),
)
const SegmentForm = lazyWithPreload(() =>
  import("./segment-form").then((m) => m.SegmentFormDialog),
)
const AddressForm = lazyWithPreload(() =>
  import("./address-form").then((m) => m.AddressFormDialog),
)
const BankAccountForm = lazyWithPreload(() =>
  import("./bank-account-form").then((m) => m.BankAccountFormDialog),
)

const FORMS = {
  organization: { component: OrganizationForm, resource: ORGANIZATIONS },
  contact: { component: ContactForm, resource: CONTACTS },
  segment: { component: SegmentForm, resource: SEGMENTS },
  // Адреси й рахунки — частина організації: право `organizations:update` (ADR-0028).
  address: { component: AddressForm, resource: ORGANIZATIONS },
  bankAccount: { component: BankAccountForm, resource: ORGANIZATIONS },
} as const

/**
 * Форма вантажиться, коли браузер вільний: перше відкриття не чекає на мережу. Без права на дію
 * форму не відкрити, тож і чанк не потрібен.
 */
export function usePreloadForm(
  form: keyof typeof FORMS,
  action: "create" | "update",
) {
  const { component, resource } = FORMS[form]
  usePreloadChunk(component, { resource, action })
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <OrganizationFormDialog … /> : null}`. */
export function OrganizationFormDialog(props: OrganizationFormDialogProps) {
  const t = useContactsT()
  return (
    <LazyFormDialog
      title={t(
        props.organization
          ? "organization.form.editTitle"
          : "organization.form.createTitle",
      )}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <OrganizationForm {...props} />
    </LazyFormDialog>
  )
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <ContactFormDialog … /> : null}`. */
export function ContactFormDialog(props: ContactFormDialogProps) {
  const t = useContactsT()
  return (
    <LazyFormDialog
      title={t(
        props.contact ? "contact.form.editTitle" : "contact.form.createTitle",
      )}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <ContactForm {...props} />
    </LazyFormDialog>
  )
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <SegmentFormDialog … /> : null}`. */
export function SegmentFormDialog(props: SegmentFormDialogProps) {
  const t = useContactsT()
  return (
    <LazyFormDialog
      title={t(
        props.segment ? "segments.form.editTitle" : "segments.form.createTitle",
      )}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <SegmentForm {...props} />
    </LazyFormDialog>
  )
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <AddressFormDialog … /> : null}`. */
export function AddressFormDialog(props: AddressFormDialogProps) {
  const t = useContactsT()
  return (
    <LazyFormDialog
      title={t(
        props.address
          ? "organization.addresses.form.editTitle"
          : "organization.addresses.form.createTitle",
      )}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <AddressForm {...props} />
    </LazyFormDialog>
  )
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <BankAccountFormDialog … /> : null}`. */
export function BankAccountFormDialog(props: BankAccountFormDialogProps) {
  const t = useContactsT()
  return (
    <LazyFormDialog
      title={t(
        props.account
          ? "organization.bankAccounts.form.editTitle"
          : "organization.bankAccounts.form.createTitle",
      )}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <BankAccountForm {...props} />
    </LazyFormDialog>
  )
}
