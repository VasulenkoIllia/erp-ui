/**
 * Драйвер проекту, як у посібнику кіта («Перевірка бекенду»): лише готові описи модулів і свій сервер. Сервер —
 * моки кіта за справжнім HTTP із cookie (`server.mjs`), тож пропущених сценаріїв про cookie тут немає.
 */
import { expect, it } from "vitest"

import { usersConformance } from "@/modules/A2-users/conformance"
import { dictionariesConformance } from "@/modules/A6-dictionaries/conformance"
import { contactsConformance } from "@/modules/B1-contacts/conformance"

import { describeConformance } from "./erp-ui/conformance"

const { CONFORMANCE_URL = "", CONFORMANCE_PASSWORD = "" } = process.env

const { notes } = describeConformance({
  baseUrl: CONFORMANCE_URL,
  password: CONFORMANCE_PASSWORD,
  resources: [...contactsConformance, ...dictionariesConformance],
  people: usersConformance,
  // Скринька тестової пошти сервера: токен з останнього запрошення на адресу.
  inviteToken: async (email) => {
    const mailbox = new URL("/test-mail/invite", CONFORMANCE_URL)
    mailbox.searchParams.set("to", email)
    const response = await fetch(mailbox)
    if (!response.ok)
      throw new Error(`Листа на ${email} немає: ${String(response.status)}`)
    return response.text()
  },
})

/** Чого ресурси модулів не мають. Пропуск — не падіння, тож зайвий (драйвер без `inviteToken`) видно лише тут. */
const KNOWN_SKIPS = [
  "lists.range",
  "lists.sort-empty",
  "lists.sums",
  "records.delete",
  "records.permanent",
  "rights.own-change",
  "rights.own-read",
  "rights.own-transfer",
]

it("пропущено лише названі сценарії, інших зауважень немає", () => {
  const names = [...notes]
    .filter((note) => !note.startsWith("Без сесії 404"))
    .map((note) => /^Пропущено ([\w.-]+)/.exec(note)?.[1] ?? note)
  expect([...new Set(names)].sort()).toEqual(KNOWN_SKIPS)
})
