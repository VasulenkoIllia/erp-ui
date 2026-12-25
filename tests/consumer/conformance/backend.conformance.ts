/**
 * Драйвер проекту, як у посібнику кіта («Перевірка бекенду»): лише готові описи модулів і свій сервер. Сервер —
 * моки кіта за справжнім HTTP із cookie (`server.mjs`), тож пропущених сценаріїв про cookie тут немає.
 */
import { expect, it } from "vitest"

import { ratesConformance } from "@/modules/A1-company/conformance"
import { usersConformance } from "@/modules/A2-users/conformance"
import { dictionariesConformance } from "@/modules/A6-dictionaries/conformance"
import {
  contactProbe,
  organizationProbe,
  segmentProbe,
} from "@/modules/B1-contacts/conformance"
import { dealsConformance } from "@/modules/B2-deals/conformance"
import { salesConformance } from "@/modules/B3-sales/conformance"
import { tasksConformance } from "@/modules/I1-tasks/conformance"
import { invoiceProbeFor } from "@/modules/K2-invoices/conformance"
import { invoiceCardSchemaFor } from "@/modules/K2-invoices/contract"
import { paymentsConformance } from "@/modules/K4-payments/conformance"

import { describeConformance } from "./erp-ui/conformance"
import { messageTemplateProbe } from "./erp-ui/conformance-messages"

const { CONFORMANCE_URL = "", CONFORMANCE_PASSWORD = "" } = process.env

const clients = organizationProbe
const invoices = invoiceProbeFor(clients)

const session = describeConformance({
  baseUrl: CONFORMANCE_URL,
  password: CONFORMANCE_PASSWORD,
  resources: [
    // Стрічка запису — на картці контакта (модуль N1).
    { ...contactProbe, timeline: true },
    organizationProbe,
    segmentProbe,
    messageTemplateProbe,
    ...dictionariesConformance,
    ...tasksConformance,
    ...dealsConformance({ clients }),
    ...salesConformance({ clients, invoiceCard: invoiceCardSchemaFor() }),
    invoices,
    ...paymentsConformance({ invoices }),
  ],
  rates: ratesConformance,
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
  // Поштовий сервер відмовив: повідомлення стрічки стає «Не надіслано».
  failMessage: async (message) => {
    const response = await fetch(
      new URL("/test-mail/bounce", CONFORMANCE_URL),
      { method: "POST", body: JSON.stringify(message) },
    )
    if (!response.ok)
      throw new Error(`Відмову не записано: ${String(response.status)}`)
  },
})

/** У модулях кіта немає ресурсу, що має й відповідального, і масові дії: на своєму ресурсі це перевіряє демо. */
const KNOWN_SKIPS = ["bulk.own"]

it("кожен сценарій, крім названих, пройшов хоч на одному ресурсі, інших зауважень немає", () => {
  // Пропуск — не падіння: драйвер без `inviteToken` чи `rates` видно лише тут.
  expect(session.unchecked()).toEqual(KNOWN_SKIPS)
  expect(
    [...session.notes].filter((note) => !note.startsWith("Без сесії 404")),
  ).toEqual([])
})
