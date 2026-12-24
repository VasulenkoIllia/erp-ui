import { describe, expect, expectTypeOf, it } from "vitest"
import { z } from "zod"

import { createApiClient } from "@/registry/lib/api"
import type { API_ENDPOINTS } from "@/registry/lib/api-endpoints"
import {
  callEndpoint,
  type Endpoint,
  type EndpointBody,
  type EndpointMap,
  type EndpointResult,
} from "@/registry/lib/endpoints"

/** Типи переліку адрес (ADR-0109): тіло, параметри шляху й відповідь виводяться із запису. */

const noteSchema = z.object({ id: z.string(), title: z.string() })

const NOTE_ENDPOINTS = {
  one: {
    method: "GET",
    path: "/notes/:id",
    response: noteSchema,
    norm: "ADR-0002",
  },
  create: {
    method: "POST",
    path: "/notes",
    request: z.object({ title: z.string().min(1) }),
    response: noteSchema,
    norm: "ADR-0002",
  },
  // Типове значення й перетворення: клієнт шле те, що схема бере на вході.
  draft: {
    method: "POST",
    path: "/notes/drafts",
    request: z.object({
      title: z.string().default("Без назви"),
      priority: z.string().transform(Number),
    }),
    norm: "ADR-0002",
  },
  attach: {
    method: "POST",
    path: "/notes/:id/files",
    form: ["file"],
    norm: "ADR-0002",
  },
  remove: { method: "DELETE", path: "/notes/:id", norm: "ADR-0002" },
  export: {
    method: "GET",
    path: "/notes/export",
    response: "file",
    norm: "ADR-0002",
  },
} as const satisfies EndpointMap

const client = createApiClient({ baseUrl: "http://erp.test/api/v1" })

/** Записи всіх карт кіта одним об'єднанням. */
type KitEndpoint = {
  [
    Group in keyof typeof API_ENDPOINTS
  ]: (typeof API_ENDPOINTS)[Group][keyof (typeof API_ENDPOINTS)[Group]]
}[keyof typeof API_ENDPOINTS]

/** Записи, чиє тіло вивелось як `unknown`: схема є, а типу з неї немає. */
type UntypedBody<E> = E extends Endpoint
  ? unknown extends EndpointBody<E>
    ? E
    : never
  : never

describe("типи переліку адрес", () => {
  it("тіло й відповідь беруться зі схем запису", () => {
    expectTypeOf<EndpointBody<typeof NOTE_ENDPOINTS.create>>().toEqualTypeOf<{
      title: string
    }>()
    expectTypeOf<EndpointResult<typeof NOTE_ENDPOINTS.one>>().toEqualTypeOf<{
      id: string
      title: string
    }>()
    expectTypeOf<
      EndpointResult<typeof NOTE_ENDPOINTS.export>
    >().toEqualTypeOf<Blob>()
    expectTypeOf<EndpointBody<typeof NOTE_ENDPOINTS.remove>>().toBeUnknown()
  })

  it("тіло — вхід схеми: типове поле необов'язкове, перетворене — до перетворення", () => {
    expectTypeOf<EndpointBody<typeof NOTE_ENDPOINTS.draft>>().toEqualTypeOf<{
      title?: string | undefined
      priority: string
    }>()
  })

  it("тіло адреси з `form` — FormData", () => {
    expectTypeOf<
      EndpointBody<typeof NOTE_ENDPOINTS.attach>
    >().toEqualTypeOf<FormData>()
  })

  it("кожен запис кіта зі схемою тіла дає тип тіла", () => {
    // Спершу — що записи зі схемою взагалі знайшлись: інакше перевірка нижче пройшла б порожньою.
    expectTypeOf<Extract<KitEndpoint, { request: z.ZodType }>>().not.toBeNever()
    expectTypeOf<
      UntypedBody<Extract<KitEndpoint, { request: z.ZodType }>>
    >().toBeNever()
  })

  it("шлях кожного запису кіта — літерал, тож параметри шляху названі", () => {
    expectTypeOf<
      string extends KitEndpoint["path"] ? "string" : "literal"
    >().toEqualTypeOf<"literal">()
  })

  it("пропущений параметр шляху, пропущене чи хибне тіло — помилка компіляції", () => {
    // Функції не викликаються: перевіряється лише компіляція.
    const calls = [
      // @ts-expect-error шлях має `:id`, а параметрів не дано
      () => callEndpoint(client, NOTE_ENDPOINTS.one),
      // @ts-expect-error параметр названо не так, як у шляху
      () => callEndpoint(client, NOTE_ENDPOINTS.one, { params: { key: "n1" } }),
      // @ts-expect-error запис має схему тіла, а тіла не дано
      () => callEndpoint(client, NOTE_ENDPOINTS.create, {}),
      () =>
        callEndpoint(client, NOTE_ENDPOINTS.create, {
          // @ts-expect-error тіло не за схемою запису: `title` — рядок
          body: { title: 1 },
        }),
      () =>
        callEndpoint(client, NOTE_ENDPOINTS.attach, {
          params: { id: "n1" },
          // @ts-expect-error тіло адреси з `form` — FormData
          body: { file: "x" },
        }),
      () =>
        callEndpoint(client, NOTE_ENDPOINTS.remove, {
          params: { id: "n1" },
          // @ts-expect-error `DELETE` тіла не шле
          body: { all: true },
        }),
      // Без параметрів і тіла третій аргумент не потрібен.
      () => callEndpoint(client, NOTE_ENDPOINTS.export),
    ]
    expect(calls).toHaveLength(7)
  })
})
