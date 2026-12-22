import * as React from "react"
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"

import { useErpAuthProvider } from "@/registry/erp/auth-layout"
import { PageState, SectionSkeleton } from "@/registry/erp/page-state"
import { SessionList } from "@/registry/erp/session-list"
import { useRefreshAccess } from "@/registry/erp/user-access-data"
import { useCompanyId } from "@/registry/hooks/use-company"
import { isApiError } from "@/registry/lib/api"
import { companyScope } from "@/registry/lib/company-scope"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukAccess } from "@/registry/lib/i18n-uk-access"
import { ukSecurity } from "@/registry/lib/i18n-uk-security"
import {
  ADMIN_QUERY_KEYS,
  type AdminSession,
} from "@/registry/lib/security-policy"
import { Button } from "@/registry/ui/button"
import { Field, FieldLabel } from "@/registry/ui/field"
import { Input } from "@/registry/ui/input"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Сесії для адміністратора (ADR-0013): сесії одного користувача з «Завершити» і активні сесії всієї
 * компанії з пошуком за ім'ям чи email (право `users:update`).
 */

/**
 * Сесії одного користувача з відповіді `GET /users/:id/access`: «Завершити» кожну. Людина понад
 * «стелю» (`deniedReason`, ADR-0034) — «Завершити» неактивна з причиною в описі кнопки й над
 * списком (`showReason={false}` — над списком її показує батько); `checking` — ще невідомо, чи
 * можна (`useAccessCeiling`).
 */
export function UserSessionsList({
  userId,
  sessions,
  deniedReason,
  checking = false,
  showReason = true,
}: {
  userId: string
  sessions: readonly AdminSession[]
  deniedReason?: string
  checking?: boolean
  showReason?: boolean
}) {
  const provider = useErpAuthProvider()
  const refresh = useRefreshAccess()
  const list = (
    <SessionList
      owner="other"
      sessions={sessions}
      deniedReason={deniedReason}
      disabled={checking}
      onEnd={({ id }) => provider.admin.endSession(id)}
      onEnded={() => refresh(userId)}
    />
  )
  const endable = sessions.some((session) => !session.current)
  return deniedReason && showReason && endable ? (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{deniedReason}</p>
      {list}
    </div>
  ) : (
    list
  )
}

/* ------------------------- Активні сесії компанії ------------------------- */

const PER_PAGE = 20

/** Активні сесії всіх користувачів: пошук за ім'ям чи email, завершення сесії. */
export function ActiveSessionsSection() {
  const t = useErpUiT(ukAccess, ukSecurity)
  const provider = useErpAuthProvider()
  const queryClient = useQueryClient()
  const ids = React.useId()
  const [search, setSearch] = React.useState("")
  const [q, setQ] = React.useState("")

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search)
    }, 300)
    return () => {
      clearTimeout(timer)
    }
  }, [search])

  const companyId = useCompanyId()
  const query = useInfiniteQuery({
    queryKey: [...ADMIN_QUERY_KEYS.sessions, q.trim(), companyScope(companyId)],
    queryFn: ({ pageParam }) =>
      provider.admin.getSessions(q, pageParam, PER_PAGE),
    refetchOnMount: "always",
    initialPageParam: 1,
    getNextPageParam: (last, pages) =>
      pages.length * PER_PAGE < last.total ? pages.length + 1 : undefined,
  })

  let body: React.ReactNode
  if (query.isPending) body = <SectionSkeleton rows={3} />
  else if (query.isError)
    body =
      isApiError(query.error) && query.error.status === 403 ? (
        <PageState kind="forbidden" className="min-h-40" />
      ) : (
        <PageState
          kind="error"
          className="min-h-40"
          onRetry={() => {
            void query.refetch()
          }}
        />
      )
  else {
    const sessions = query.data.pages.flatMap((page) => page.data)
    const total = query.data.pages[0]?.total ?? 0
    body = (
      <>
        <SessionList
          owner="other"
          showUser
          label={t("userAccess.allSessionsLabel")}
          sessions={sessions}
          onEnd={({ id }) => provider.admin.endSession(id)}
          onEnded={(session) =>
            Promise.all([
              queryClient.invalidateQueries({
                queryKey: ADMIN_QUERY_KEYS.sessions,
              }),
              session &&
                queryClient.invalidateQueries({
                  queryKey: ADMIN_QUERY_KEYS.userAccess(session.user.id),
                }),
            ])
          }
        />
        {sessions.length ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t("userAccess.shown", { shown: sessions.length, total })}
            </p>
            {query.hasNextPage ? (
              <Button
                variant="outline"
                size="sm"
                disabled={query.isFetchingNextPage}
                onClick={() => {
                  void query.fetchNextPage()
                }}
              >
                {query.isFetchingNextPage ? <Spinner aria-hidden /> : null}
                {t("userAccess.more")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </>
    )
  }

  return (
    <div className="@container space-y-4" data-slot="active-sessions">
      <Field className="@md:max-w-sm">
        <FieldLabel htmlFor={`${ids}-q`}>
          {t("userAccess.searchLabel")}
        </FieldLabel>
        <Input
          id={`${ids}-q`}
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
          }}
        />
      </Field>
      {body}
    </div>
  )
}
