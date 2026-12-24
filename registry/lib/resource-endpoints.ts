/**
 * Загальні адреси ресурсу (перелік — ADR-0109): те, що `createDataProvider` робить для будь-якого
 * ресурсу модуля. `:resource` — сегмент шляху ресурсу (`invoices`), його дає проект чи модуль.
 *
 * Схему запису тут узяти нізвідки: її дає контракт модуля (`contract.ts`), тож тіло й відповідь
 * позначено формою — `"record"`, `"changes"`, `"list"` (lib/endpoints).
 */
import { transitionBodySchema } from "@/registry/lib/document-lifecycle"
import {
  DOCUMENT_FLOW_PATH,
  documentFlowSchema,
} from "@/registry/lib/document-links"
import { EDIT_LOCK_PATH, editLockSchema } from "@/registry/lib/edit-lock"
import type { EndpointMap } from "@/registry/lib/endpoints"
import { importCheckSchema, importRequestSchema } from "@/registry/lib/imports"
import {
  BULK_PATH,
  bulkRequestSchema,
  JOBS_PATH,
  jobSchema,
  jobStartedSchema,
} from "@/registry/lib/jobs"
import {
  LIST_SETTINGS_PATH,
  listSettingsSchema,
} from "@/registry/lib/list-settings"
import { PIN_PATH } from "@/registry/lib/pins"

const RECORD = "/:resource/:id"

export const RESOURCE_ENDPOINTS = {
  list: {
    method: "GET",
    path: "/:resource",
    response: "list",
    norm: "ADR-0002",
    errors: ["forbidden", "validation"],
  },
  one: {
    method: "GET",
    path: RECORD,
    response: "record",
    norm: "ADR-0002",
    errors: ["forbidden", "not_found"],
  },
  create: {
    method: "POST",
    path: "/:resource",
    request: "record",
    response: "record",
    norm: "ADR-0002",
    // `request_id_reused` — лише в ресурсів із ключем повтору `requestId` (ADR-0111).
    errors: ["forbidden", "validation", "request_id_reused"],
  },
  update: {
    method: "PATCH",
    path: RECORD,
    request: "changes",
    response: "record",
    norm: "ADR-0002",
    errors: ["forbidden", "not_found", "conflict", "validation"],
  },
  remove: {
    method: "DELETE",
    path: RECORD,
    norm: "ADR-0002",
    errors: ["forbidden", "not_found"],
  },
  bulk: {
    method: "POST",
    path: `/:resource/${BULK_PATH}/:action`,
    request: bulkRequestSchema,
    response: jobStartedSchema,
    norm: "ADR-0018",
    errors: ["forbidden", "validation"],
  },
  importCheck: {
    method: "POST",
    path: "/:resource/import/check",
    request: importRequestSchema,
    response: importCheckSchema,
    norm: "ADR-0049",
  },
  importStart: {
    method: "POST",
    path: "/:resource/import",
    request: importRequestSchema,
    response: jobStartedSchema,
    norm: "ADR-0049",
  },
  pin: {
    method: "PUT",
    path: `${RECORD}/${PIN_PATH}`,
    norm: "ADR-0024",
    errors: ["forbidden", "not_found", "pin_limit"],
  },
  unpin: {
    method: "DELETE",
    path: `${RECORD}/${PIN_PATH}`,
    norm: "ADR-0024",
    errors: ["forbidden", "not_found"],
  },
  editLock: {
    method: "GET",
    path: `${RECORD}/${EDIT_LOCK_PATH}`,
    response: editLockSchema,
    norm: "ADR-0051",
  },
  takeEditLock: {
    method: "PUT",
    path: `${RECORD}/${EDIT_LOCK_PATH}`,
    response: editLockSchema,
    norm: "ADR-0051",
  },
  releaseEditLock: {
    method: "DELETE",
    path: `${RECORD}/${EDIT_LOCK_PATH}`,
    norm: "ADR-0051",
  },
  transition: {
    method: "POST",
    path: `${RECORD}/:action`,
    request: transitionBodySchema,
    response: "record",
    norm: "ADR-0057",
    errors: [
      "forbidden",
      "not_found",
      "conflict",
      "validation",
      "transition_not_allowed",
    ],
  },
  documentFlow: {
    method: "GET",
    path: `${RECORD}/${DOCUMENT_FLOW_PATH}`,
    response: documentFlowSchema,
    norm: "ADR-0061",
    errors: ["forbidden", "not_found"],
  },
} as const satisfies EndpointMap

/** Фонові задачі масових дій та імпорту (lib/jobs). */
export const JOB_ENDPOINTS = {
  one: {
    method: "GET",
    path: `/${JOBS_PATH}/:id`,
    response: jobSchema,
    norm: "ADR-0018",
    errors: ["not_found"],
  },
  retry: {
    method: "POST",
    path: `/${JOBS_PATH}/:id/retry`,
    response: jobStartedSchema,
    norm: "ADR-0018",
  },
} as const satisfies EndpointMap

/** Особисті налаштування списку ресурсу (lib/list-settings). */
export const LIST_SETTINGS_ENDPOINTS = {
  one: {
    method: "GET",
    path: `/${LIST_SETTINGS_PATH}/:resource`,
    response: listSettingsSchema,
    norm: "ADR-0024",
  },
  save: {
    method: "PATCH",
    path: `/${LIST_SETTINGS_PATH}/:resource`,
    request: listSettingsSchema.partial(),
    response: listSettingsSchema,
    norm: "ADR-0024",
  },
} as const satisfies EndpointMap
