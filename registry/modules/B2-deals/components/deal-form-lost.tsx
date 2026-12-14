import { useEffect, useState } from "react"
import { useWatch, type UseFormReturn } from "react-hook-form"

import { FormField } from "@/components/erp/form"
import type { RecordFormItem } from "@/components/erp/record-form"
import { Textarea } from "@/components/ui/textarea"

import { LOST_DEAL_STATUS } from "../contract"
import type { DealFormFieldId } from "../extension"
import type { DealFormValues } from "./deal-form"
import {
  LostReasonPicker,
  useCommentRequired,
  type LostReason,
} from "./lost-reason-picker"

/**
 * Частина форми угоди (ADR-0117): причина програшу й коментар, які форма показує лише зі стадією «Програно».
 */

/** Що форма знає про стадію «Програно»: чи показувати причину, чи потрібен коментар, вибрана причина. */
export interface LostFields {
  readonly isLost: boolean
  readonly commentRequired: boolean
  readonly onPicked: (reason: LostReason | null) => void
}

/** Причина програшу й коментар: вибір серед причин виду модуля, коментар — обов'язковий, коли причина вимагає. */
export function lostItems(
  form: UseFormReturn<DealFormValues>,
  lost: Pick<LostFields, "commentRequired" | "onPicked">,
  label: (field: "lostReasonId" | "lostComment") => string,
): (RecordFormItem & { id: DealFormFieldId })[] {
  return [
    {
      id: "lostReasonId",
      label: label("lostReasonId"),
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="lostReasonId"
          render={({ field, control: aria }) => (
            <LostReasonPicker
              {...aria}
              ref={field.ref}
              value={field.value}
              onValueChange={(id, reason) => {
                lost.onPicked(reason)
                field.onChange(id)
              }}
              onBlur={field.onBlur}
            />
          )}
        />
      ),
    },
    {
      id: "lostComment",
      label: label("lostComment"),
      wide: true,
      render: (props) => (
        <FormField
          {...props}
          control={form.control}
          name="lostComment"
          render={({ field, control: aria }) => (
            <Textarea
              {...field}
              {...aria}
              rows={2}
              required={lost.commentRequired}
            />
          )}
        />
      ),
    },
  ]
}

/**
 * Стадія «Програно» у формі: чи показувати причину, чи потрібен коментар вибраної причини. Вимогу коментаря хук
 * передає формі (`onCommentRequired`): схема перевірки залежить від неї.
 */
export function useLostFields(
  form: UseFormReturn<DealFormValues>,
  onCommentRequired: (isRequired: boolean) => void,
): LostFields {
  const status = useWatch({ control: form.control, name: "status" })
  const reasonId = useWatch({ control: form.control, name: "lostReasonId" })
  const [picked, setPicked] = useState<LostReason | null>(null)
  const isCommentRequired = useCommentRequired(reasonId, picked)
  useEffect(() => {
    onCommentRequired(isCommentRequired)
  }, [onCommentRequired, isCommentRequired])
  return {
    isLost: status === LOST_DEAL_STATUS,
    commentRequired: isCommentRequired,
    onPicked: setPicked,
  }
}
