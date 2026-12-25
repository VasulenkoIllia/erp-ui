import { HttpResponse, http } from "msw/http"
import { z } from "zod"

import { recordBaseSchema } from "@/registry/lib/api"
import {
  applyMockRoles,
  saveMockUserRoles,
} from "@/registry/lib/mock-company-roles"
import type { MockPermissionResource } from "@/registry/lib/mock-team"
import { createBulkHandlers, createJobHandlers } from "@/registry/lib/mock-jobs"
import { createMessageTemplateMocks } from "@/registry/lib/mock-message-templates"
import { createListSettingsHandlers } from "@/registry/lib/mock-lists"
import { subscribeMockMessages } from "@/registry/lib/mock-server"
import {
  changeMockTimeline,
  timelineTargetMock,
} from "@/registry/lib/mock-timeline-store"
import { createTrashMocks } from "@/registry/lib/mock-trash"
import { createSavedViewHandlers } from "@/registry/lib/mock-views"
import {
  createPlatformHandlers,
  createResourceHandlers,
  type MockUser,
} from "@/registry/lib/mocks"
import { usersConformance } from "@/registry/modules/A2-users/conformance"
import { createUsersMocks } from "@/registry/modules/A2-users/mocks"
import { dictionariesConformance } from "@/registry/modules/A6-dictionaries/conformance"
import { createDictionariesMocks } from "@/registry/modules/A6-dictionaries/mocks"
import {
  contactProbe,
  organizationProbe,
  segmentProbe,
} from "@/registry/modules/B1-contacts/conformance"
import { RESPONSIBLE_ID } from "@/registry/modules/B1-contacts/contract"
import { createContactsMocks } from "@/registry/modules/B1-contacts/mocks"
import { createTimelineMocks } from "@/registry/modules/N1-timeline/mocks"
import type { ConformanceOptions } from "@/registry/tools/conformance/conformance"
import type {
  ConformanceFetch,
  ResourceProbe,
} from "@/registry/tools/conformance/conformance-driver"
import { messageTemplateProbe } from "@/registry/tools/conformance/conformance-messages"
import { conformanceSeed } from "@/registry/tools/conformance/conformance-seed"

import {
  moduleHandlers,
  moduleProbes,
  moduleRates,
} from "./conformance-modules.fixtures"

/**
 * Самоперевірка набору (ADR-0126): драйвер до моків кіта. Люди, ролі й компанії — з `conformanceSeed`, як на
 * сервері проекту; ресурс `notes` має все, що вміє опис звичайного ресурсу, решта — справжні модулі кіта.
 */
export const CONFORMANCE_BASE = "http://erp.test/api/v1"
/** Сесія моків (lib/mock-server): те саме, що cookie браузера. */
const MOCK_SESSION_KEY = "erp-ui:mock-session"

const noteSchema = recordBaseSchema.extend({
  companyId: z.string().nullable().optional(),
  pinned: z.boolean().optional(),
  title: z.string().trim().min(1),
  amount: z.number().int(),
  comment: z.string().nullable(),
  responsibleId: z.string().nullable().optional(),
})

const notesProbe: ResourceProbe = {
  resource: "notes",
  schema: noteSchema,
  textField: "title",
  numberField: "amount",
  nullableField: { name: "comment", value: "є" },
  responsibleField: RESPONSIBLE_ID,
  pins: true,
  bulk: ["delete"],
  create: (title) => ({ title, amount: 0, comment: null }),
}

const resources: readonly ResourceProbe[] = [
  notesProbe,
  { ...contactProbe, timeline: true },
  organizationProbe,
  segmentProbe,
  ...dictionariesConformance,
  ...moduleProbes,
  messageTemplateProbe,
]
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

/** Дії з вибором «Свої / Усі»: лише там, де в запису є відповідальний (ADR-0038). */
const OWN_ACTIONS = ["read", "update", "delete"]
const SERVICE_ACTIONS: Readonly<Record<string, string[]>> = {
  users: ["read", "create", "update", "impersonate"],
  roles: ["read", "update"],
  company: ["update"],
  security: ["read", "update"],
  audit: ["read"],
  webhooks: ["read", "create", "update", "delete"],
}
/** Дії ресурсу в каталозі прав: зміна й видалення — лише де вони є, у документа ще й дії графа. */
const actionsOf = ({ permanent, unchangeable, document }: ResourceProbe) => [
  "read",
  "create",
  ...(unchangeable ? [] : ["update"]),
  ...(permanent ? [] : ["delete"]),
  ...(document?.transitions ?? []).map(({ id }) => id),
]
/** Документи, які створюють дії графа, без свого опису в драйвері: кредит-ноти рахунку. */
const createdResources = resources
  .flatMap(({ document }) => document?.transitions ?? [])
  .flatMap(({ creates }) => creates ?? [])
/** Каталог прав: ресурси драйвера, документи на їх підставі й службові права кіта. */
const permissionResources: Record<string, MockPermissionResource> = {
  ...Object.fromEntries(
    createdResources.map((resource) => [
      resource,
      { label: text(resource), actions: ["read", "create"] },
    ]),
  ),
  ...Object.fromEntries(
    resources.map((probe) => [
      probe.resource,
      {
        label: text(probe.resource),
        actions: actionsOf(probe),
        ...(probe.responsibleField ? { own: OWN_ACTIONS } : {}),
      },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(SERVICE_ACTIONS).map(([resource, actions]) => [
      resource,
      { label: text(resource), actions },
    ]),
  ),
}

/** Скринька тестової пошти: токен з останнього запрошення на адресу. */
const inviteTokens = new Map<string, string>()
subscribeMockMessages(({ kind, to, link = "" }) => {
  // Адреса екрана — після `#`, тож `URL.searchParams` токена не бачить.
  const [, token] = link.split("?token=")
  if (kind === "invite" && token) inviteTokens.set(to, token)
})

const OTHER_SESSION = {
  device: { type: "desktop" as const, browser: "Firefox", os: "Windows" },
  ip: "198.51.100.5",
  createdAt: "2026-12-24T09:00:00.000Z",
  lastActiveAt: "2026-12-24T09:00:00.000Z",
}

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
    responsibleField: RESPONSIBLE_ID,
    pins: true,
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
      permissionResources,
      webhookEvents: {
        "notes.created": { label: text("Запис створено") },
        "contacts.created": { label: text("Контакт створено") },
      },
      // Кожен ресурс драйвера: у тестового проекту `notes` немає, а запит токеном потребує права на свій ресурс.
      apiResources: Object.fromEntries(
        resources.map(({ resource }) => [resource, text(resource)]),
      ),
      // Сесія в іншому браузері: моки показують адміністраторові лише збережені, а не ті, що відкрив «браузер».
      accountSeeds: Object.fromEntries(
        ["owner", "stranger"].map((key) => [
          key,
          { sessions: [{ ...OTHER_SESSION, id: `session-${key}` }] },
        ]),
      ),
    }),
    ...createBulkHandlers({
      resource: notesProbe.resource,
      baseUrl,
      db: notes.db,
      title: ({ title }) => title,
      actions: { delete: { apply: () => ({ remove: true }) } },
    }),
    ...notes.handlers,
    ...contacts.handlers,
    ...createUsersMocks({ baseUrl }).handlers,
    ...createDictionariesMocks({ baseUrl, companies: ["north", "south"] })
      .handlers,
    ...trash.handlers,
    ...createMessageTemplateMocks({ baseUrl }).handlers,
    ...createSavedViewHandlers({ baseUrl }),
    ...createListSettingsHandlers({ baseUrl }),
    ...createJobHandlers({ baseUrl }),
    ...moduleHandlers({
      baseUrl,
      contacts,
      bin: trash.bin,
      series: [
        { companyId: "north", resource: "notes", template: "Н-{YYYY}-{####}" },
      ],
    }),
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
  people: usersConformance,
  rates: moduleRates,
  open: openMockBrowser,
  inviteToken: (email) => {
    const token = inviteTokens.get(email)
    return token
      ? Promise.resolve(token)
      : Promise.reject(new Error(`Листа із запрошенням на ${email} не було`))
  },
  failMessage: ({ resource, recordId, entryId }) => {
    const isFound = changeMockTimeline(`${resource}/${recordId}`, (record) => {
      const entry = record.entries.find(({ id }) => id === entryId)
      if (entry) entry.status = "failed"
      return Boolean(entry)
    })
    return isFound
      ? Promise.resolve()
      : Promise.reject(new Error(`Повідомлення ${entryId} у стрічці немає`))
  },
  skip: {
    "session.logout-revokes": BROWSER_SESSION,
    "session.cookie": BROWSER_SESSION,
    "session.cross-site": BROWSER_SESSION,
  },
}
