import { setupServer } from "msw/node"
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { z } from "zod"

import {
  COMPANY_HEADER,
  createApiClient,
  recordBaseSchema,
} from "@/registry/lib/api"
import { createAuthProvider } from "@/registry/lib/auth"
import { setCompanyId } from "@/registry/lib/company-scope"
import { createBulkHandlers, createJobHandlers } from "@/registry/lib/mock-jobs"
import { applyMockRoles } from "@/registry/lib/mock-team"
import { mockWebhookUrlIssue } from "@/registry/lib/mock-webhook-address"
import { createPushApi } from "@/registry/lib/web-push"
import {
  createPlatformHandlers,
  createResourceHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"

/**
 * Моки за нормою прав (ADR-0127): те, чого набір `tools/conformance` не питає, — єдина людина компанії, прострочений
 * токен, масова дія з токеном, усі види внутрішніх адрес.
 */
const BASE = "http://erp.test/api/v1"
const PASSWORD = "demo-password"
const USER_ROLES_KEY = "erp-ui:mock-user-roles"
const DAY_MS = 24 * 60 * 60 * 1000

const NORTH = { id: "north", name: "Північ" }
const SOLO = { id: "solo", name: "Одна людина" }

const person = (
  id: string,
  role: string,
  companies: MockUser["companies"],
): MockUser => ({
  id,
  name: id,
  email: `${id}@zoriana.example`,
  password: PASSWORD,
  totpCode: "111111",
  roles: [role],
  permissions: [],
  companies,
  companyId: companies[0]?.id ?? null,
  factors: [],
})

const label = (text: string) => ({ uk: text, en: text })
const notes = createResourceHandlers({
  resource: "notes",
  baseUrl: BASE,
  schema: recordBaseSchema.extend({
    title: z.string(),
    companyId: z.string().nullable(),
  }),
  data: [{ id: "n1", version: 1, title: "Запис", companyId: "north" }],
})
const server = setupServer(
  ...createPlatformHandlers({
    baseUrl: BASE,
    users: [
      person("owner", "owner", [NORTH]),
      person("member", "sales", [NORTH]),
      person("support", "support", [NORTH]),
      // Працює в компанії сам.
      person("solo", "owner", [SOLO]),
    ],
    roles: [
      { id: "owner", name: label("Власник"), permissions: ["*"] },
      { id: "sales", name: label("Продажі"), permissions: ["notes:read"] },
      {
        id: "support",
        name: label("Підтримка"),
        permissions: ["users:read", "users:update"],
      },
    ],
    permissionResources: { notes: { label: label("Нотатки") } },
    // `users` кіт відкидає: до людей токен не пускає (RIGHTS-13.1).
    apiResources: { notes: label("Нотатки"), users: label("Люди") },
  }),
  ...createJobHandlers({ baseUrl: BASE }),
  ...createBulkHandlers({
    resource: "notes",
    baseUrl: BASE,
    db: notes.db,
    actions: { delete: { apply: () => ({ remove: true }) } },
  }),
  ...notes.handlers,
)

const client = createApiClient({ baseUrl: BASE, getLanguage: () => "uk" })
let auth = createAuthProvider(client, { baseUrl: BASE })

const codeOf = (action: Promise<unknown>) =>
  action.then(
    () => null,
    (error: unknown) => (error as { code?: string }).code,
  )

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" })
})
afterAll(() => {
  server.close()
})
beforeEach(() => {
  signInMock(null)
  localStorage.clear()
  applyMockRoles()
  setCompanyId(null)
  auth = createAuthProvider(client, { baseUrl: BASE })
})

describe("останній власник (RIGHTS-9.1)", () => {
  it("єдиний власник акаунта не видалить і з підтвердженим паролем", async () => {
    signInMock("owner")
    await auth.reauthenticate({ password: PASSWORD })
    expect(await codeOf(auth.deleteAccount())).toBe("last_owner")
    expect((await auth.getMe())?.id).toBe("owner")
  })

  it("другий власник у компанії знімає заборону", async () => {
    localStorage.setItem(
      USER_ROLES_KEY,
      JSON.stringify({ member: { north: ["owner"] } }),
    )
    applyMockRoles()
    signInMock("owner")
    expect(await codeOf(auth.deleteAccount())).toBe("reauth_required")
  })

  it("хто працює в компанії сам або не власник, той видаляє свій акаунт", async () => {
    for (const id of ["solo", "member"]) {
      signInMock(id)
      expect(await codeOf(auth.deleteAccount())).toBe("reauth_required")
    }
  })
})

describe("«Увійти як…» (RIGHTS-10.4)", () => {
  it("код зміни email, надісланий адміністраторові, не міняє email людини", async () => {
    signInMock("owner")
    await auth.reauthenticate({ password: PASSWORD })
    await auth.changeEmail("new-owner@zoriana.example")
    await auth.impersonate("member", "Перевірка звернення")
    expect(await codeOf(auth.confirmEmail("222222"))).toBe(
      "impersonation_forbidden",
    )
    expect((await auth.getMe())?.email).toBe("member@zoriana.example")
  })

  it("пристрій адміністратора не підписати на push людини, а її запит на відновлення не прибрати", async () => {
    signInMock("owner")
    await auth.reauthenticate({ password: PASSWORD })
    await auth.impersonate("support", "Перевірка звернення")
    const endpoint = "https://push.zoriana.example/device"
    const push = createPushApi(client)
    for (const action of [
      push.save({
        endpoint,
        expirationTime: null,
        keys: { p256dh: "p", auth: "a" },
      }),
      push.remove(endpoint),
      push.sendTest(endpoint),
      auth.admin.declineRecoveryRequest("r1"),
    ])
      expect(await codeOf(action)).toBe("impersonation_forbidden")
  })
})

describe("токен API (RIGHTS-13.3)", () => {
  /** Токен «Власника» на читання записів. */
  async function readToken() {
    signInMock("owner")
    await auth.reauthenticate({ password: PASSWORD })
    const { token } = await auth.account.createApiToken({
      name: "Інтеграція",
      scopes: ["notes:read"],
      expiresInDays: 30,
    })
    signInMock(null)
    return (path: string, init: RequestInit = {}) =>
      fetch(`${BASE}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, ...init.headers },
      })
  }

  it("читає записи без сесії, але лише у своїй компанії й за своїм правом", async () => {
    const ask = await readToken()
    expect((await ask("/notes/n1")).status).toBe(200)
    const elsewhere = { headers: { [COMPANY_HEADER]: "solo" } }
    expect((await ask("/notes/n1", elsewhere)).status).toBe(403)
    expect((await ask("/notes/n1", { method: "DELETE" })).status).toBe(403)
  })

  it("масова дія, закріплення й службові адреси — 403, хоч власник може все", async () => {
    const ask = await readToken()
    const body = JSON.stringify({ ids: ["n1"] })
    expect(
      (await ask("/notes/bulk/delete", { method: "POST", body })).status,
    ).toBe(403)
    for (const path of ["/me", "/roles", "/users/owner/access", "/webhooks"])
      expect((await ask(path)).status).toBe(403)
  })

  it("права на людей та інші службові ресурси токен не отримує", async () => {
    signInMock("owner")
    await auth.reauthenticate({ password: PASSWORD })
    const { scopes } = await auth.account.getApiTokens()
    expect(new Set(scopes.map(({ id }) => id.split(":")[0]))).toEqual(
      new Set(["notes"]),
    )
    expect(
      await codeOf(
        auth.account.createApiToken({
          name: "Інтеграція",
          scopes: ["users:read"],
          expiresInDays: 30,
        }),
      ),
    ).toBe("validation")
  })

  it("прострочений токен — 401", async () => {
    const ask = await readToken()
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 31 * DAY_MS })
    try {
      expect((await ask("/notes/n1")).status).toBe(401)
    } finally {
      vi.useRealTimers()
    }
  })

  it("чужий `Bearer` моки не читають: діє сесія", async () => {
    signInMock("owner")
    const headers = { Authorization: "Bearer project-session" }
    expect((await fetch(`${BASE}/notes/n1`, { headers })).status).toBe(200)
  })
})

describe("адреса вебхука (RIGHTS-13.7)", () => {
  it.each([
    "https://localhost/hook",
    "https://crm.internal/hook",
    "https://printer.local/hook",
    "https://10.1.2.3/hook",
    "https://172.31.0.1/hook",
    "https://192.168.1.1/hook",
    "https://100.64.0.1/hook",
    "https://169.254.169.254/latest",
    "https://2130706433/hook",
    "https://[::]/hook",
    "https://[::1]/hook",
    "https://[::ffff:10.0.0.1]/hook",
    "https://[fd12:3456::1]/hook",
    "https://[fe80::1]/hook",
    "https://[::7f00:1]/hook",
    "https://[64:ff9b::a9fe:a9fe]/hook",
    "https://[2002:a9fe:a9fe::1]/hook",
    "https://redis/hook",
    "https://nas.home.arpa/hook",
  ])("%s — внутрішня", (url) => {
    expect(mockWebhookUrlIssue(url)).toBe("internal")
  })

  it.each([
    "https://hooks.example.com/hook",
    "https://localhost.example.com/hook",
    "https://172.32.0.1/hook",
    "https://[2001:db8::1]/hook",
    // Приймач розробника.
    "http://localhost:4000/hook",
  ])("%s — приймається", (url) => {
    expect(mockWebhookUrlIssue(url)).toBeNull()
  })
})
