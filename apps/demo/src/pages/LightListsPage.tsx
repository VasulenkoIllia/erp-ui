import { PageHeader } from "./PageHeader"
import {
  LookupSection,
  LookupStatesSection,
  PinSection,
} from "./light-lists-lookup"
import { useLightListsT } from "./light-lists-model"
import { InvoicesSection } from "./light-lists-table"

/**
 * Легкий набір у демо, списки й пошук (ADR-0120): вкладки з числами, фільтри, масові дії, закріплення й вибір запису.
 * Сервер — у сторінці (`light-lists-model`), без моків і шару даних кіта.
 */
export function LightListsPage() {
  const t = useLightListsT()
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} lead={t("lead")} />
      <InvoicesSection />
      <LookupSection />
      <LookupStatesSection />
      <PinSection />
    </div>
  )
}
