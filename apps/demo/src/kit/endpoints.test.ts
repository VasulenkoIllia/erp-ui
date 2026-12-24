import { HttpResponse } from "msw"
import { setupServer } from "msw/node"
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { z } from "zod"

import { ApiError, createApiClient, recordBaseSchema } from "@/registry/lib/api"
import { createDataProvider } from "@/registry/lib/data-provider"
import {
  callEndpoint,
  endpointPath,
  endpointRoute,
  rawSegment,
  type Endpoint,
  type EndpointMap,
} from "@/registry/lib/endpoints"
import { mockEndpoint, withoutBodyCheck } from "@/registry/lib/mock-endpoint"
import { errorResponse } from "@/registry/lib/mock-server"
import {
  createPlatformHandlers,
  createResourceHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"
import { RESOURCE_ENDPOINTS } from "@/registry/lib/resource-endpoints"

/**
 * Перелік адрес даними (ADR-0109): шлях із запису, мок звіряє прийняте тіло. Типи тіла, параметрів і
 * відповіді — `endpoint-types.test.ts`.
 */

const BASE = "http://erp.test/api/v1"

const noteSchema = z.object({ id: z.string(), title: z.string() })
const titleSchema = z.object({ title: z.string().min(1) })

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
    request: titleSchema,
    response: noteSchema,
    norm: "ADR-0002",
  },
  rename: {
    method: "PATCH",
    path: "/notes/:id",
    request: titleSchema,
    norm: "ADR-0002",
  },
  replace: { method: "PUT", path: "/notes/:id", norm: "ADR-0002" },
  remove: { method: "DELETE", path: "/notes/:id", norm: "ADR-0002" },
  export: {
    method: "GET",
    path: "/notes/export",
    response: "file",
    norm: "ADR-0002",
  },
  pin: { method: "PUT", path: "/:resource/:id/pin", norm: "ADR-0024" },
  // Відкрита схема: поля розширення проекту проходять.
  tag: {
    method: "POST",
    path: "/notes/:id/tags",
    request: z.looseObject({ name: z.string() }),
    norm: "ADR-0002",
  },
} as const satisfies EndpointMap

const server = setupServer()
const client = createApiClient({ baseUrl: BASE })

/** Запит, який дійшов до мока: метод, шлях без початку адрес і тіло. */
interface Seen {
  method: string
  path: string
  body: unknown
}
const seen: Seen[] = []
const record = async (request: Request) => {
  seen.push({
    method: request.method,
    path: request.url.slice(BASE.length),
    body: await request.json().catch(() => undefined),
  })
}

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" })
})
afterAll(() => {
  server.close()
})
afterEach(() => {
  server.resetHandlers()
  seen.length = 0
})

describe("шлях адреси", () => {
  it("підставляє параметри й кодує їх", () => {
    expect(endpointPath(NOTE_ENDPOINTS.one, { id: "n 1/2" })).toBe(
      "/notes/n%201%2F2",
    )
    expect(endpointPath(NOTE_ENDPOINTS.pin, { resource: "notes", id: 7 })).toBe(
      "/notes/7/pin",
    )
  })

  it("сегмент ресурсу з кількох частин лишає як є", () => {
    expect(
      endpointPath(NOTE_ENDPOINTS.pin, {
        resource: rawSegment("crm/notes"),
        id: "n1",
      }),
    ).toBe("/crm/notes/n1/pin")
  })

  it("без параметра шаблону — помилка з назвою адреси", () => {
    expect(() => endpointPath(NOTE_ENDPOINTS.one)).toThrow(
      'endpointPath: no "id" for GET /notes/:id',
    )
    // Значення з даних поза типом: `null` не стає сегментом «null».
    expect(() =>
      endpointPath(NOTE_ENDPOINTS.one, { id: null as unknown as string }),
    ).toThrow('endpointPath: no "id" for GET /notes/:id')
  })

  it.each(["", ".", "..", Number.NaN])(
    "сегмент «%s» — помилка: запит пішов би на іншу адресу",
    (segment) => {
      expect(() => endpointPath(NOTE_ENDPOINTS.one, { id: segment })).toThrow(
        `endpointPath: "id" cannot be "${String(segment)}" for GET /notes/:id`,
      )
    },
  )

  it("шаблон для мока: відомі параметри підставлено, решта лишається", () => {
    expect(endpointRoute(NOTE_ENDPOINTS.pin, { resource: "notes" })).toBe(
      "/notes/:id/pin",
    )
    expect(endpointRoute(NOTE_ENDPOINTS.one)).toBe("/notes/:id")
  })

  it("шаблон для мока: параметр, якого в шляху немає, — помилка", () => {
    expect(() =>
      endpointRoute(NOTE_ENDPOINTS.pin, { resourse: "notes" }),
    ).toThrow('endpointRoute: no "resourse" in PUT /:resource/:id/pin')
  })
})

describe("запит за записом переліку", () => {
  it("метод, шлях і тіло — із запису, відповідь — за схемою", async () => {
    server.use(
      mockEndpoint(BASE, NOTE_ENDPOINTS.create, async ({ request }) => {
        await record(request)
        return HttpResponse.json(
          { id: "n1", title: "Дзвінок" },
          { status: 201 },
        )
      }),
      mockEndpoint(BASE, NOTE_ENDPOINTS.rename, async ({ request }) => {
        await record(request)
        return new HttpResponse(null, { status: 204 })
      }),
      mockEndpoint(BASE, NOTE_ENDPOINTS.replace, async ({ request }) => {
        await record(request)
        return new HttpResponse(null, { status: 204 })
      }),
      mockEndpoint(BASE, NOTE_ENDPOINTS.remove, async ({ request }) => {
        await record(request)
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const created = await callEndpoint(client, NOTE_ENDPOINTS.create, {
      body: { title: "Дзвінок" },
    })
    await callEndpoint(client, NOTE_ENDPOINTS.rename, {
      params: { id: "n1" },
      body: { title: "Лист" },
    })
    await callEndpoint(client, NOTE_ENDPOINTS.replace, {
      params: { id: "n1" },
      body: { title: "Зустріч" },
    })
    await callEndpoint(client, NOTE_ENDPOINTS.remove, { params: { id: "n1" } })

    expect(created).toEqual({ id: "n1", title: "Дзвінок" })
    expect(seen).toEqual([
      { method: "POST", path: "/notes", body: { title: "Дзвінок" } },
      { method: "PATCH", path: "/notes/n1", body: { title: "Лист" } },
      { method: "PUT", path: "/notes/n1", body: { title: "Зустріч" } },
      { method: "DELETE", path: "/notes/n1", body: undefined },
    ])
  })

  it("відповідь не за схемою запису — помилка, а не тихі дані", async () => {
    server.use(
      mockEndpoint(BASE, NOTE_ENDPOINTS.one, () =>
        HttpResponse.json({ id: 1 }),
      ),
    )
    await expect(
      callEndpoint(client, NOTE_ENDPOINTS.one, { params: { id: "n1" } }),
    ).rejects.toBeInstanceOf(z.ZodError)
  })

  it("тіло для GET чи DELETE — відмова: клієнт його не шле", async () => {
    // Запис загального типу: для літерала це помилка компіляції.
    const remove: Endpoint = NOTE_ENDPOINTS.remove
    await expect(
      callEndpoint(client, remove, {
        params: { id: "n1" },
        body: { all: true },
      }),
    ).rejects.toThrow("callEndpoint: DELETE /notes/:id takes no body")
  })

  it("непридатний параметр шляху — відмова проміса, а не виняток", async () => {
    let call: Promise<unknown> | undefined
    expect(() => {
      call = callEndpoint(client, NOTE_ENDPOINTS.one, { params: { id: ".." } })
    }).not.toThrow()
    await expect(call).rejects.toThrow(
      'endpointPath: "id" cannot be ".." for GET /notes/:id',
    )
  })

  it("параметри запиту йдуть у рядок адреси", async () => {
    server.use(
      mockEndpoint(BASE, NOTE_ENDPOINTS.one, async ({ request }) => {
        await record(request)
        return HttpResponse.json({ id: "n1", title: "Дзвінок" })
      }),
    )
    await callEndpoint(client, NOTE_ENDPOINTS.one, {
      params: { id: "n1" },
      query: { expand: "author" },
    })
    expect(seen[0]?.path).toBe("/notes/n1?expand=author")
  })

  it("адреса з позначкою «файл» віддає Blob", async () => {
    server.use(
      mockEndpoint(
        BASE,
        NOTE_ENDPOINTS.export,
        () =>
          new HttpResponse("id;title\n", {
            headers: { "Content-Type": "text/csv" },
          }),
      ),
    )
    const file = await callEndpoint(client, NOTE_ENDPOINTS.export)
    expect(file).toBeInstanceOf(Blob)
    await expect(file.text()).resolves.toBe("id;title\n")
  })
})

describe("мок за записом переліку", () => {
  const accept = () => HttpResponse.json({ id: "n1", title: "x" })

  it("прийняв тіло поза схемою запису — у тестах 500 з назвою адреси й полів", async () => {
    server.use(mockEndpoint(BASE, NOTE_ENDPOINTS.create, accept))
    const failure = await callEndpoint(client, NOTE_ENDPOINTS.create, {
      body: { title: "" },
    }).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(ApiError)
    expect(failure).toMatchObject({
      status: 500,
      message:
        "Mock: POST /notes accepted a body outside the endpoint schema (title)",
    })
  })

  it("тіло за схемою проходить, відповідь мока не міняється", async () => {
    server.use(mockEndpoint(BASE, NOTE_ENDPOINTS.create, accept))
    await expect(
      callEndpoint(client, NOTE_ENDPOINTS.create, { body: { title: "Лист" } }),
    ).resolves.toEqual({ id: "n1", title: "x" })
  })

  // `valueOf` є в кожного об'єкта: поле з такою назвою схема теж має назвати сама.
  it.each(["color", "valueOf"])(
    "прийняв поле «%s», якого схема не називає, — у тестах 500 з назвою поля",
    async (field) => {
      server.use(mockEndpoint(BASE, NOTE_ENDPOINTS.create, accept))
      // Змінна, а не літерал: так поле поза схемою проходить компілятор, як у даних форми.
      const body = { title: "Лист", [field]: "red" }
      await expect(
        callEndpoint(client, NOTE_ENDPOINTS.create, { body }),
      ).rejects.toMatchObject({
        status: 500,
        message: `Mock: POST /notes accepted body fields the endpoint schema does not list (${field})`,
      })
    },
  )

  it("прийняв тіло, що не є JSON, — у тестах 500 з причиною", async () => {
    server.use(mockEndpoint(BASE, NOTE_ENDPOINTS.create, accept))
    const response = await fetch(`${BASE}/notes`, {
      method: "POST",
      body: "{title",
    })
    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toMatchObject({
      message: "Mock: POST /notes accepted a body that is not JSON",
    })
  })

  it("відкрита схема полів розширення не рахує", async () => {
    server.use(
      mockEndpoint(
        BASE,
        NOTE_ENDPOINTS.tag,
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    await expect(
      callEndpoint(client, NOTE_ENDPOINTS.tag, {
        params: { id: "n1" },
        body: { name: "терміново", color: "red" },
      }),
    ).resolves.toBeUndefined()
  })

  it("запис ресурсу: поле, якого немає в схемі ресурсу, — 500; службове й вкладене — ні", async () => {
    const schema = recordBaseSchema.extend({
      title: z.string(),
      lines: z.array(z.string()).default([]),
      orderId: z.string().nullable().default(null),
    })
    const { handlers } = createResourceHandlers({
      resource: "letters",
      baseUrl: BASE,
      schema,
      data: [],
      detailFields: ["lines"],
      serverFields: ["orderId"],
      permanent: true,
    })
    const users: MockUser[] = [
      {
        id: "u1",
        name: "Перевірка",
        email: "u1@erp-ui.example",
        password: "demo-password",
        totpCode: "111111",
        roles: [],
        permissions: ["*"],
        companies: [],
        companyId: null,
        factors: [],
      },
    ]
    server.use(...createPlatformHandlers({ users, baseUrl: BASE }), ...handlers)
    signInMock("u1")
    const params = { resource: "letters" }
    const { create, update } = RESOURCE_ENDPOINTS
    const known = { title: "Лист", lines: ["1"], orderId: "o1" }
    const saved = (await callEndpoint(client, create, {
      params,
      // Копія запису: службові поля веде сервер, у тілі вони не помилка.
      body: {
        ...known,
        id: "x",
        companyId: "c1",
        version: 7,
        deniedActions: {},
      },
    })) as { id: string; version: number }
    // Схема запису зайве поле мовчки відкидає: без звірки форма вважала б, що сервер його зберіг.
    await expect(
      callEndpoint(client, create, { params, body: { ...known, colour: "" } }),
    ).rejects.toMatchObject({
      status: 500,
      message: expect.stringContaining("does not list (colour)") as string,
    })
    await expect(
      callEndpoint(client, update, {
        params: { ...params, id: saved.id },
        body: { version: saved.version, colour: "red" },
      }),
    ).rejects.toMatchObject({ status: 500 })
    // `permanent`: відмова мока, а не запит повз нього на справжній сервер.
    await expect(
      callEndpoint(client, RESOURCE_ENDPOINTS.remove, {
        params: { ...params, id: saved.id },
      }),
    ).rejects.toMatchObject({ status: 404 })
  })

  it("відповідь, дану без читання тіла, не звіряє", async () => {
    server.use(
      mockEndpoint(BASE, NOTE_ENDPOINTS.create, () =>
        withoutBodyCheck(HttpResponse.json({ id: "n1", title: "x" })),
      ),
    )
    await expect(
      callEndpoint(client, NOTE_ENDPOINTS.create, { body: { title: "" } }),
    ).resolves.toEqual({ id: "n1", title: "x" })
  })

  it("відмова мока лишається його відмовою", async () => {
    server.use(
      mockEndpoint(BASE, NOTE_ENDPOINTS.rename, () =>
        errorResponse(422, {
          code: "validation",
          message: "Validation failed",
          fieldErrors: { title: "required" },
        }),
      ),
    )
    await expect(
      callEndpoint(client, NOTE_ENDPOINTS.rename, {
        params: { id: "n1" },
        body: { title: "" },
      }),
    ).rejects.toMatchObject({ status: 422, fieldErrors: { title: "required" } })
  })

  it("адресу без схеми тіла не звіряє", async () => {
    server.use(
      mockEndpoint(
        BASE,
        NOTE_ENDPOINTS.replace,
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    await expect(
      callEndpoint(client, NOTE_ENDPOINTS.replace, {
        params: { id: "n1" },
        body: { anything: true },
      }),
    ).resolves.toBeUndefined()
  })
})

describe("фільтр списку зі службовою назвою поля", () => {
  it("у розробці підказує раз на ресурс і поле", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    server.use(
      mockEndpoint(
        BASE,
        RESOURCE_ENDPOINTS.list,
        () => HttpResponse.json({ data: [], total: 0 }),
        { resource: "sorted-notes" },
      ),
    )
    const provider = createDataProvider(client)
    const list = () =>
      provider.getList("sorted-notes", {
        filter: { sort: "manual", title: "Лист" },
        pagination: { page: 1, perPage: 10 },
        sort: { field: "id", order: "ASC" },
      })
    await list()
    await list()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain(
      "фільтр списку «sorted-notes» має поле «sort»",
    )
    warn.mockRestore()
  })
})
