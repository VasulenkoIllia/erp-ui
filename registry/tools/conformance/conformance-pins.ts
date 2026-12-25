/** Закріплення (ADR-0024): особистий порядок списку, межа компанії й права на перегляд. */
import { isPinned } from "@/lib/pins"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

import type { ResourceProbe } from "./conformance-driver"
import {
  expectError,
  expectRule,
  expectStatus,
  listOf,
  recordOf,
} from "./conformance-http"
import {
  query,
  type ResourceBench,
  type ResourceScenario,
  type Where,
} from "./conformance-scenario"
import { withCleanup } from "./conformance-team"

const needs = [RESOURCE_ENDPOINTS.pin, RESOURCE_ENDPOINTS.unpin] as const
const viewer = { person: "viewer" } as const

const missing = ({ pins }: ResourceProbe) =>
  pins ? undefined : "в описі ресурсу немає `pins`"

const unpin = async (bench: ResourceBench, id: string) => {
  expectStatus(await bench.send(RESOURCE_ENDPOINTS.unpin, { id }), 204)
}

export const PIN_SCENARIOS = [
  {
    id: "pins.order",
    title:
      "закріплений запис — угорі списку лише того, хто закріпив; фільтр і `total` закріплення не змінює",
    norm: "ADR-0024",
    needs,
    missing,
    async run(bench) {
      const mark = bench.mark()
      const { textField } = bench.probe
      await bench.created(`${mark} а`)
      const { id } = await bench.created(`${mark} я`)
      const search = query({ q: mark, sort: textField })
      const expectFirst = async (isUp: boolean, where?: Where) => {
        const reply = await bench.list(search, where)
        expectStatus(reply, 200)
        const { data, total } = listOf(reply)
        const row = data.find((item) => item.id === id)
        expectRule(
          reply,
          total === 2 &&
            data[isUp ? 0 : 1]?.id === id &&
            row !== undefined &&
            isPinned(row) === isUp,
          `запис ${id} ${isUp ? "першим із `pinned: true`" : "на своєму місці без `pinned`"}, total 2`,
        )
      }
      await withCleanup(
        bench.session,
        async () => {
          // Повтор після загубленої відповіді нічого не змінює.
          for (const pinned of [true, true, false, false]) {
            const endpoint = pinned
              ? RESOURCE_ENDPOINTS.pin
              : RESOURCE_ENDPOINTS.unpin
            expectStatus(await bench.send(endpoint, { id }), 204)
            await expectFirst(pinned)
            await expectFirst(false, viewer)
          }
        },
        () => unpin(bench, id),
      )
    },
  },
  {
    id: "pins.company",
    title:
      "запису іншої компанії не закріпити й не відкріпити: 404, а без права чи членства — 403",
    norm: "RIGHTS-2.4",
    needs,
    missing,
    async run(bench) {
      const { id } = await bench.created(bench.mark())
      const outsider = await bench.outsider()
      expectStatus(await bench.send(RESOURCE_ENDPOINTS.pin, { id }), 204)
      await withCleanup(
        bench.session,
        async () => {
          for (const endpoint of needs) {
            expectError(
              await bench.send(endpoint, { id, company: "south" }),
              "not_found",
            )
            for (const where of [{ person: "nobody" } as const, outsider])
              expectError(
                await bench.send(endpoint, { id, ...where }),
                "forbidden",
              )
          }
          const seen = await bench.one(id)
          expectStatus(seen, 200)
          expectRule(
            seen,
            isPinned(recordOf(seen)),
            "запис і далі закріплений: відкріплення з іншої компанії не подіяло",
          )
        },
        // Межа закріплень на людину (`PIN_LIMIT`): без цього її вичерпали б самі запуски.
        () => unpin(bench, id),
      )
    },
  },
] as const satisfies readonly ResourceScenario[]
