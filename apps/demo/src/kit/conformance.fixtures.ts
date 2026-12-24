import { HttpResponse, http } from "msw/http"
import { z } from "zod"

import { recordBaseSchema } from "@/registry/lib/api"
import { saveMockUserRoles } from "@/registry/lib/mock-company-roles"
import { createJobHandlers } from "@/registry/lib/mock-jobs"
import { createListSettingsHandlers } from "@/registry/lib/mock-lists"
import { createNumberingMocks } from "@/registry/lib/mock-numbering"
import { createPeriodLockMocks } from "@/registry/lib/mock-period-lock"
import { applyMockRoles } from "@/registry/lib/mock-team"
import { timelineTargetMock } from "@/registry/lib/mock-timeline-store"
import { createTrashMocks } from "@/registry/lib/mock-trash"
import { createSavedViewHandlers } from "@/registry/lib/mock-views"
import {
  createPlatformHandlers,
  createResourceHandlers,
  type MockUser,
} from "@/registry/lib/mocks"
import { contactsConformance } from "@/registry/modules/B1-contacts/conformance"
import { createContactsMocks } from "@/registry/modules/B1-contacts/mocks"
import { createTimelineMocks } from "@/registry/modules/N1-timeline/mocks"
import type { ConformanceOptions } from "@/registry/tools/conformance/conformance"
import type {
  ConformanceFetch,
  ResourceProbe,
} from "@/registry/tools/conformance/conformance-driver"
import { conformanceSeed } from "@/registry/tools/conformance/conformance-seed"

/**
 * Самоперевірка набору (ADR-0126): драйвер до моків кіта. Люди, ролі й компанії — з `conformanceSeed`, як на
 * сервері проекту; ресурс `notes` має все, що вміє опис ресурсу, модуль B1 — справжні ресурси кіта.
 */
export const CONFORMANCE_BASE = "http://erp.test/api/v1"
/** Сесія моків (lib/mock-server): те саме, що cookie браузера. */
const MOCK_SESSION_KEY = "erp-ui:mock-session"

const noteSchema = recordBaseSchema.extend({
  companyId: z.string().nullable().optional(),
  title: z.string().trim().min(1),
  amount: z.number().int(),
  comment: z.string().nullable(),
})

const notesProbe: ResourceProbe = {
  resource: "notes",
  schema: noteSchema,
  textField: "title",
  numberField: "amount",
  nullableField: { name: "comment", value: "є" },
  create: (title) => ({ title, amount: 0, comment: null }),
}

const resources: readonly ResourceProbe[] = [notesProbe, ...contactsConformance]
const PASSWORD = "mock-password"
const seed = conformanceSeed(
  resources.map(({ resource }) => resource),
  PASSWORD,
)

const users = seed.people.map(
  ({ key, name, email, password, companies }): MockUser => ({
    id: key,
    name,
    email,
    password,
    totpCode: "111111",
    roles: companies.slice(0, 1).map(({ role }) => role),
    permissions: [],
    companies: companies.map(({ company }) => ({
      id: company,
      name: seed.companies.find((item) => item.key === company)?.name ?? "",
    })),
    companyId: companies[0]?.company ?? null,
    factors: [],
  }),
)

const text = (value: string) => ({ uk: value, en: value })

/** Моки однієї перевірки: свіжі ресурси на кожен виклик. */
export function conformanceHandlers() {
  const baseUrl = CONFORMANCE_BASE
  const trash = createTrashMocks({ baseUrl })
  const contacts = createContactsMocks({ baseUrl, trash: { bin: trash.bin } })
  const notes = createResourceHandlers({
    resource: notesProbe.resource,
    baseUrl,
    schema: noteSchema,
    data: [],
    searchFields: ["title"],
  })
  return [
    ...createPlatformHandlers({
      users,
      baseUrl,
      roles: seed.roles.map(({ key, name, permissions }) => ({
        id: key,
        name: text(name),
        permissions: [...permissions],
      })),
      permissionResources: Object.fromEntries(
        resources.map(({ resource }) => [resource, { label: text(resource) }]),
      ),
    }),
    ...notes.handlers,
    ...contacts.handlers,
    ...trash.handlers,
    ...createSavedViewHandlers({ baseUrl }),
    ...createListSettingsHandlers({ baseUrl }),
    ...createJobHandlers({ baseUrl }),
    ...createPeriodLockMocks({ baseUrl }).handlers,
    ...createNumberingMocks({
      baseUrl,
      series: [
        { companyId: "north", resource: "notes", template: "Н-{YYYY}-{####}" },
      ],
    }).handlers,
    ...createTimelineMocks({
      baseUrl,
      targets: [
        timelineTargetMock({
          resource: "contacts",
          db: contacts.db.contacts,
          title: ({ name }) => name,
        }),
      ],
    }).handlers,
    // Решта адрес — як на справжньому сервері: маршруту немає.
    http.all(`${baseUrl}/*`, () =>
      HttpResponse.json(
        { code: "not_found", message: "No such route" },
        { status: 404 },
      ),
    ),
  ]
}

/** Ролі людей за компаніями — у сховищі моків, як після змін адміністратора (ADR-0033). */
export function seedConformanceRoles(): void {
  saveMockUserRoles(
    Object.fromEntries(
      seed.people.map(({ key, companies }) => [
        key,
        Object.fromEntries(
          companies.map(({ company, role }) => [company, [role]]),
        ),
      ]),
    ),
  )
  applyMockRoles()
}

/** «Браузер» моків: своя сесія на людину, як своя cookie. */
export function openMockBrowser(): ConformanceFetch {
  let session: string | null = null
  return async (url, init) => {
    if (session === null) localStorage.removeItem(MOCK_SESSION_KEY)
    else localStorage.setItem(MOCK_SESSION_KEY, session)
    const response = await fetch(url, init)
    session = localStorage.getItem(MOCK_SESSION_KEY)
    return response
  }
}

const BROWSER_SESSION = "моки тримають сесію в браузері, а не в cookie"

export const mockConformanceOptions: ConformanceOptions = {
  baseUrl: CONFORMANCE_BASE,
  password: PASSWORD,
  resources,
  open: openMockBrowser,
  skip: {
    "session.logout-revokes": BROWSER_SESSION,
    "session.cookie": BROWSER_SESSION,
    "session.cross-site": BROWSER_SESSION,
  },
}
