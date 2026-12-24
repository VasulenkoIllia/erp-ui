/**
 * Вебхуки (ADR-0013, PF11/PF17): сервер повідомляє зовнішні системи (банк, 1С, CRM) про події —
 * запис створено, оплачено, змінено.
 *
 * Контракт (під `/api/v1`, право `webhooks:read` / `webhooks:update`):
 * - `GET /webhooks` → { webhooks, events }: підписки й події, на які можна підписатися.
 * - `POST /webhooks` { url, description, events, active } → { webhook, secret } — секрет підпису
 *   показується один раз; після повторного підтвердження (ADR-0010).
 * - `PATCH /webhooks/:id` { url?, description?, events?, active? } → webhook; зміна адреси — після
 *   повторного підтвердження. `DELETE /webhooks/:id` → 204.
 * - `POST /webhooks/:id/rotate-secret` → { secret } (повторне підтвердження).
 * - `POST /webhooks/:id/test` → доставка тестової події `ping`.
 * - `GET /webhooks/:id/deliveries?page=&perPage=` → { data, total }, новіші першими;
 *   `POST /webhook-deliveries/:id/redeliver` → нова спроба тієї ж доставки.
 * - Адреса — лише `https://` (для розробки — `http://localhost`); інакше 422 `url: "insecure"`.
 *
 * Запит до адреси підписки (для бекенду проекту):
 * - `POST`, тіло — JSON `{ id, type, createdAt, data }`;
 * - заголовки `X-Erp-Event`, `X-Erp-Delivery`, `X-Erp-Signature: t=<unix>,v1=<hex>`, де `v1` —
 *   HMAC-SHA256 секрету від рядка `<t>.<тіло>`; одержувач відкидає запити старші за 5 хв;
 * - успіх — будь-який 2xx за 10 с; інакше повтори з паузою (1 хв, 5 хв, 30 хв, 2 год, 6 год);
 * - після 3 діб невдач підписка вимикається, адміністратор отримує лист.
 */
import { z } from "zod"

import { listResultSchema, type ApiClient } from "@/registry/lib/api"
import { callEndpoint, type EndpointMap } from "@/registry/lib/endpoints"

/* --------------------------------- Схеми --------------------------------- */

export const webhookSchema = z.object({
  id: z.string(),
  url: z.string(),
  description: z.string().optional(),
  events: z.array(z.string()),
  active: z.boolean(),
  /** Початок секрету, щоб розрізнити: «whsec_3f9a…». */
  secretPrefix: z.string(),
  createdAt: z.string(),
  lastDelivery: z
    .object({
      at: z.string(),
      status: z.enum(["success", "failed"]),
      statusCode: z.number().int().optional(),
    })
    .nullable(),
  /** Невдалих доставок поспіль. */
  failures: z.number().int().min(0),
})
export type Webhook = z.infer<typeof webhookSchema>

export const webhookEventTypeSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** Розділ для групування: «Рахунки». */
  group: z.string().optional(),
  description: z.string().optional(),
})
export type WebhookEventType = z.infer<typeof webhookEventTypeSchema>

const webhooksSchema = z.object({
  webhooks: z.array(webhookSchema),
  events: z.array(webhookEventTypeSchema),
})
export type Webhooks = z.infer<typeof webhooksSchema>

const createdSchema = z.object({ webhook: webhookSchema, secret: z.string() })
export type WebhookCreated = z.infer<typeof createdSchema>

const secretSchema = z.object({ secret: z.string() })

export const webhookDeliverySchema = z.object({
  id: z.string(),
  webhookId: z.string(),
  event: z.string(),
  at: z.string(),
  status: z.enum(["success", "failed", "pending"]),
  statusCode: z.number().int().optional(),
  durationMs: z.number().int().min(0).optional(),
  /** Котра спроба (1 — перша). */
  attempt: z.number().int().min(1),
  /** Чому не вдалося без відповіді: «Timeout», «DNS». */
  error: z.string().optional(),
  request: z.object({
    headers: z.record(z.string(), z.string()),
    body: z.string(),
  }),
  response: z
    .object({
      body: z.string().optional(),
    })
    .optional(),
})
export type WebhookDelivery = z.infer<typeof webhookDeliverySchema>

const deliveriesPageSchema = listResultSchema(webhookDeliverySchema)
export type WebhookDeliveriesPage = z.infer<typeof deliveriesPageSchema>

/** Тіло `POST /webhooks`; `PATCH /webhooks/:id` бере будь-яку частину цих полів. */
export const webhookInputSchema = z.object({
  url: z.string(),
  description: z.string().optional(),
  events: z.array(z.string()),
  active: z.boolean(),
})
export type WebhookInput = z.infer<typeof webhookInputSchema>

const WEBHOOKS_NORM = "ADR-0013"

/** Адреси вебхуків (перелік — ADR-0109). */
export const WEBHOOK_ENDPOINTS = {
  list: {
    method: "GET",
    path: "/webhooks",
    response: webhooksSchema,
    norm: WEBHOOKS_NORM,
    errors: ["forbidden"],
  },
  create: {
    method: "POST",
    path: "/webhooks",
    request: webhookInputSchema,
    response: createdSchema,
    norm: WEBHOOKS_NORM,
    errors: [
      "forbidden",
      "validation",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  update: {
    method: "PATCH",
    path: "/webhooks/:id",
    request: webhookInputSchema.partial(),
    response: webhookSchema,
    norm: WEBHOOKS_NORM,
    errors: [
      "forbidden",
      "not_found",
      "validation",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  remove: {
    method: "DELETE",
    path: "/webhooks/:id",
    norm: WEBHOOKS_NORM,
    errors: ["forbidden", "not_found", "impersonation_forbidden"],
  },
  rotateSecret: {
    method: "POST",
    path: "/webhooks/:id/rotate-secret",
    response: secretSchema,
    norm: WEBHOOKS_NORM,
    errors: [
      "forbidden",
      "not_found",
      "reauth_required",
      "impersonation_forbidden",
    ],
  },
  test: {
    method: "POST",
    path: "/webhooks/:id/test",
    response: webhookDeliverySchema,
    norm: WEBHOOKS_NORM,
    errors: ["forbidden", "not_found", "impersonation_forbidden"],
  },
  deliveries: {
    method: "GET",
    path: "/webhooks/:id/deliveries",
    response: deliveriesPageSchema,
    norm: WEBHOOKS_NORM,
    errors: ["forbidden", "not_found", "validation"],
  },
  redeliver: {
    method: "POST",
    path: "/webhook-deliveries/:id/redeliver",
    response: webhookDeliverySchema,
    norm: WEBHOOKS_NORM,
    errors: ["forbidden", "not_found", "impersonation_forbidden"],
  },
} as const satisfies EndpointMap

/** Адреса підписки: https, а для розробки — http://localhost. */
export function webhookUrlIssue(
  value: string,
): "required" | "invalid" | "insecure" | null {
  const text = value.trim()
  if (!text) return "required"
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return "invalid"
  }
  if (url.protocol === "https:") return url.hostname ? null : "invalid"
  if (url.protocol !== "http:") return "invalid"
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    ? null
    : "insecure"
}

/* -------------------------------- Клієнт API -------------------------------- */

export interface WebhooksApi {
  list: () => Promise<Webhooks>
  create: (input: WebhookInput) => Promise<WebhookCreated>
  update: (id: string, patch: Partial<WebhookInput>) => Promise<Webhook>
  remove: (id: string) => Promise<void>
  rotateSecret: (id: string) => Promise<string>
  /** Надіслати тестову подію `ping`. */
  test: (id: string) => Promise<WebhookDelivery>
  getDeliveries: (
    id: string,
    page: number,
    perPage: number,
  ) => Promise<WebhookDeliveriesPage>
  redeliver: (deliveryId: string) => Promise<WebhookDelivery>
}

export function createWebhooksApi(client: ApiClient): WebhooksApi {
  return {
    list: () => callEndpoint(client, WEBHOOK_ENDPOINTS.list),
    create: (input) =>
      callEndpoint(client, WEBHOOK_ENDPOINTS.create, { body: input }),
    update: (id, patch) =>
      callEndpoint(client, WEBHOOK_ENDPOINTS.update, {
        params: { id },
        body: patch,
      }),
    async remove(id) {
      await callEndpoint(client, WEBHOOK_ENDPOINTS.remove, { params: { id } })
    },
    async rotateSecret(id) {
      const { secret } = await callEndpoint(
        client,
        WEBHOOK_ENDPOINTS.rotateSecret,
        { params: { id } },
      )
      return secret
    },
    test: (id) =>
      callEndpoint(client, WEBHOOK_ENDPOINTS.test, { params: { id } }),
    getDeliveries: (id, page, perPage) =>
      callEndpoint(client, WEBHOOK_ENDPOINTS.deliveries, {
        params: { id },
        query: { page: String(page), perPage: String(perPage) },
      }),
    redeliver: (deliveryId) =>
      callEndpoint(client, WEBHOOK_ENDPOINTS.redeliver, {
        params: { id: deliveryId },
      }),
  }
}

export const WEBHOOK_QUERY_KEYS = {
  list: ["erp-ui", "webhooks"],
  deliveries: (id: string) => ["erp-ui", "webhooks", id, "deliveries"],
} as const
