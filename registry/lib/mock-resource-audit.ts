/**
 * Журнал і шина подій мок-ресурсу (`createResourceHandlers`, lib/mocks): кожна зміна запису — подія
 * журналу аудиту з «було → стало» (lib/mock-audit) і подія на шині (вебхуки, реальний час). Особистий
 * запис (ADR-0114: задача без проекту) бачить лише його власник, тож журнал компанії пише лише дію й
 * `id` запису, без назви й змін, а подія на шині — лише `id` і версію.
 */
import type { AuditValue } from "@/registry/lib/audit"
import type { LocalizedText } from "@/registry/lib/localized-text"
import { auditChanges, recordAudit } from "@/registry/lib/mock-audit"
import type { MockRecord } from "@/registry/lib/mock-records"
import { emitMockEvent, type MockScope } from "@/registry/lib/mock-server"

/**
 * Значення поля в «було → стало» журналу: вкладена колекція — рядками, а не JSON. Поля, якого в
 * записі немає (`undefined`, `null`), функція не отримує: у журналі — порожнє.
 */
// `never`: функція бере значення свого поля (`Address[]`), а не `unknown` з індексу записів моків.
export type MockAuditValues<T extends MockRecord> = Partial<
  Record<keyof T & string, (value: never) => AuditValue>
>

const DATA_VERBS = {
  created: { uk: "створення", en: "created" },
  updated: { uk: "зміна", en: "updated" },
  deleted: { uk: "видалення", en: "deleted" },
  restored: { uk: "відновлення", en: "restored" },
} as const

type MockChangeVerb = keyof typeof DATA_VERBS

interface MockChangeLogOptions<T extends MockRecord> {
  resource: string
  /** Назва ресурсу для журналу: { uk: "Рахунки", en: "Invoices" }. */
  label?: LocalizedText | undefined
  /** Поле з назвою запису для журналу. */
  titleField?: (keyof T & string) | undefined
  /** Назви полів для «було → стало». */
  fieldLabels: Partial<Record<keyof T & string, LocalizedText>>
  auditValue?: MockAuditValues<T> | undefined
  /** Особистий запис (ADR-0114): у журналі й на шині — без назви, змін і даних. */
  personal?: ((record: T) => boolean) | undefined
}

/** «Було → стало» для журналу: що змінилось — за самими значеннями, показ — через `auditValue`. */
function readableChanges<T extends MockRecord>(
  previous: T,
  record: T,
  labels: Record<string, LocalizedText>,
  auditValue: MockAuditValues<T> | undefined,
) {
  return auditChanges(previous, record, labels).map((change) => {
    // Лише свої ключі: `constructor` з прототипу — не показ поля.
    const show =
      auditValue && Object.hasOwn(auditValue, change.field)
        ? (auditValue[change.field] as (value: unknown) => AuditValue)
        : undefined
    if (!show) return change
    // Поля може не бути в записі (додали чи прибрали): порожнє значення функція не отримує.
    const shown = (value: unknown) =>
      value === undefined || value === null ? null : show(value)
    return {
      ...change,
      from: shown(previous[change.field]),
      to: shown(record[change.field]),
    }
  })
}

/** Підпис дії журналу кожною мовою назви ресурсу: «Рахунки: зміна». */
const actionLabelOf = (label: LocalizedText, verb: MockChangeVerb) =>
  Object.fromEntries(
    Object.entries(label).map(([language, text]) => [
      language,
      `${text}: ${DATA_VERBS[verb][language === "en" ? "en" : "uk"]}`,
    ]),
  )

/** Зміна запису → журнал аудиту й шина подій: `changed("updated", record, previous)`. */
export function mockChangeLog<T extends MockRecord>({
  resource,
  label,
  titleField,
  fieldLabels,
  auditValue,
  personal,
}: MockChangeLogOptions<T>) {
  return (verb: MockChangeVerb, record: T, previous?: T) => {
    // Запис, що перестав бути особистим (задача пішла в проект), теж не показує старих значень.
    const isPersonal =
      personal !== undefined &&
      (personal(record) || (previous !== undefined && personal(previous)))
    const title = titleField && !isPersonal ? record[titleField] : undefined
    // Запис без компанії — спільний: подія застосунку, її видно в кожній компанії (ADR-0036).
    const scope: MockScope = record.companyId
      ? { companyId: record.companyId }
      : {}
    recordAudit({
      action: `${resource}.${verb}`,
      category: "data",
      ...scope,
      ...(label ? { actionLabel: actionLabelOf(label, verb) } : {}),
      target: {
        type: resource,
        id: record.id,
        ...(title !== undefined && title !== null
          ? { name: String(title) }
          : {}),
      },
      ...(previous && !isPersonal
        ? {
            changes: readableChanges(
              previous,
              record,
              fieldLabels as Record<string, LocalizedText>,
              auditValue,
            ),
          }
        : {}),
    })
    // Відновлений запис для каналу подій — новий: списки й картки перечитують його, як створений.
    emitMockEvent(
      `${resource}.${verb === "restored" ? "created" : verb}`,
      isPersonal ? { id: record.id, version: record.version } : { ...record },
      scope,
    )
  }
}
