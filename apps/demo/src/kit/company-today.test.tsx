import { QueryClient } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type * as React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useCompanyToday } from "@/registry/hooks/use-company-today"
import type { ErpAuthProvider } from "@/registry/lib/auth"
import type { CompanyProfile } from "@/registry/lib/company"
import { todayIn } from "@/registry/lib/dates"
import { CoreAdminContext } from "@/registry/lib/ra-core"
import { setUserTimeZone } from "@/registry/lib/user-timezone"

/**
 * День компанії у формі (ADR-0112): день рахується в поясі компанії, а людина, у якої зараз інший
 * день, бачить підказку. Пояси на 25 годин один від одного: дні різні в будь-яку мить, годинник
 * підміняти не треба.
 */
const COMPANY_ZONE = "Pacific/Kiritimati"
const USER_ZONE = "Pacific/Pago_Pago"
/** Інший пояс із тим самим зсувом, що в людини: день завжди той самий. */
const SAME_DAY_ZONE = "Pacific/Midway"

function renderToday(profile: Partial<CompanyProfile>) {
  const get = vi.fn(() => Promise.resolve(profile))
  const authProvider = { company: { get } } as unknown as ErpAuthProvider
  const queryClient = new QueryClient()
  const hook = renderHook(() => useCompanyToday(), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <CoreAdminContext queryClient={queryClient} authProvider={authProvider}>
        {children}
      </CoreAdminContext>
    ),
  })
  /** Профіль компанії вже прийшов і хук його прочитав: запит завершено, чергу рендерів злито. */
  const loaded = async () => {
    await waitFor(() => {
      expect(get).toHaveBeenCalled()
      expect(queryClient.isFetching()).toBe(0)
    })
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
  }
  return { ...hook, loaded }
}

afterEach(() => {
  // Хук ще змонтований (його знімає `cleanup` пізніше): зміна поясу — під `act`.
  act(() => {
    setUserTimeZone(undefined)
  })
})

describe("useCompanyToday", () => {
  it("рахує день у поясі компанії й підказує людині з іншим днем", async () => {
    setUserTimeZone(USER_ZONE)
    const { result } = renderToday({ timezone: COMPANY_ZONE })

    // Поки профіль у дорозі — день людини, без підказки.
    expect(result.current.timeZone).toBe(USER_ZONE)
    expect(result.current.hint).toBeNull()

    await waitFor(() => {
      expect(result.current.timeZone).toBe(COMPANY_ZONE)
    })
    expect(result.current.today).toBe(todayIn(COMPANY_ZONE))
    expect(result.current.today).not.toBe(todayIn(USER_ZONE))
    expect(result.current.hint).toContain(COMPANY_ZONE)
  })

  it("не підказує, коли день у людини той самий", async () => {
    setUserTimeZone(USER_ZONE)
    const { result } = renderToday({ timezone: SAME_DAY_ZONE })

    // Пояс компанії застосовано, а день той самий: підказки немає.
    await waitFor(() => {
      expect(result.current.timeZone).toBe(SAME_DAY_ZONE)
    })
    expect(result.current.today).toBe(todayIn(USER_ZONE))
    expect(result.current.hint).toBeNull()
  })

  it("бере день людини, коли пояс компанії не задано чи невідомий", async () => {
    setUserTimeZone(USER_ZONE)
    const { result, loaded } = renderToday({ timezone: "Mars/Olympus" })

    // Профіль завантажився, а пояс лишився людини: невідомий пояс не ламає форму.
    await loaded()
    expect(result.current.timeZone).toBe(USER_ZONE)
    expect(result.current.today).toBe(todayIn(USER_ZONE))
    expect(result.current.hint).toBeNull()
  })
})
