/**
 * Драйвер перевірки (ADR-0126): що проект каже про свій бекенд. Для бекенду за контрактом кіта досить
 * `baseUrl` і `resources`; решта — для іншого входу чи адрес, яких проект не має.
 */
import type { z } from "zod"

import type { API_ENDPOINTS } from "@/lib/api-endpoints"

import type { ConformancePerson } from "./conformance-seed"

/** «Браузер» однієї людини: `fetch`, що пам'ятає сесію між запитами. */
export type ConformanceFetch = (
  url: string,
  init?: RequestInit,
) => Promise<Response>

type KitEndpoints = typeof API_ENDPOINTS
type AddressIn<Endpoints> = {
  [Key in keyof Endpoints]: Endpoints[Key] extends {
    readonly method: infer Method extends string
    readonly path: infer Path extends string
  }
    ? `${Method} ${Path}`
    : never
}[keyof Endpoints]

/** Група адрес кіта: `webhooks`, `push`, `trash` (ключі `API_ENDPOINTS`). */
export type EndpointGroupName = keyof KitEndpoints
/** Одна адреса кіта, як у довіднику: `POST /me/export`. */
export type EndpointAddress = {
  [Group in EndpointGroupName]: AddressIn<KitEndpoints[Group]>
}[EndpointGroupName]

/** Вхід людини з засіву. */
export type ConformanceLogin = ConformancePerson & { readonly password: string }

/** Опис ресурсу, на якому перевіряються правила списку й запису. */
export interface ResourceProbe {
  /** Сегмент шляху й назва в правах: `contacts`. */
  readonly resource: string
  /** Схема запису з контракту модуля чи проекту: нею перевіряється кожна відповідь. */
  readonly schema: z.ZodType
  /** Тіло `POST` з усіма обов'язковими полями; `text` стає значенням `textField`. */
  readonly create: (text: string) => Record<string, unknown>
  /** Обов'язкове текстове поле, за яким ресурс шукає (`q`), фільтрує й сортує. */
  readonly textField: string
  /** Числове поле: приймає 9, 20 і 100, перевіряє `_gte`, `_lt` і суму. */
  readonly numberField?: string
  /** Поле, що буває порожнім (`null`), і непорожнє значення для нього: порядок порожніх у сортуванні. */
  readonly nullableField?: { readonly name: string; readonly value: unknown }
  /** Поле з `id` відповідального (ADR-0039): під час створення — автор, далі запис передають колезі. */
  readonly responsibleField?: string
  /** Записи не видаляють, `DELETE` немає: значення довідника лише вимикають (ADR-0047). */
  readonly permanent?: boolean
}

/** Опис людей компанії (`GET /users`, модуль A2): повний запис і запис довідника. */
export interface PeopleProbe {
  readonly schema: z.ZodType
  /** Те, що бачить кожен у компанії без `users:read` (ADR-0031). */
  readonly directorySchema: z.ZodObject
}

export interface ConformanceDriver {
  /** Початок адрес API разом із префіксом: `http://localhost:3000/api/v1`. */
  readonly baseUrl: string
  /** Пароль людей із засіву (`conformanceSeed`): зі змінної середовища, а не з коду. */
  readonly password: string
  /** Адреса застосунку (`https://app.example`), коли API на іншому домені чи порту: її шле браузер в `Origin`. */
  readonly appOrigin?: string
  /** Ресурси проекту; готові описи модулів кіта — у `modules/<ID>/conformance.ts`. */
  readonly resources: readonly ResourceProbe[]
  /** Новий «браузер» без сесії. Без нього — cookie в пам'яті (`createCookieFetch`). */
  readonly open?: () => ConformanceFetch
  /** Свій вхід. Без нього — `POST /auth/login` з email і паролем. */
  readonly signIn?: (
    browser: ConformanceFetch,
    login: ConformanceLogin,
  ) => Promise<void>
  /** Люди компанії: опис модуля A2 (`usersConformance`). Без нього список людей не перевірено. */
  readonly people?: PeopleProbe
  /** Свій спосіб підтвердити, що це та сама людина (ADR-0010). Без нього — `POST /auth/reauth` з паролем. */
  readonly reauth?: (
    browser: ConformanceFetch,
    login: ConformanceLogin,
  ) => Promise<void>
  /**
   * Токен (`?token=…`) з останнього листа із запрошенням на цю адресу: зі скриньки тестової пошти. Без нього
   * прийняття запрошення й вилучення з компанії не перевірено.
   */
  readonly inviteToken?: (email: string) => Promise<string>
  /** Групи (`push`) й адреси (`POST /me/export`), яких проект не має: їх не перевірено, у підсумку названо. */
  readonly without?: readonly (EndpointGroupName | EndpointAddress)[]
  /** Сценарії, які цей бекенд свідомо не виконує: `id` → причина. Причину видно у звіті. */
  readonly skip?: Readonly<Record<string, string>>
}

/** Cookie з рядка `Set-Cookie`. */
export interface ParsedCookie {
  readonly name: string
  readonly value: string
  /** Атрибути малими літерами: `httponly`, `samesite=lax`. */
  readonly attributes: readonly string[]
}

function parseCookie(line: string): ParsedCookie | null {
  const [pair = "", ...attributes] = line.split(";").map((part) => part.trim())
  const separator = pair.indexOf("=")
  if (separator < 1) return null
  return {
    name: pair.slice(0, separator),
    value: pair.slice(separator + 1),
    attributes: attributes.map((attribute) => attribute.toLowerCase()),
  }
}

/** Cookie, яку сервер прибирає: порожня, з `Max-Age=0` чи минулим `Expires`. */
function isExpired({ value, attributes }: ParsedCookie): boolean {
  if (!value) return true
  return attributes.some((attribute) => {
    const [name, ...rest] = attribute.split("=")
    const text = rest.join("=")
    if (name === "max-age") return Number(text) <= 0
    return name === "expires" && Date.parse(text) <= Date.now()
  })
}

/** Cookie одного браузера: чинні, останнє значення на назву. */
export class CookieJar {
  private readonly cookies = new Map<string, ParsedCookie>()

  store(lines: readonly string[]): void {
    for (const line of lines) {
      const cookie = parseCookie(line)
      if (!cookie) continue
      if (isExpired(cookie)) this.cookies.delete(cookie.name)
      else this.cookies.set(cookie.name, cookie)
    }
  }

  all(): ParsedCookie[] {
    return [...this.cookies.values()]
  }
}

/** Заголовок `Cookie`; без cookie — порожній рядок. */
export const cookieHeader = (cookies: readonly ParsedCookie[]): string =>
  cookies.map(({ name, value }) => `${name}=${value}`).join("; ")

/** Заголовки, якими браузер каже серверу, звідки запит (ADR-0113). */
export const siteHeaders = (url: string, appOrigin: string) => ({
  Origin: appOrigin,
  "Sec-Fetch-Site":
    new URL(url).origin === appOrigin ? "same-origin" : "same-site",
})

/**
 * `fetch` для Node, що тримає cookie, як браузер, і каже серверу, що запит — зі свого застосунку.
 * `appOrigin` — адреса застосунку: інша за адресу API, коли вони на різних доменах чи портах.
 */
export function createCookieFetch(appOrigin: string): ConformanceFetch {
  const jar = new CookieJar()
  return async (url, init = {}) => {
    const headers = new Headers(siteHeaders(url, appOrigin))
    const cookie = cookieHeader(jar.all())
    if (cookie) headers.set("Cookie", cookie)
    new Headers(init.headers).forEach((value, name) => {
      headers.set(name, value)
    })
    const response = await fetch(url, { ...init, headers })
    jar.store(response.headers.getSetCookie())
    return response
  }
}
