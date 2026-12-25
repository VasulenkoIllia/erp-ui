/**
 * Мок «Увійти як…» (ADR-0011, ADR-0032): адміністратор із `users:impersonate` починає й завершує
 * роботу від імені людини компанії запиту — з причиною, повторним підтвердженням і записом у журнал
 * входів людини й журнал аудиту. Обробники бере `createAccountHandlers` (`lib/mock-account`).
 * Права адміністратора й людини — у компанії запиту (ADR-0034).
 */
import type { HttpHandler } from "msw/http"

import { AUTH_ENDPOINTS } from "@/registry/lib/auth"
import {
  actorOf,
  recordSignIn,
  validation,
} from "@/registry/lib/mock-account-state"
import { recordAudit, recordCeilingDenied } from "@/registry/lib/mock-audit"
import {
  mockManagesUserElsewhere,
  mockPermissionsIn,
  mockRequestPermissions,
} from "@/registry/lib/mock-company-roles"
import { mockEndpoint } from "@/registry/lib/mock-endpoint"
import {
  currentMockUser,
  errorResponse,
  getMockSession,
  mockCompanyTarget,
  mockUsersList,
  noContent,
  unauthenticated,
  writeMockSession,
} from "@/registry/lib/mock-server"
import { mockGrantsService } from "@/registry/lib/mock-scope"
import { impersonationBlock } from "@/registry/lib/roles"

export interface ImpersonationMockOptions {
  baseUrl: string
  /** Повторне підтвердження (`lib/mock-sign-in-flow`). */
  reauthRequired: () => Response | null
}

export function createImpersonationHandlers({
  baseUrl,
  reauthRequired,
}: ImpersonationMockOptions): HttpHandler[] {
  return [
    mockEndpoint(baseUrl, AUTH_ENDPOINTS.impersonate, async ({ request }) => {
      const admin = currentMockUser()
      const session = getMockSession()
      if (!admin || !session) return unauthenticated()
      if (session.impersonatorId)
        return errorResponse(409, {
          code: "conflict",
          message: "Already impersonating",
        })
      // Права обох — у компанії запиту (ADR-0034).
      const access = mockRequestPermissions(request, admin)
      if (access instanceof Response) return access
      if (!mockGrantsService(access.permissions, "users", "impersonate"))
        return errorResponse(403, {
          code: "forbidden",
          message: "Missing users:impersonate",
        })
      const body = (await request.json()) as {
        userId?: string
        reason?: string
      }
      const target = mockCompanyTarget(request, admin, body.userId)
      if (target instanceof Response) return target
      if (target.id === admin.id) return validation({ userId: "invalid" })
      // Іншого адміністратора, адміністратора платформи чи людину з правами, яких немає в
      // адміністратора, — ні: інакше «Увійти як…» обходить розподіл прав («стеля», ADR-0032,
      // ADR-0036). Людину, що працює ще там, де він нею не керує, теж: її сесія показує входи й
      // фактори всіх компаній (ADR-0040). До повторного підтвердження: слабшого не просять пароль,
      // щоб потім відмовити.
      if (
        target.isPlatformAdmin === true ||
        impersonationBlock(
          access.permissions,
          mockPermissionsIn(target, access.companyId),
        ) ||
        !mockManagesUserElsewhere(admin, target, access.companyId)
      ) {
        recordCeilingDenied({
          action: "auth.impersonation_started",
          category: "auth",
          companyId: access.companyId,
          target: { type: "users", id: target.id, name: target.name },
        })
        return errorResponse(403, {
          code: "forbidden",
          message: "Cannot impersonate an administrator or a stronger user",
        })
      }
      const reason = body.reason?.trim() ?? ""
      if (!reason) return validation({ reason: "required" })
      const reauth = reauthRequired()
      if (reauth) return reauth
      writeMockSession({
        ...session,
        userId: target.id,
        impersonatorId: admin.id,
        // «Стелю» перевірили лише тут: інша компанія людини — 403 (`mockRequestCompany`).
        impersonationCompanyId: access.companyId ?? undefined,
        reauthUntil: undefined,
        // Нова адреса, що чекає на код, — адміністратора, а не людини, від імені якої він працює.
        pendingEmail: undefined,
      })
      recordSignIn(target, {
        result: "success",
        method: "impersonation",
        impersonatedBy: admin.name,
      })
      recordAudit({
        action: "auth.impersonation_started",
        category: "auth",
        companyId: access.companyId,
        actor: actorOf(admin),
        target: { type: "users", id: target.id, name: target.name },
        reason,
      })
      return noContent()
    }),

    mockEndpoint(baseUrl, AUTH_ENDPOINTS.stopImpersonation, () => {
      const session = getMockSession()
      if (session?.stage !== "authenticated") return unauthenticated()
      if (!session.impersonatorId)
        return errorResponse(409, {
          code: "conflict",
          message: "Not impersonating",
        })
      writeMockSession({
        ...session,
        userId: session.impersonatorId,
        impersonatorId: undefined,
        impersonationCompanyId: undefined,
        reauthUntil: undefined,
      })
      const admin = mockUsersList().find((u) => u.id === session.impersonatorId)
      const target = mockUsersList().find((u) => u.id === session.userId)
      if (admin)
        recordAudit({
          action: "auth.impersonation_ended",
          category: "auth",
          companyId: session.impersonationCompanyId,
          actor: actorOf(admin),
          ...(target
            ? { target: { type: "users", id: target.id, name: target.name } }
            : {}),
        })
      return noContent()
    }),
  ]
}
