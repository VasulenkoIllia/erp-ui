import { useId, useRef, useState } from "react"

import { ConfirmDialog } from "@/components/erp/confirm-dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"

import { LOST_COMMENT_MAX_LENGTH, type Deal } from "../contract"
import { useDealsT } from "../use-deals-t"
import {
  LostReasonPicker,
  useCommentRequired,
  type LostReason,
} from "./lost-reason-picker"

/**
 * Діалог «Чому програли?» (ADR-0117), який дошка відкриває до перенесення в «Програно»: причина й коментар, одні на
 * всі угоди, що переїдуть. Окремим чанком (`useLostReasonPrompt`): вибір причини тягне комбобокс. Змонтований, лише
 * поки відкритий, тож кожне питання — з порожніх полів.
 */

/** Причина й коментар, які дошка запише разом зі стадією «Програно». */
export type LostValues = Pick<Deal, "lostReasonId" | "lostComment">

export interface LostReasonDialogProps {
  /** Угоди, що переїдуть у «Програно». */
  readonly records: readonly Deal[]
  readonly onCancel: () => void
  readonly onConfirm: (values: LostValues) => void
}

export function LostReasonDialog({
  records,
  onCancel,
  onConfirm,
}: LostReasonDialogProps) {
  const t = useDealsT()
  const id = useId()
  const reasonRef = useRef<HTMLButtonElement>(null)
  const commentRef = useRef<HTMLTextAreaElement>(null)
  const [reasonId, setReasonId] = useState<string | null>(null)
  const [picked, setPicked] = useState<LostReason | null>(null)
  const [comment, setComment] = useState("")
  const [errors, setErrors] = useState<{ reason?: string; comment?: string }>(
    {},
  )
  const commentRequired = useCommentRequired(reasonId, picked)
  const [first] = records
  const confirm = () => {
    if (!reasonId) {
      setErrors({ reason: t("lost.reasonRequired") })
      reasonRef.current?.focus()
      return
    }
    if (commentRequired && !comment.trim()) {
      setErrors({ comment: t("lost.commentRequired") })
      commentRef.current?.focus()
      return
    }
    onConfirm({ lostReasonId: reasonId, lostComment: comment.trim() })
  }
  return (
    <ConfirmDialog
      open
      title={t("lost.title")}
      description={
        records.length === 1
          ? t("lost.descriptionSingle", { label: first?.title ?? "" })
          : t("lost.description", { count: records.length })
      }
      confirmLabel={t("lost.confirm")}
      cancelLabel={t("lost.keep")}
      onClose={onCancel}
      onConfirm={confirm}
      body={
        <div className="grid gap-4">
          <Field data-invalid={errors.reason ? true : undefined}>
            <FieldLabel htmlFor={`${id}-reason`}>{t("lost.reason")}</FieldLabel>
            <LostReasonPicker
              ref={reasonRef}
              id={`${id}-reason`}
              value={reasonId}
              aria-invalid={errors.reason ? true : undefined}
              aria-describedby={
                errors.reason ? `${id}-reason-error` : undefined
              }
              onValueChange={(next, reason) => {
                setReasonId(next)
                setPicked(reason)
                setErrors({})
              }}
            />
            {errors.reason ? (
              <FieldError id={`${id}-reason-error`}>{errors.reason}</FieldError>
            ) : null}
          </Field>
          <Field data-invalid={errors.comment ? true : undefined}>
            <FieldLabel htmlFor={`${id}-comment`}>
              {commentRequired ? t("lost.comment") : t("lost.commentOptional")}
            </FieldLabel>
            <Textarea
              ref={commentRef}
              id={`${id}-comment`}
              value={comment}
              rows={3}
              maxLength={LOST_COMMENT_MAX_LENGTH}
              required={commentRequired}
              aria-invalid={errors.comment ? true : undefined}
              aria-describedby={
                errors.comment ? `${id}-comment-error` : undefined
              }
              onChange={(event) => {
                setComment(event.target.value)
                setErrors({})
              }}
            />
            {errors.comment ? (
              <FieldError id={`${id}-comment-error`}>
                {errors.comment}
              </FieldError>
            ) : null}
          </Field>
        </div>
      }
    />
  )
}
