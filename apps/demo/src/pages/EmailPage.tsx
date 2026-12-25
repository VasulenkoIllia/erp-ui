import { useMemo, useState } from "react"

import { EmailComposer } from "@/registry/erp/email-composer"
import { MessageTemplateSettings } from "@/registry/erp/message-template-settings"
import { SegmentedControl } from "@/registry/erp/segmented-control"
import { useCompanyProfile } from "@/registry/hooks/use-company-profile"
import { emailBrandOf, type EmailBrand } from "@/registry/lib/email-html"
import { useDemoTranslation } from "@/i18n"
import { ukEmailPage } from "@/i18n/pages"

import {
  invoiceVariables,
  LETTER_CONTACTS,
  sendDemoLetter,
  type VariableLabel,
} from "./email-model"
import { PageHeader } from "./PageHeader"
import { Section } from "./Section"
import { SystemLettersSection } from "./system-letters-section"

/** Профіль компанії ще летить або прав на нього немає: лист має хоча б назву. */
const FALLBACK_BRAND: EmailBrand = { companyName: "ТОВ «Зоряна логістика»" }

/** Листи (UI12, PF08, ADR-0128): композер, немає права надсилати, листи в бренді, шаблони компанії. */
export function EmailPage() {
  const { t } = useDemoTranslation([ukEmailPage])
  const [server, setServer] = useState<"accepts" | "refuses">("accepts")
  const { data: company } = useCompanyProfile()
  const brand = useMemo(
    () => (company ? emailBrandOf(company) : FALLBACK_BRAND),
    [company],
  )
  const variables = useMemo(() => {
    const label: VariableLabel = (key) => t(`emailPage.variables.${key}`)
    return invoiceVariables(label)
  }, [t])
  const scopes = useMemo(
    () => [{ resource: "invoices", label: t("emailPage.invoices"), variables }],
    [t, variables],
  )
  return (
    <div className="space-y-6">
      <PageHeader title={t("app.pages.email")} lead={t("emailPage.lead")} />
      <Section
        title={t("emailPage.composerTitle")}
        description={t("emailPage.composerDescription")}
      >
        <SegmentedControl
          aria-label={t("emailPage.serverLabel")}
          value={server}
          onValueChange={setServer}
          options={[
            { value: "accepts", label: t("emailPage.serverAccepts") },
            { value: "refuses", label: t("emailPage.serverRefuses") },
          ]}
        />
        <div data-testid="email-composer">
          <EmailComposer
            resource="invoices"
            defaultTo={[LETTER_CONTACTS[0]?.email ?? ""]}
            contacts={LETTER_CONTACTS}
            variables={variables}
            signature={t("emailPage.signature")}
            brand={brand}
            onSend={() => sendDemoLetter(server === "refuses")}
          />
        </div>
      </Section>
      <Section
        title={t("emailPage.deniedTitle")}
        description={t("emailPage.deniedDescription")}
      >
        <div data-testid="email-denied" className="max-w-sm">
          <EmailComposer
            defaultTo={LETTER_CONTACTS.map(({ email }) => email)}
            defaultSubject={t("emailPage.deniedSubject")}
            defaultBody={t("emailPage.deniedBody")}
            templates={false}
            deniedReason={t("emailPage.deniedReason")}
            onSend={() => sendDemoLetter(false)}
          />
        </div>
      </Section>
      <SystemLettersSection brand={brand} />
      <Section
        title={t("emailPage.templatesTitle")}
        description={t("emailPage.templatesDescription")}
      >
        <div data-testid="message-templates">
          <MessageTemplateSettings
            scopes={scopes}
            brand={brand}
            headingLevel={3}
          />
        </div>
      </Section>
    </div>
  )
}
