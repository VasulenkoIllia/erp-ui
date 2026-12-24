import { useGetOne } from "@/lib/ra-core"
import { useMemo, type ComponentProps } from "react"

import { RecordPicker } from "@/components/erp/record-picker"

import { REASONS } from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

/**
 * Вибір причини програшу (ADR-0117): активні причини довідника A6 виду `lostReasonKind` і чи вимагає причина
 * коментаря. Окремим файлом: вибір тягне комбобокс, а його беруть лише лінивий діалог причини й форма угоди.
 */

/** Причина довідника A6, як її бере модуль. */
export interface LostReason {
  readonly id: string
  readonly name: string
  readonly commentRequired?: boolean
}

type PickerProps = Omit<
  ComponentProps<typeof RecordPicker<LostReason>>,
  "resource" | "label" | "optionLabel" | "filter" | "onValueChange"
> & {
  readonly onValueChange: (id: string | null, reason: LostReason | null) => void
}

/** Вибір причини програшу: лише активні причини виду модуля, пошук на сервері. */
export function LostReasonPicker(props: PickerProps) {
  const t = useDealsT()
  const { lostReasonKind } = useDealsModule()
  const filter = useMemo(
    () => ({ kind: lostReasonKind, active: true }),
    [lostReasonKind],
  )
  return (
    <RecordPicker<LostReason>
      {...props}
      resource={REASONS}
      label={t("lost.reason")}
      optionLabel={(reason) => reason.name}
      filter={filter}
      placeholder={t("lost.reasonPlaceholder")}
      required
    />
  )
}

/**
 * Чи вимагає причина `reasonId` коментаря: щойно вибрана (`picked`) чи збережена в угоді — з запису причини.
 * Сервер однаково перевіряє (422 `lostComment: required`).
 */
export function useCommentRequired(
  reasonId: string | null,
  picked: LostReason | null,
): boolean {
  const isPicked = picked !== null && picked.id === reasonId
  const { data } = useGetOne<LostReason>(
    REASONS,
    { id: reasonId ?? "" },
    { enabled: Boolean(reasonId) && !isPicked },
  )
  return (isPicked ? picked.commentRequired : data?.commentRequired) === true
}
