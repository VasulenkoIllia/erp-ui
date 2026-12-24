/**
 * Центр сповіщень (ADR-0014, PF10/UI02): сповіщення в застосунку — дзвіник із лічильником і
 * інбокс. Які події й якими каналами — налаштування користувача (lib/notification-settings).
 *
 * Контракт (під `/api/v1`, для користувача, що увійшов):
 * - `GET /notifications?status=all|unread&page=&perPage=` → { data, total, unread }, новіші першими;
 * - `GET /notifications/unread-count` → { count } — для дзвіника: перечитується за подією
 *   `notifications.created` каналу реального часу (lib/realtime), без каналу — раз на хвилину. Запит
 *   фоновий (`X-Background-Request: 1`): сервер не продовжує ним ковзну сесію;
 * - `PATCH /notifications/:id` { read } → сповіщення; `POST /notifications/read-all` → 204;
 * - сповіщення: тип (подія з налаштувань), заголовок і текст мовою `Accept-Language`, важливість,
 *   хто спричинив, `link` — шлях у застосунку, куди веде клік;
 * - підписка пристрою на web push — `inbox.push`, контракт у `lib/web-push` (ADR-0046).
 */
import { z } from "zod"

import type { ApiClient } from "@/registry/lib/api"
import { callEndpoint, type EndpointMap } from "@/registry/lib/endpoints"
import { createPushApi, type PushApi } from "@/registry/lib/web-push"

/** Ресурс сповіщень: подія каналу реального часу, сценарії моків. */
export const NOTIFICATIONS_RESOURCE = "notifications"

export const NOTIFICATION_SEVERITIES = [
  "info",
  "success",
  "warning",
  "error",
] as const

export const notificationSchema = z.object({
  id: z.string(),
  /** Подія: `invoices.overdue`, `security.new_sign_in`. */
  type: z.string(),
  title: z.string(),
  body: z.string().optional(),
  createdAt: z.string(),
  readAt: z.string().nullable(),
  severity: z.enum(NOTIFICATION_SEVERITIES).optional(),
  actor: z.object({ name: z.string() }).optional(),
  /** Шлях у застосунку: `/invoices/42`. */
  link: z.string().optional(),
})
export type AppNotification = z.infer<typeof notificationSchema>

const pageSchema = z.object({
  data: z.array(notificationSchema),
  total: z.number().int().min(0),
  unread: z.number().int().min(0),
})
export type NotificationsPage = z.infer<typeof pageSchema>

const countSchema = z.object({ count: z.number().int().min(0) })

const NOTIFICATIONS_NORM = "ADR-0014"

/** Адреси центру сповіщень (перелік — ADR-0109); підписка пристрою — `PUSH_ENDPOINTS`. */
export const NOTIFICATION_ENDPOINTS = {
  list: {
    method: "GET",
    path: "/notifications",
    response: pageSchema,
    norm: NOTIFICATIONS_NORM,
  },
  unreadCount: {
    method: "GET",
    path: "/notifications/unread-count",
    response: countSchema,
    norm: NOTIFICATIONS_NORM,
  },
  markRead: {
    method: "PATCH",
    path: "/notifications/:id",
    request: z.object({ read: z.boolean() }),
    response: notificationSchema,
    norm: NOTIFICATIONS_NORM,
  },
  markAllRead: {
    method: "POST",
    path: "/notifications/read-all",
    norm: NOTIFICATIONS_NORM,
  },
} as const satisfies EndpointMap

export interface InboxApi {
  list: (
    status: "all" | "unread",
    page: number,
    perPage: number,
  ) => Promise<NotificationsPage>
  unreadCount: () => Promise<number>
  markRead: (id: string, read: boolean) => Promise<AppNotification>
  markAllRead: () => Promise<void>
  /** Web push на цьому пристрої. */
  push: PushApi
}

export function createInboxApi(client: ApiClient): InboxApi {
  return {
    list: (status, page, perPage) =>
      callEndpoint(client, NOTIFICATION_ENDPOINTS.list, {
        query: { status, page: String(page), perPage: String(perPage) },
      }),
    async unreadCount() {
      const { count } = await callEndpoint(
        client,
        NOTIFICATION_ENDPOINTS.unreadCount,
        { background: true },
      )
      return count
    },
    markRead: (id, read) =>
      callEndpoint(client, NOTIFICATION_ENDPOINTS.markRead, {
        params: { id },
        body: { read },
      }),
    async markAllRead() {
      await callEndpoint(client, NOTIFICATION_ENDPOINTS.markAllRead)
    },
    push: createPushApi(client),
  }
}

export const INBOX_QUERY_KEYS = {
  all: ["erp-ui", "inbox"],
  count: ["erp-ui", "inbox", "count"],
  list: (status: "all" | "unread") => ["erp-ui", "inbox", "list", status],
} as const
