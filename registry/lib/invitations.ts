/**
 * Запрошення колег (ADR-0014, PF01/A2): адміністратор запрошує за email із ролями; людина приймає
 * запрошення на екрані `AcceptInviteScreen` (ADR-0010) і задає ім'я та пароль.
 *
 * Контракт (під `/api/v1`, право `users:create` у компанії запиту, ADR-0033 і ADR-0035):
 * - `GET /invitations` → запрошення компанії запиту, що чекають (і прострочені), новіші першими;
 * - `POST /invitations` { email, name?, roles, message? } → запрошення; лист із посиланням
 *   `…/login/invite?token=…`, діє 7 днів. Токен — не менше 256 біт випадковості, сервер зберігає
 *   лише його хеш. Помилки — 422 `fieldErrors`: `email`: `required` / `invalid` / `taken` (людина вже
 *   в цій компанії) / `invited` (уже запрошено в цю компанію), `roles`: `required` / `invalid` (ролі
 *   немає в компанії); ролі з правами понад свої — 403 («стеля», ADR-0032); усе гаразд, а пароль не
 *   підтверджено — 403 `reauth_required`. Адреса з іншої компанії запрошується, як нова: відповідь не
 *   каже, чи є вона в застосунку (ADR-0040);
 * - `POST /invitations/:id/resend` → запрошення з новим терміном; автором стає той, хто повторив
 *   (його права перевіряться при прийнятті). Порядок відмов: чуже чи невідоме — 404, ролі
 *   понад свої права — 403, роль зникла з компанії — 422 `roles: invalid`, змінив інший — 409,
 *   частіше ніж раз на хвилину — 429 `rate_limited`, пароль не підтверджено — 403 `reauth_required`;
 * - `DELETE /invitations/:id` → 204: посилання більше не діє (410 на екрані прийняття); ролі понад
 *   свої права — 403, змінив інший — 409;
 * - під «Увійти як…» — лише `GET`, решта — 403 `impersonation_forbidden`;
 * - перевірка й прийняття (`POST /auth/invite/check`, `POST /auth/invite/accept`) — 410
 *   `token_expired`, коли термін минув або той, хто запросив, уже не може дати ці ролі в компанії
 *   запрошення (заблокований, не працює там, без `users:create` чи з меншими правами), або людина
 *   вже в цій компанії. Перевірка каже, хто відкрив посилання (`account`, `lib/invite-check`); адреса
 *   з обліковим записом приймає лише сесією цього запису, `{ token }` без імені й пароля, відповідь
 *   має `companyId`; гість чи інший запис — 409 `conflict`, під «Увійти як…» — 403 (ADR-0040).
 */
import { z } from "zod"

import type { ApiClient } from "@/registry/lib/api"
import { callEndpoint, type EndpointMap } from "@/registry/lib/endpoints"

export const invitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().optional(),
  roles: z.array(z.string()),
  invitedBy: z.string(),
  createdAt: z.string(),
  lastSentAt: z.string(),
  expiresAt: z.string(),
  /** expired — термін минув: надіслати ще раз або відкликати. */
  status: z.enum(["pending", "expired"]),
})
export type Invitation = z.infer<typeof invitationSchema>

/** Тіло `POST /invitations`. */
export const invitationInputSchema = z.object({
  email: z.string(),
  name: z.string().optional(),
  roles: z.array(z.string()),
  /** Кілька слів від адміністратора в листі. */
  message: z.string().optional(),
})
export type InvitationInput = z.infer<typeof invitationInputSchema>

const INVITATIONS_NORM = "ADR-0014"

/** Адреси запрошень колег (перелік — ADR-0109). */
export const INVITATION_ENDPOINTS = {
  list: {
    method: "GET",
    path: "/invitations",
    response: z.array(invitationSchema),
    norm: INVITATIONS_NORM,
    errors: ["forbidden"],
  },
  create: {
    method: "POST",
    path: "/invitations",
    request: invitationInputSchema,
    response: invitationSchema,
    norm: INVITATIONS_NORM,
    errors: [
      "forbidden",
      "validation",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  resend: {
    method: "POST",
    path: "/invitations/:id/resend",
    response: invitationSchema,
    norm: INVITATIONS_NORM,
    errors: [
      "forbidden",
      "not_found",
      "validation",
      "conflict",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  revoke: {
    method: "DELETE",
    path: "/invitations/:id",
    norm: INVITATIONS_NORM,
    errors: ["forbidden", "not_found", "conflict", "impersonation_forbidden"],
  },
} as const satisfies EndpointMap

export interface InvitationsApi {
  list: () => Promise<Invitation[]>
  create: (input: InvitationInput) => Promise<Invitation>
  resend: (id: string) => Promise<Invitation>
  revoke: (id: string) => Promise<void>
}

export function createInvitationsApi(client: ApiClient): InvitationsApi {
  return {
    list: () => callEndpoint(client, INVITATION_ENDPOINTS.list),
    create: (input) =>
      callEndpoint(client, INVITATION_ENDPOINTS.create, { body: input }),
    resend: (id) =>
      callEndpoint(client, INVITATION_ENDPOINTS.resend, { params: { id } }),
    async revoke(id) {
      await callEndpoint(client, INVITATION_ENDPOINTS.revoke, {
        params: { id },
      })
    },
  }
}

export const INVITATION_QUERY_KEYS = {
  list: ["erp-ui", "invitations"],
} as const

/** Термін дії запрошення, днів. */
export const INVITATION_DAYS = 7
