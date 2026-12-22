import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useLogout } from "@/registry/lib/ra-core"

import { useAuthMethods, useErpAuthProvider } from "@/registry/erp/auth-layout"
import { SessionTimeout } from "@/registry/erp/session-timeout"
import { useRefreshMe, useResetUserData } from "@/registry/hooks/use-me"
import { isApiError } from "@/registry/lib/api"
import { ME_QUERY_KEY, type Me } from "@/registry/lib/auth"
import {
  getSessionExpiresAt,
  subscribeAuthEvents,
  subscribeSessionExpiry,
} from "@/registry/lib/session"

/** Запити ra-core ("auth", …), що на 401 самі ведуть на вхід. */
const RA_SELF_LOGOUT = new Set([
  "checkAuth",
  "getPermissions",
  "handleCallback",
])

/**
 * Охорона сесії (ADR-0010) — ставиться один раз, коли користувач увійшов:
 *
 * - за `warnSeconds` до кінця сесії (заголовок `X-Session-Expires-At`) чи автовиходу через
 *   бездіяльність (`idleTimeoutMinutes` з `GET /auth/methods` чи пропс `idleMinutes`) — діалог із
 *   відліком і «Продовжити роботу»;
 * - на нулі — вихід і сторінка входу (без мережі — лише тут: дані однаково ховаються);
 * - 401 у будь-якому запиті кешу (сервер завершив сесію) — сторінка входу, як для dataProvider;
 * - вихід в іншій вкладці виходить і тут; вхід в іншій вкладці оновлює профіль.
 * Попередження й відлік — `erp/session-timeout`; бездіяльність рахується по всіх вкладках разом (lib/session).
 */
export function SessionGuard({
  idleMinutes: idleOverride,
  warnSeconds,
}: {
  /**
   * Автовихід після бездіяльності, хв. Без пропса — політика сервера (`idleTimeoutMinutes` з
   * `GET /auth/methods`); null — лише термін сесії сервера.
   */
  idleMinutes?: number | null
  warnSeconds?: number
}) {
  const provider = useErpAuthProvider()
  // Поки політика сервера не завантажилась (чи не завантажилась зовсім), автовихід через
  // бездіяльність не діє; термін сесії сервера діє завжди.
  const methods = useAuthMethods({ enabled: idleOverride === undefined })
  const idleMinutes =
    idleOverride === undefined ? methods.data?.idleTimeoutMinutes : idleOverride
  const logout = useLogout()
  const queryClient = useQueryClient()
  const resetUserData = useResetUserData()
  const refreshMe = useRefreshMe()
  const expiresAt = React.useSyncExternalStore(
    subscribeSessionExpiry,
    getSessionExpiresAt,
    () => null,
  )
  const signedOut = React.useRef(false)
  // «Вийти» надіслано, сервер ще не відповів.
  const isSigningOut = React.useRef(false)

  React.useEffect(
    () =>
      subscribeAuthEvents((event) => {
        if (event.type === "logout") {
          void logout({ remote: true })
          return
        }
        // Вхід в іншій вкладці: та сама cookie могла стати сесією іншої людини чи «Увійти як…» —
        // тоді дані попередньої не показуємо навіть до перезапиту.
        const before = queryClient.getQueryData<Me | null>(ME_QUERY_KEY)
        // useRefreshMe кладе в кеш найсвіжіший профіль, навіть якщо відповіді прийшли не по черзі.
        refreshMe().then(
          (me) => {
            if (
              me?.id !== before?.id ||
              me?.impersonator?.id !== before?.impersonator?.id
            )
              resetUserData()
          },
          // useMe перезапитає профіль сам, і помилка (зокрема 401) піде звичним шляхом.
          () => queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
        )
      }),
    [logout, queryClient, refreshMe, resetUserData],
  )

  // Сесію завершив сервер (адміністратор, «вийти на інших пристроях», блокування): запити кіта
  // йдуть повз dataProvider, тож 401 ловимо в кеші. Сесії на сервері вже немає — лише стан тут.
  // Запити ra-core, що на 401 виходять самі (checkAuth, права, повернення з SSO), пропускаємо.
  React.useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") return
        const key: unknown = event.query.queryKey
        if (
          Array.isArray(key) &&
          key[0] === "auth" &&
          RA_SELF_LOGOUT.has(String(key[1]))
        )
          return
        const error: unknown = event.action.error
        if (!isApiError(error) || error.status !== 401 || signedOut.current)
          return
        signedOut.current = true
        void logout({ remote: true })
      }),
    [logout, queryClient],
  )

  return (
    <SessionTimeout
      idleMinutes={idleMinutes}
      expiresAt={expiresAt}
      warnSeconds={warnSeconds}
      onExtend={() => provider.extendSession()}
      // Вихід кнопкою: сесія на сервері має закінчитись, інакше людина думатиме, що вийшла (чужий ПК).
      onSignOut={async () => {
        signedOut.current = true
        isSigningOut.current = true
        try {
          await logout()
        } catch (error) {
          signedOut.current = false
          throw error
        } finally {
          isSigningOut.current = false
        }
      }}
      // Вихід за таймером: без мережі сервер не відповість, але дані на екрані однаково ховаємо.
      onExpire={() => {
        // Час скінчився, поки «Вийти» чекає на сервер: дані ховаємо одразу; не вийде — людина побачить сповіщення.
        if (isSigningOut.current) {
          void logout({ remote: true })
          return
        }
        if (signedOut.current) return
        signedOut.current = true
        void logout().catch(() => logout({ remote: true }))
      }}
    />
  )
}
