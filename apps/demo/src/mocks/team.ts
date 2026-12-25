import type { LocalizedText } from "@/registry/lib/localized-text"
import type { MockCompanyProfile } from "@/registry/lib/mock-company"
import type { MockInboxItem } from "@/registry/lib/mock-inbox"
import type { MockPermissionResource, MockRole } from "@/registry/lib/mock-team"

/**
 * Команда й компанія демо (ADR-0014): ролі з правами, каталог прав для матриці, сповіщення в
 * застосунку й реквізити компаній. Дати — відносно запуску демо.
 */
const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString()

export const ROLES: MockRole[] = [
  {
    id: "accountant",
    name: { uk: "Бухгалтер", en: "Accountant" },
    description: {
      uk: "Рахунки й платежі: усе, крім налаштувань компанії",
      en: "Invoices and payments: everything but company settings",
    },
    permissions: [
      "invoices:*",
      "documents:*",
      "quotes:*",
      "orders:*",
      "sales-invoices:*",
      "sales-credit-notes:*",
      "sales-payments:*",
      "sales-refunds:*",
      "products:*",
      "pipeline:*",
      "meetings:*",
      "organizations:*",
      "contacts:*",
      "projects:*",
      "tasks:*",
      "deals:*",
      "leads:*",
      "segments:*",
      "currencies:*",
      "exchange-rates:*",
      "taxes:*",
      "units:*",
      "payment-terms:*",
      "tags:*",
      "reasons:*",
      "dictionary-defaults:*",
      "import-runs:read",
      "numbering-series:read",
      "message-templates:*",
    ],
  },
  {
    id: "admin",
    name: { uk: "Адміністратор", en: "Administrator" },
    description: {
      uk: "Користувачі, ролі, безпека, інтеграції й реквізити",
      en: "Users, roles, security, integrations and company details",
    },
    system: true,
    permissions: [
      "users:*",
      "roles:*",
      "security:*",
      "import-runs:read",
      "audit:read",
      "webhooks:*",
      "company:*",
      "currencies:*",
      "exchange-rates:*",
      "taxes:*",
      "units:*",
      "payment-terms:*",
      "tags:*",
      "reasons:*",
      "dictionary-defaults:*",
      "numbering-series:*",
      "period-lock:*",
      "period-lock-exceptions:*",
    ],
  },
  {
    id: "sales",
    name: { uk: "Менеджер з продажу", en: "Sales manager" },
    description: {
      uk: "Бачить і змінює лише своїх клієнтів, може створювати нових",
      en: "Sees and changes only their own clients, can add new ones",
    },
    permissions: [
      "invoices:read",
      "documents:read",
      // Пропозиції — без «Скасувати» й «Виправити»: кнопки неактивні з причиною. Чернетки видаляє,
      // із прийнятої створює замовлення.
      "quotes:read",
      "quotes:create",
      "quotes:update",
      "quotes:delete",
      "quotes:submit",
      "quotes:accept",
      "quotes:decline",
      "quotes:negotiate",
      "quotes:order",
      // Замовлення — так само без «Скасувати» й «Виправити».
      "orders:read",
      "orders:create",
      "orders:update",
      "orders:delete",
      "orders:submit",
      "orders:complete",
      // Рахунки й кредит-ноти виставляє, а оплати реєструє бухгалтер: менеджер їх бачить, «Виставити
      // рахунок» і «Зареєструвати оплату» — неактивні з причиною.
      "sales-invoices:read",
      "sales-credit-notes:read",
      "sales-payments:read",
      "sales-refunds:read",
      // Дошка демо: угоди переносить і створює, видаляє — бухгалтер.
      "pipeline:read",
      "pipeline:create",
      "pipeline:update",
      // Календар демо: наради переносить і створює, видаляє — бухгалтер.
      "meetings:read",
      "meetings:create",
      "meetings:update",
      "organizations:read:own",
      "organizations:create",
      "organizations:update:own",
      "contacts:read:own",
      "contacts:create",
      "contacts:update:own",
      "projects:read",
      "tasks:read:own",
      "tasks:create",
      "tasks:update:own",
      "tasks:delete:own",
      // Воронка: лише свої угоди й ліди (ADR-0039), створює нові; чужих не бачить.
      "deals:read:own",
      "deals:create",
      "deals:update:own",
      "deals:delete:own",
      // Пропозиція з угоди й конвертація ліда (ADR-0117) — лише своїх записів.
      "deals:quote:own",
      "leads:read:own",
      "leads:create",
      "leads:update:own",
      "leads:delete:own",
      "leads:convert:own",
      "import-runs:read:own",
      "segments:read",
      "currencies:read",
      "exchange-rates:read",
      "taxes:read",
      "units:read",
      "payment-terms:read",
      "tags:read",
      "reasons:read",
      "dictionary-defaults:read",
      "message-templates:read",
    ],
  },
  {
    id: "auditor",
    name: { uk: "Аудитор", en: "Auditor" },
    description: {
      uk: "Лише перегляд рахунків і журналу аудиту",
      en: "Read-only invoices and audit log",
    },
    permissions: [
      "invoices:read",
      "sales-invoices:read",
      "sales-credit-notes:read",
      "sales-payments:read",
      "sales-refunds:read",
      "audit:read",
    ],
  },
  {
    id: "lead",
    name: { uk: "Керівник відділу", en: "Team lead" },
    description: {
      uk: "Бачить людей компанії та їхні ролі, але не змінює доступу",
      en: "Sees the company's people and their roles but can't change access",
    },
    permissions: [
      "invoices:read",
      "quotes:read",
      "orders:read",
      "sales-invoices:read",
      "sales-credit-notes:read",
      "sales-payments:read",
      "sales-refunds:read",
      // Дошка демо лише для перегляду: без «Перемістити в…» і швидкого створення.
      "pipeline:read",
      // Календар демо лише для перегляду: без перетягування й «Перенести…».
      "meetings:read",
      "organizations:read",
      "contacts:read",
      "segments:read",
      // Задачі лише для перегляду: дошка без перенесення; особистих задач колег не видно (ADR-0114).
      "projects:read",
      "tasks:read",
      // Воронка лише для перегляду: дошка угод без перенесення, «Змінити» неактивна з причиною.
      "deals:read",
      "leads:read",
      "users:read",
      "roles:read",
      "currencies:read",
      "exchange-rates:read",
      "taxes:read",
      "units:read",
      "payment-terms:read",
      "tags:read",
      "reasons:read",
      "dictionary-defaults:read",
      "numbering-series:read",
      "message-templates:read",
    ],
  },
  // Сильніша за адміністратора й нікому не призначена: «стеля» в демо (ADR-0032) — Олена її не дасть,
  // не скопіює й не запросить із нею.
  {
    id: "owner",
    name: { uk: "Власник", en: "Owner" },
    description: {
      uk: "Усі права, зокрема права нових модулів",
      en: "All permissions, including those of new modules",
    },
    system: true,
    permissions: ["*"],
  },
]

const SALES: LocalizedText = { uk: "Продажі", en: "Sales" }
const ADMIN: LocalizedText = { uk: "Адміністрування", en: "Administration" }
const DICTIONARIES: LocalizedText = { uk: "Довідники", en: "Dictionaries" }
const WORK: LocalizedText = { uk: "Проекти й задачі", en: "Projects & tasks" }
const DICTIONARY_ACTIONS = ["read", "create", "update"]

export const PERMISSION_RESOURCES: Record<string, MockPermissionResource> = {
  invoices: {
    label: { uk: "Рахунки", en: "Invoices" },
    group: SALES,
    actions: ["read", "create", "update", "delete", "export", "approve"],
  },
  documents: {
    label: { uk: "Документи", en: "Documents" },
    group: SALES,
    actions: [
      "read",
      "update",
      "delete",
      "submit",
      "markPaid",
      "cancel",
      "reverse",
      "amend",
      "sendToReview",
    ],
    // Дії демо поза тими, що знає мок (`actionLabels`, матриця ролей).
    actionLabels: {
      markPaid: { uk: "Позначка оплати", en: "Mark as paid" },
      sendToReview: { uk: "Надсилання на перевірку", en: "Send for review" },
    },
  },
  quotes: {
    label: { uk: "Пропозиції", en: "Quotes" },
    group: SALES,
    actions: [
      "read",
      "create",
      "update",
      "delete",
      "submit",
      "accept",
      "decline",
      "negotiate",
      "order",
      "cancel",
      "amend",
    ],
    actionLabels: { negotiate: { uk: "Переговори", en: "Negotiation" } },
  },
  orders: {
    label: { uk: "Замовлення", en: "Orders" },
    group: SALES,
    actions: [
      "read",
      "create",
      "update",
      "delete",
      "submit",
      "complete",
      "invoice",
      "cancel",
      "amend",
    ],
  },
  "sales-invoices": {
    label: { uk: "Рахунки клієнтам", en: "Customer invoices" },
    group: SALES,
    actions: [
      "read",
      "create",
      "update",
      "delete",
      "submit",
      "cancel",
      "reverse",
      "amend",
      "creditNote",
    ],
  },
  "sales-credit-notes": {
    label: { uk: "Кредит-ноти", en: "Credit notes" },
    group: SALES,
    actions: [
      "read",
      "create",
      "update",
      "delete",
      "submit",
      "cancel",
      "reverse",
      "amend",
    ],
  },
  "sales-payments": {
    label: { uk: "Оплати", en: "Payments" },
    group: SALES,
    actions: ["read", "create", "cancel", "reverse"],
  },
  "sales-refunds": {
    label: { uk: "Повернення клієнтам", en: "Customer refunds" },
    group: SALES,
    actions: ["read", "create", "cancel", "reverse"],
  },
  products: {
    label: { uk: "Товари", en: "Products" },
    group: SALES,
    actions: ["read", "create", "update", "delete"],
  },
  pipeline: {
    label: { uk: "Воронка продажів", en: "Sales pipeline" },
    group: SALES,
    actions: ["read", "create", "update", "delete"],
  },
  meetings: {
    label: { uk: "Наради", en: "Meetings" },
    group: SALES,
    actions: ["read", "create", "update", "delete"],
  },
  organizations: {
    label: { uk: "Організації", en: "Organizations" },
    group: SALES,
    actions: ["read", "create", "update", "delete"],
    // «Свої / Усі» (ADR-0038): записи, де людина відповідальна; створений запис і так свій.
    own: ["read", "update", "delete"],
  },
  contacts: {
    label: { uk: "Контакти", en: "Contacts" },
    group: SALES,
    actions: ["read", "create", "update", "delete"],
    // «Свої / Усі» (ADR-0038): записи, де людина відповідальна; створений запис і так свій.
    own: ["read", "update", "delete"],
  },
  segments: {
    label: { uk: "Сегменти", en: "Segments" },
    group: SALES,
    actions: ["read", "create", "update", "delete"],
  },
  projects: {
    label: { uk: "Проекти", en: "Projects" },
    group: WORK,
    actions: ["read", "create", "update", "delete"],
    // «Свої / Усі» (ADR-0038): проекти, де людина відповідальна.
    own: ["read", "update", "delete"],
  },
  tasks: {
    label: { uk: "Задачі", en: "Tasks" },
    group: WORK,
    actions: ["read", "create", "update", "delete"],
    // «Свої / Усі»: задачі, де людина відповідальна; особисту задачу бачить лише вона (ADR-0114).
    own: ["read", "update", "delete"],
  },
  deals: {
    label: { uk: "Угоди", en: "Deals" },
    group: SALES,
    actions: ["read", "create", "update", "delete", "quote"],
    // «Свої / Усі» (ADR-0038): угоди, де людина відповідальна.
    own: ["read", "update", "delete", "quote"],
  },
  leads: {
    label: { uk: "Ліди", en: "Leads" },
    group: SALES,
    actions: ["read", "create", "update", "delete", "convert"],
    own: ["read", "update", "delete", "convert"],
  },
  users: {
    label: { uk: "Користувачі", en: "Users" },
    group: ADMIN,
    actions: ["read", "create", "update", "delete", "impersonate"],
  },
  roles: {
    label: { uk: "Ролі й права", en: "Roles & permissions" },
    group: ADMIN,
    actions: ["read", "update"],
  },
  security: {
    label: { uk: "Політика безпеки", en: "Security policy" },
    group: ADMIN,
    actions: ["read", "update"],
  },
  audit: {
    label: { uk: "Журнал аудиту", en: "Audit log" },
    group: ADMIN,
    actions: ["read"],
  },
  webhooks: {
    label: { uk: "Інтеграції", en: "Integrations" },
    group: ADMIN,
    actions: ["read", "create", "update", "delete"],
  },
  company: {
    label: { uk: "Реквізити компанії", en: "Company details" },
    group: ADMIN,
    actions: ["read", "update"],
  },
  currencies: {
    label: { uk: "Валюти", en: "Currencies" },
    group: ADMIN,
    actions: ["read", "create", "update"],
  },
  "exchange-rates": {
    label: { uk: "Курси валют", en: "Exchange rates" },
    group: ADMIN,
    actions: ["read", "create", "update", "delete"],
  },
  taxes: {
    label: { uk: "Податки", en: "Taxes" },
    group: DICTIONARIES,
    actions: DICTIONARY_ACTIONS,
  },
  units: {
    label: { uk: "Одиниці виміру", en: "Units" },
    group: DICTIONARIES,
    actions: DICTIONARY_ACTIONS,
  },
  "payment-terms": {
    label: { uk: "Умови оплати", en: "Payment terms" },
    group: DICTIONARIES,
    actions: DICTIONARY_ACTIONS,
  },
  tags: {
    label: { uk: "Теги", en: "Tags" },
    group: DICTIONARIES,
    actions: DICTIONARY_ACTIONS,
  },
  reasons: {
    label: { uk: "Причини", en: "Reasons" },
    group: DICTIONARIES,
    actions: DICTIONARY_ACTIONS,
  },
  "dictionary-defaults": {
    label: { uk: "Типові значення", en: "Default values" },
    group: DICTIONARIES,
    actions: ["read", "update"],
  },
  "numbering-series": {
    label: { uk: "Нумерація документів", en: "Document numbering" },
    group: ADMIN,
    actions: ["read", "update"],
  },
  "message-templates": {
    label: { uk: "Шаблони листів", en: "Message templates" },
    group: ADMIN,
    actions: ["read", "create", "update", "delete"],
  },
  // Закриті періоди (PF13, ADR-0069): читає кожен у компанії, тож у матриці лише зміна.
  "period-lock": {
    label: { uk: "Закриті періоди", en: "Closed periods" },
    group: ADMIN,
    actions: ["update"],
  },
  "period-lock-exceptions": {
    label: { uk: "Винятки закритого періоду", en: "Closed period exceptions" },
    group: ADMIN,
    actions: ["read", "create", "delete"],
  },
  "import-runs": {
    label: { uk: "Історія імпорту", en: "Import history" },
    group: ADMIN,
    actions: ["read"],
    // «Свої / Усі» (ADR-0038): запуски, які людина почала сама.
    own: ["read"],
  },
}

export const INBOX_SEEDS: Record<string, MockInboxItem[]> = {
  "u-olena": [
    {
      id: "ntf-seed-1",
      type: "invoices.overdue",
      title: {
        uk: "Рахунок 2026-0012 прострочено",
        en: "Invoice 2026-0012 is overdue",
      },
      body: {
        uk: "ТОВ «Північний вітер» не оплатив 18 400,00 ₴ до 10 жовтня.",
        en: "Pivnichnyi Viter LLC didn't pay ₴18,400.00 by October 10.",
      },
      createdAt: ago(12),
      readAt: null,
      severity: "warning",
      link: "/data",
    },
    {
      id: "ntf-seed-2",
      type: "mentions",
      title: {
        uk: "Іван Петренко згадав вас у рахунку 2026-0007",
        en: "Ivan Petrenko mentioned you on invoice 2026-0007",
      },
      body: {
        uk: "«@Олена, перевірте, будь ласка, реквізити клієнта».",
        en: "“@Olena, please check the client's details.”",
      },
      createdAt: ago(55),
      readAt: null,
      actor: { name: "Іван Петренко" },
      link: "/data",
    },
    {
      id: "ntf-seed-3",
      type: "tasks.assigned",
      title: {
        uk: "Вам призначили завдання: звірка з контрагентом",
        en: "Task assigned to you: reconciliation with a counterparty",
      },
      createdAt: ago(60 * 3),
      readAt: null,
      actor: { name: "Іван Петренко" },
    },
    {
      id: "ntf-seed-4",
      type: "invoices.paid",
      title: {
        uk: "Рахунок 2026-0009 оплачено",
        en: "Invoice 2026-0009 is paid",
      },
      body: { uk: "Надійшло 7 250,00 ₴.", en: "₴7,250.00 received." },
      createdAt: ago(60 * 20),
      readAt: ago(60 * 19),
      severity: "success",
      link: "/data",
    },
    {
      id: "ntf-seed-5",
      type: "security.new_sign_in",
      title: {
        uk: "Вхід з нового пристрою: Safari, iOS",
        en: "Sign-in from a new device: Safari, iOS",
      },
      body: { uk: "Львів, Україна", en: "Lviv, Ukraine" },
      createdAt: ago(60 * 24 * 2),
      readAt: ago(60 * 24 * 2 - 5),
      severity: "info",
      link: "/settings/security",
    },
    {
      id: "ntf-seed-6",
      type: "webhooks.failed",
      title: {
        uk: "Вебхук не доставлено: bank-sync.invalid",
        en: "Webhook not delivered: bank-sync.invalid",
      },
      body: {
        uk: "Три спроби поспіль завершилися помилкою.",
        en: "Three attempts in a row failed.",
      },
      createdAt: ago(60 * 24 * 6),
      readAt: ago(60 * 24 * 5),
      severity: "error",
      link: "/settings/integrations",
    },
  ],
  "u-ivan": [
    {
      id: "ntf-seed-ivan-1",
      type: "tasks.assigned",
      title: {
        uk: "Вам призначили завдання: зателефонувати клієнту",
        en: "Task assigned to you: call the client",
      },
      createdAt: ago(30),
      readAt: null,
      actor: { name: "Олена Коваль" },
    },
  ],
}

export const COMPANY_PROFILES: Record<string, MockCompanyProfile> = {
  zoriana: {
    name: "Зоряна логістика",
    legalName: "ТОВ «Зоряна логістика»",
    kind: "legal",
    edrpou: "32855961",
    vatPayer: true,
    vatIpn: "143605704021",
    iban: "UA213223130000026007233566001",
    bankName: "АТ «Демо Банк»",
    address: "01001, м. Київ, вул. Зоряна, 1, офіс 12",
    phone: "+380441234567",
    email: "office@zoriana.example",
    website: "zoriana.example",
    director: { name: "Коваль Олена Вікторівна", position: "Директор" },
    accountant: "Коваль Олена Вікторівна",
    branches: [
      {
        id: "br-lviv",
        name: "Львівська філія",
        code: "001",
        address: "79000, м. Львів, вул. Сонячна, 5",
        phone: "+380322123456",
      },
    ],
  },
  kovalenko: {
    name: "ФОП Коваленко",
    legalName: "ФОП Коваленко Олена Вікторівна",
    kind: "fop",
    rnokpp: "1759013776",
    vatPayer: false,
  },
}
