/**
 * Демо-дані модуля B2 українською й англійською (SPEC §17) — вони ж шаблон даних для першого запуску (PF12). Дати
 * закриття — відносно «сьогодні» засіву: є прострочені, на сьогодні, наступні й без дати. Назви — дані, а не рядки
 * інтерфейсу: мова даних (`locale`) окремо від мови інтерфейсу (SPEC §11).
 */
import { addDays, todayIn, type CalendarDate } from "@/lib/dates"

import {
  DEAL_STATUSES,
  DEALS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEADS,
  LOST_DEAL_STATUS,
  type Deal,
  type Lead,
} from "./contract"

export type FixtureLocale = "uk" | "en"

export interface DealsFixtureOptions {
  readonly locale?: FixtureLocale
  /** Компанія (тенант) запису № i; за замовчуванням — спільний (`null`). */
  readonly companyOf?: (index: number) => string | null
  /** Відповідальний запису № i (`id` людини компанії запису); за замовчуванням — нікого (`null`). */
  readonly responsibleOf?: (
    index: number,
    companyId: string | null,
    resource: typeof DEALS | typeof LEADS,
  ) => string | null
  /** Клієнт угоди № i — `id` запису ресурсу клієнтів компанії; за замовчуванням — без клієнта. */
  readonly clientOf?: (index: number, companyId: string | null) => string | null
  /**
   * Причина програшу угоди № i в стадії «Програно» — `id` причини довідника A6 компанії (ADR-0117); за
   * замовчуванням — без причини (засів правил запису не проходить).
   */
  readonly lostReasonOf?: (
    index: number,
    companyId: string | null,
  ) => string | null
  /** «Сьогодні» засіву: від нього дати закриття; за замовчуванням — день людини. */
  readonly today?: CalendarDate
}

export interface DealsFixtures {
  readonly deals: Deal[]
  readonly leads: Lead[]
}

/** Угоди: назва мовою даних, стадія (індекс `DEAL_STATUSES`), сума в гривнях, днів до закриття (`null` — без дати). */
const DEALS_SEED: readonly {
  readonly title: Readonly<Record<FixtureLocale, string>>
  readonly status: number
  readonly amount: number | null
  readonly closeIn: number | null
}[] = [
  {
    title: {
      uk: "Сайт для мережі кав'ярень",
      en: "Website for a coffee chain",
    },
    status: 0,
    amount: 85_000,
    closeIn: 21,
  },
  {
    title: {
      uk: "Супровід бухгалтерії на рік",
      en: "Annual accounting support",
    },
    status: 1,
    amount: 144_000,
    closeIn: 7,
  },
  {
    title: { uk: "Поставка ноутбуків для офісу", en: "Office laptops supply" },
    status: 2,
    amount: 312_500,
    closeIn: -3,
  },
  {
    title: { uk: "Навчання відділу продажу", en: "Sales team training" },
    status: 0,
    amount: null,
    closeIn: null,
  },
  {
    title: { uk: "Ребрендинг магазину", en: "Shop rebranding" },
    status: 1,
    amount: 60_000,
    closeIn: 0,
  },
  {
    title: { uk: "Оренда складу в Броварах", en: "Warehouse lease in Brovary" },
    status: 3,
    amount: 420_000,
    closeIn: -10,
  },
  {
    title: { uk: "Мобільний застосунок доставки", en: "Delivery mobile app" },
    status: 2,
    amount: 540_000,
    closeIn: 14,
  },
  {
    title: { uk: "Аудит безпеки мережі", en: "Network security audit" },
    status: 4,
    amount: 38_000,
    closeIn: -20,
  },
  {
    title: {
      uk: "Переклад каталогу англійською",
      en: "Catalogue translation to English",
    },
    status: 0,
    amount: 12_400,
    closeIn: 30,
  },
  {
    title: {
      uk: "Обслуговування кондиціонерів",
      en: "Air conditioning maintenance",
    },
    status: 1,
    amount: 26_900,
    closeIn: -1,
  },
  {
    title: {
      uk: "Фотосесія для нової колекції",
      en: "Photo shoot for a new collection",
    },
    status: 3,
    amount: 18_000,
    closeIn: -5,
  },
  {
    title: { uk: "Інтеграція з банком", en: "Bank integration" },
    status: 2,
    amount: 97_000,
    closeIn: 3,
  },
]

const DEAL_DESCRIPTIONS: Record<FixtureLocale, readonly string[]> = {
  uk: ["Клієнт порівнює три пропозиції, рішення до кінця місяця.", ""],
  en: [
    "The client compares three offers, decision by the end of the month.",
    "",
  ],
}

/** Ліди: ім'я, компанія, джерело (індекс `LEAD_SOURCES`, `null` — не вказано), стан (індекс `LEAD_STATUSES`). */
const LEADS_SEED: readonly {
  readonly name: Readonly<Record<FixtureLocale, string>>
  readonly organizationName: Readonly<Record<FixtureLocale, string>>
  readonly source: number | null
  readonly status: number
}[] = [
  {
    name: { uk: "Андрій Мельник", en: "Andrii Melnyk" },
    organizationName: { uk: "ТОВ «Світанок»", en: "Svitanok LLC" },
    source: 0,
    status: 0,
  },
  {
    name: { uk: "Ірина Бондар", en: "Iryna Bondar" },
    organizationName: { uk: "", en: "" },
    source: 1,
    status: 1,
  },
  {
    name: { uk: "Олег Ткаченко", en: "Oleh Tkachenko" },
    organizationName: { uk: "ФОП Ткаченко", en: "Tkachenko sole trader" },
    source: 2,
    status: 0,
  },
  {
    name: { uk: "Наталія Кравець", en: "Nataliia Kravets" },
    organizationName: { uk: "Кав'ярня «Зерно»", en: "Zerno coffee shop" },
    source: 4,
    status: 2,
  },
  {
    name: { uk: "Максим Лисенко", en: "Maksym Lysenko" },
    organizationName: { uk: "ТОВ «Будмайстер»", en: "Budmaister LLC" },
    source: 3,
    status: 1,
  },
  {
    name: { uk: "Софія Гончар", en: "Sofiia Honchar" },
    organizationName: { uk: "", en: "" },
    source: null,
    status: 3,
  },
  {
    name: { uk: "Віктор Савчук", en: "Viktor Savchuk" },
    organizationName: { uk: "Агенція «Простір»", en: "Prostir agency" },
    source: 5,
    status: 0,
  },
  {
    name: { uk: "Юлія Марченко", en: "Yuliia Marchenko" },
    organizationName: { uk: "ТОВ «Зелений дім»", en: "Green House LLC" },
    source: 0,
    status: 2,
  },
  {
    name: { uk: "Дмитро Поліщук", en: "Dmytro Polishchuk" },
    organizationName: { uk: "", en: "" },
    source: 6,
    status: 1,
  },
]

/** Телефон і email ліда № i: на кожен другий — є, решта без них. */
const contactsOf = (index: number) =>
  index % 2 === 0
    ? {
        phone: `+38067${String(1_000_000 + index * 13_579).slice(0, 7)}`,
        email: `lead${String(index + 1)}@client.example`,
      }
    : { phone: "", email: "" }

const id = (prefix: string, index: number) =>
  `${prefix}-${String(index + 1).padStart(3, "0")}`

export function createDealsFixtures({
  locale = "uk",
  companyOf = () => null,
  responsibleOf = () => null,
  clientOf = () => null,
  lostReasonOf = () => null,
  today = todayIn(),
}: DealsFixtureOptions = {}): DealsFixtures {
  const deals = DEALS_SEED.map((seed, index): Deal => {
    const companyId = companyOf(index)
    const status = DEAL_STATUSES[seed.status] ?? DEAL_STATUSES[0]
    return {
      id: id("deal", index),
      version: 1,
      companyId,
      title: seed.title[locale],
      description: DEAL_DESCRIPTIONS[locale][index % 2] ?? "",
      status,
      clientId: clientOf(index, companyId),
      // Гривні засіву — у копійки контракту (ADR-0056).
      amount: seed.amount === null ? null : seed.amount * 100,
      closeDate: seed.closeIn === null ? null : addDays(today, seed.closeIn),
      responsibleId: responsibleOf(index, companyId, DEALS),
      lostReasonId:
        status === LOST_DEAL_STATUS ? lostReasonOf(index, companyId) : null,
      lostComment: "",
      quoteId: null,
    }
  })
  const leads = LEADS_SEED.map((seed, index): Lead => {
    const companyId = companyOf(index)
    return {
      id: id("lead", index),
      version: 1,
      companyId,
      name: seed.name[locale],
      organizationName: seed.organizationName[locale],
      ...contactsOf(index),
      source: seed.source === null ? null : (LEAD_SOURCES[seed.source] ?? null),
      status: LEAD_STATUSES[seed.status] ?? LEAD_STATUSES[0],
      description: "",
      responsibleId: responsibleOf(index, companyId, LEADS),
      contactId: null,
      clientId: null,
      dealId: null,
      convertedAt: null,
    }
  })
  return { deals, leads }
}
