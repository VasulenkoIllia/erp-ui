import { QueryClient } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"

import { CoreAdminContext, type AuthProvider } from "@/registry/lib/ra-core"
import { useLostReasonPrompt } from "@/registry/modules/B2-deals/components/lost-reason"
import {
  DEFAULT_DEALS_CLIENTS,
  DEFAULT_DEALS_CONTACTS,
  DEFAULT_LOST_REASON_KIND,
  type Deal,
} from "@/registry/modules/B2-deals/contract"
import { createDealsFixtures } from "@/registry/modules/B2-deals/fixtures"
import {
  DealsModuleContext,
  dealsPaths,
} from "@/registry/modules/B2-deals/module-context"

/**
 * Крок B2b (ADR-0117): питання причини програшу на дошці. В інші колонки — без питання; поки діалог відкритий, друге
 * перенесення в «Програно» скасовується; сторінку покинули з відкритим діалогом — перенесення скасоване, а не чекає.
 */

const authProvider: AuthProvider = {
  login: () => Promise.resolve(),
  logout: () => Promise.resolve(),
  checkAuth: () => Promise.resolve(),
  checkError: () => Promise.resolve(),
  getPermissions: () => Promise.resolve([]),
  canAccess: () => Promise.resolve(false),
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <CoreAdminContext
      queryClient={new QueryClient()}
      authProvider={authProvider}
    >
      <DealsModuleContext
        value={{
          extension: {},
          paths: dealsPaths("/m/B2"),
          preload: () => undefined,
          clients: DEFAULT_DEALS_CLIENTS,
          contacts: DEFAULT_DEALS_CONTACTS,
          lostReasonKind: DEFAULT_LOST_REASON_KIND,
        }}
      >
        {children}
      </DealsModuleContext>
    </CoreAdminContext>
  )
}

const deals: readonly Deal[] = createDealsFixtures().deals.slice(0, 2)

describe("модуль B2: питання причини програшу", () => {
  it("інша колонка — без питання; друге питання при відкритому — скасоване; сторінку покинули — перше скасоване", async () => {
    const { result, unmount } = renderHook(() => useLostReasonPrompt(), {
      wrapper: Wrapper,
    })
    expect(result.current.prepareMove(deals, "won")).toEqual({})
    expect(result.current.dialog).toBeNull()

    let first: Promise<unknown> | null = null
    act(() => {
      first = result.current.prepareMove(deals, "lost") as Promise<unknown>
    })
    expect(result.current.dialog).not.toBeNull()
    expect(result.current.prepareMove(deals.slice(1), "lost")).toBeNull()

    unmount()
    await expect(first).resolves.toBeNull()
  })
})
