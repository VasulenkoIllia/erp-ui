import { PageHeader } from "./PageHeader"
import { useLightAccessT } from "./light-access-model"
import {
  ChallengeSection,
  ReauthSection,
  TotpSection,
} from "./light-access-forms"
import { SessionsSection, TimeoutSection } from "./light-access-sessions"

/**
 * Легкий набір у демо, вхід і безпека (ADR-0119): повторне підтвердження, крок коду, застосунок кодів, де виконано
 * вхід і автовихід. Сервер — у сторінці (`light-access-model`), без моків і провайдера входу кіта.
 */
export function LightAccessPage() {
  const t = useLightAccessT()
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} lead={t("lead")} />
      <div className="grid max-w-3xl grid-cols-1 gap-6">
        <ReauthSection />
        <ChallengeSection />
        <TotpSection />
        <SessionsSection />
        <TimeoutSection />
      </div>
    </div>
  )
}
