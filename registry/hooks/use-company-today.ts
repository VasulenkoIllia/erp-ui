import { useCompanyProfile } from "@/registry/hooks/use-company-profile"
import { todayIn, type CalendarDate } from "@/registry/lib/dates"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukPeriodLock } from "@/registry/lib/i18n-uk-period-lock"
import { periodLockToday } from "@/registry/lib/period-lock"
import { isTimeZone } from "@/registry/lib/time-zone"
import { useUserTimeZone } from "@/registry/lib/user-timezone"

export interface CompanyToday {
  /** Сьогоднішній день компанії. */
  readonly today: CalendarDate
  /** Пояс, у якому його пораховано: компанії, а без нього в профілі — людини. */
  readonly timeZone: string | undefined
  /** Підказка людині, у якої зараз інший день, ніж у компанії; інакше `null`. */
  readonly hint: string | null
}

/**
 * «Сьогодні» компанії (ADR-0112): день у часовому поясі з профілю компанії (`timezone`). Закриті
 * періоди, роки компанії й винятки рахують день так само, як сервер: двоє людей у різних поясах бачать
 * той самий день. Пояс людини — запас, поки профіль не завантажився чи поясу в ньому немає.
 */
export function useCompanyToday(): CompanyToday {
  const t = useErpUiT(ukPeriodLock)
  const format = useFormat()
  const userTimeZone = useUserTimeZone()
  const { data: profile } = useCompanyProfile()
  const companyTimeZone =
    profile?.timezone && isTimeZone(profile.timezone) ? profile.timezone : null
  const timeZone = companyTimeZone ?? userTimeZone
  const today = periodLockToday(timeZone)
  return {
    today,
    timeZone,
    hint:
      companyTimeZone && today !== todayIn(userTimeZone)
        ? t("periodLock.companyDay", {
            date: format.date(today, "date"),
            zone: companyTimeZone,
          })
        : null,
  }
}
