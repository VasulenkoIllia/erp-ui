/**
 * Налаштування компанії (ADR-0014, основа модуля A1): реквізити для рахунків і документів,
 * логотип, печатка й підпис, філії. Компанія — поточна (`X-Company-Id`, ADR-0002).
 *
 * Контракт (під `/api/v1`; читати може кожен у компанії, змінювати — право `company:update`):
 * - `GET /company` → профіль; `PATCH /company` (зміни) → профіль. Помилки — 422 `fieldErrors`
 *   з кодами LC12 (`edrpou`: `length` / `checksum`, `iban`: `country` / …) і `required`.
 * - Зображення: `PUT /company/logo` і `PUT /company/stamp` (multipart, поле `file`; PNG, JPG, WebP
 *   чи SVG до 1 МБ) → { url }; `DELETE /company/logo|stamp` → 204. SVG сервер очищає від скриптів,
 *   обробників подій і зовнішніх посилань або не приймає; файли віддає з окремого походження без cookie
 *   застосунку або з `attachment`, `nosniff` і `Content-Security-Policy: sandbox` (ADR-0081).
 * - Філії: `POST /company/branches` → філія; `PATCH` і `DELETE /company/branches/:id`.
 * - Юрособа має ЄДРПОУ (8 цифр), ФОП — РНОКПП (10 цифр); платник ПДВ — ІПН (12 цифр).
 * - `palette` — палітра компанії: застосунок бере її типовою (`useBrandAppearance(palette)`).
 * - Локалізація (модуль A1, ADR-0043), необов'язкові поля, бекенд без них працює:
 *   `baseCurrency` — базова валюта (ISO 4217), курси таблиці вказано до неї; `language` — мова
 *   документів компанії; `timezone` — пояс IANA; `fiscalYearStartMonth` — місяць початку фінансового
 *   року, 1–12. Хибне значення — 422 `fieldErrors` з кодом `invalid`.
 */
import { z } from "zod"

import type { ApiClient } from "@/registry/lib/api"
import { PALETTES } from "@/registry/lib/appearance-core"
import { callEndpoint, type EndpointMap } from "@/registry/lib/endpoints"

export const COMPANY_KINDS = ["legal", "fop"] as const
export type CompanyKind = (typeof COMPANY_KINDS)[number]

/** Базова валюта, поки компанія не вибрала свою. */
export const DEFAULT_BASE_CURRENCY = "UAH"
/** Фінансовий рік з січня, поки компанія не вибрала інший місяць. */
export const DEFAULT_FISCAL_YEAR_START_MONTH = 1

export const branchSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Код філії для документів і податкової (необов'язково). */
  code: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
})
export type Branch = z.infer<typeof branchSchema>

/** Тіло `POST /company/branches`; `PATCH /company/branches/:id` бере будь-яку частину цих полів. */
export const branchInputSchema = branchSchema.omit({ id: true })

export const companyProfileSchema = z.object({
  id: z.string(),
  /** Коротка назва в інтерфейсі: «Зоряна логістика». */
  name: z.string(),
  /** Повна назва для документів: ТОВ «Зоряна логістика». */
  legalName: z.string(),
  kind: z.enum(COMPANY_KINDS),
  edrpou: z.string().optional(),
  rnokpp: z.string().optional(),
  vatPayer: z.boolean(),
  vatIpn: z.string().optional(),
  iban: z.string().optional(),
  bankName: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  website: z.string().optional(),
  director: z.object({ name: z.string(), position: z.string() }).optional(),
  accountant: z.string().optional(),
  logoUrl: z.string().nullable(),
  /** Печатка чи підпис для документів (PNG з прозорим тлом). */
  stampUrl: z.string().nullable(),
  /**
   * Палітра компанії (SPEC §6.2): типова для всіх у компанії, хто не обрав свою; `null` — як у
   * бренду сторінки входу.
   */
  palette: z.enum(PALETTES).nullable().optional(),
  baseCurrency: z.string().nullable().optional(),
  language: z.string().nullable().optional(),
  timezone: z.string().nullable().optional(),
  fiscalYearStartMonth: z.number().int().min(1).max(12).nullable().optional(),
  branches: z.array(branchSchema),
})
export type CompanyProfile = z.infer<typeof companyProfileSchema>

/** Що змінюється у формі (без id, зображень і філій): тіло `PATCH /company`. */
export const companyUpdateSchema = companyProfileSchema
  .omit({ id: true, logoUrl: true, stampUrl: true, branches: true })
  .partial()
export type CompanyUpdate = z.infer<typeof companyUpdateSchema>

export type CompanyImage = "logo" | "stamp"

const imageSchema = z.object({ url: z.string() })

const COMPANY_NORM = "ADR-0014"

/** Адреси налаштувань компанії (перелік — ADR-0109). `:kind` — `logo` чи `stamp`. */
export const COMPANY_ENDPOINTS = {
  get: {
    method: "GET",
    path: "/company",
    response: companyProfileSchema,
    norm: COMPANY_NORM,
    errors: ["forbidden"],
  },
  update: {
    method: "PATCH",
    path: "/company",
    request: companyUpdateSchema,
    response: companyProfileSchema,
    norm: COMPANY_NORM,
    errors: ["forbidden", "validation", "conflict", "impersonation_forbidden"],
  },
  uploadImage: {
    method: "PUT",
    path: "/company/:kind",
    form: ["file"],
    response: imageSchema,
    norm: COMPANY_NORM,
    errors: ["forbidden", "validation", "impersonation_forbidden"],
  },
  removeImage: {
    method: "DELETE",
    path: "/company/:kind",
    norm: COMPANY_NORM,
    errors: ["forbidden", "impersonation_forbidden"],
  },
  createBranch: {
    method: "POST",
    path: "/company/branches",
    request: branchInputSchema,
    response: branchSchema,
    norm: COMPANY_NORM,
    errors: ["forbidden", "validation", "impersonation_forbidden"],
  },
  updateBranch: {
    method: "PATCH",
    path: "/company/branches/:id",
    request: branchInputSchema.partial(),
    response: branchSchema,
    norm: COMPANY_NORM,
    errors: ["forbidden", "not_found", "validation", "impersonation_forbidden"],
  },
  removeBranch: {
    method: "DELETE",
    path: "/company/branches/:id",
    norm: COMPANY_NORM,
    errors: ["forbidden", "not_found", "impersonation_forbidden"],
  },
} as const satisfies EndpointMap

export interface CompanyApi {
  get: () => Promise<CompanyProfile>
  update: (patch: CompanyUpdate) => Promise<CompanyProfile>
  uploadImage: (kind: CompanyImage, image: Blob) => Promise<string>
  removeImage: (kind: CompanyImage) => Promise<void>
  createBranch: (input: Omit<Branch, "id">) => Promise<Branch>
  updateBranch: (
    id: string,
    input: Partial<Omit<Branch, "id">>,
  ) => Promise<Branch>
  removeBranch: (id: string) => Promise<void>
}

export function createCompanyApi(client: ApiClient): CompanyApi {
  return {
    get: () => callEndpoint(client, COMPANY_ENDPOINTS.get),
    update: (patch) =>
      callEndpoint(client, COMPANY_ENDPOINTS.update, { body: patch }),
    async uploadImage(kind, image) {
      const form = new FormData()
      form.append("file", image, kind)
      const { url } = await callEndpoint(
        client,
        COMPANY_ENDPOINTS.uploadImage,
        { params: { kind }, body: form },
      )
      return url
    },
    async removeImage(kind) {
      await callEndpoint(client, COMPANY_ENDPOINTS.removeImage, {
        params: { kind },
      })
    },
    createBranch: (input) =>
      callEndpoint(client, COMPANY_ENDPOINTS.createBranch, { body: input }),
    updateBranch: (id, input) =>
      callEndpoint(client, COMPANY_ENDPOINTS.updateBranch, {
        params: { id },
        body: input,
      }),
    async removeBranch(id) {
      await callEndpoint(client, COMPANY_ENDPOINTS.removeBranch, {
        params: { id },
      })
    },
  }
}

export const COMPANY_QUERY_KEYS = {
  profile: ["erp-ui", "company", "profile"],
} as const

/** Найбільший файл зображення компанії. */
export const COMPANY_IMAGE_MAX_BYTES = 1024 * 1024
export const COMPANY_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const
