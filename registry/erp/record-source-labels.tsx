import { useSourceRecords } from "@/registry/hooks/use-record-source"
import { isApiError } from "@/registry/lib/api"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukRecords } from "@/registry/lib/i18n-uk-records"
import type { RecordSource } from "@/registry/lib/record-source"

/**
 * Назви записів довідника проекту через кому: чип фільтра за записом (ADR-0120). Усі `id` — одним запитом
 * (`source.load`); стани — як у `RecordLabel`: «Завантаження…», «Запис не знайдено», «Не вдалося завантажити запис».
 */
export function RecordSourceLabels({
  source,
  ids,
}: {
  source: RecordSource
  ids: readonly string[]
}) {
  const t = useErpUiT(ukRecords)
  const { records, isPending, error } = useSourceRecords(source, ids)
  const isForbidden = isApiError(error) && error.status === 403
  const state = isPending
    ? "loadingValue"
    : isForbidden
      ? "valueForbidden"
      : error
        ? "valueError"
        : "missing"
  return ids.map((id, position) => {
    const record = records.find((item) => String(item.id) === id)
    return (
      <span key={id}>
        {position > 0 ? ", " : null}
        {record ? (
          source.label(record)
        ) : (
          <span className="text-muted-foreground">
            {t(`recordPicker.${state}`)}
          </span>
        )}
      </span>
    )
  })
}
