/**
 * Налаштування компанії (ADR-0014): реквізити бачить кожен її працівник, а зміни й філії однієї компанії
 * другої не торкаються.
 */
import {
  branchSchema,
  COMPANY_ENDPOINTS,
  companyProfileSchema,
} from "@/lib/company"

import {
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
} from "./conformance-http"
import {
  uniqueMark,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import type { ConformancePersonKey } from "./conformance-seed"
import {
  askTeam,
  changeTeam,
  withCleanup,
  type TeamCall,
} from "./conformance-team"

/** Код із правильною контрольною цифрою, якого не має жодне підприємство. */
const TEST_EDRPOU = "12345678"

const south = { company: "south" } as const

async function profileOf(session: ConformanceSession, call?: TeamCall) {
  const reply = await askTeam(session, COMPANY_ENDPOINTS.get, call)
  expectStatus(reply, 200)
  return { reply, profile: companyProfileSchema.parse(reply.body) }
}

export const PROFILE_SCENARIOS = [
  {
    id: "company.profile",
    title:
      "реквізити читає кожен працівник компанії, а зміна однієї компанії другої не торкається",
    norm: "RIGHTS-2.4",
    needs: [COMPANY_ENDPOINTS.get, COMPANY_ENDPOINTS.update],
    async run(session) {
      const person: ConformancePersonKey = "nobody"
      const { profile } = await profileOf(session, { person })
      const change = (body: Record<string, unknown>) =>
        changeTeam(session, COMPANY_ENDPOINTS.update, {
          body: { kind: "legal", edrpou: TEST_EDRPOU, ...body },
        })
      expectFieldError(await change({ legalName: "" }), "legalName", "required")
      const legalName = uniqueMark()
      expectSaved(await change({ legalName }))
      const north = await profileOf(session)
      expectRule(
        north.reply,
        north.profile.legalName === legalName &&
          north.profile.name === profile.name,
        `legalName: «${legalName}», решта полів без змін`,
      )
      const other = await profileOf(session, south)
      expectRule(
        other.reply,
        other.profile.id !== north.profile.id &&
          other.profile.legalName !== legalName,
        "реквізити другої компанії без змін",
      )
    },
  },
  {
    id: "company.branches",
    title: "філії — своєї компанії: в іншій їх не видно й не змінити (404)",
    norm: "RIGHTS-2.4",
    needs: [
      COMPANY_ENDPOINTS.get,
      COMPANY_ENDPOINTS.createBranch,
      COMPANY_ENDPOINTS.updateBranch,
      COMPANY_ENDPOINTS.removeBranch,
    ],
    async run(session) {
      const { createBranch, updateBranch, removeBranch } = COMPANY_ENDPOINTS
      expectFieldError(
        await changeTeam(session, createBranch, { body: { name: "" } }),
        "name",
        "required",
      )
      const created = await changeTeam(session, createBranch, {
        body: { name: uniqueMark() },
      })
      expectSaved(created)
      const { id } = branchSchema.parse(created.body)
      const params = { id }
      const remove = async () => {
        expectStatus(await changeTeam(session, removeBranch, { params }), 204)
      }
      await withCleanup(
        session,
        async () => {
          const body = { name: uniqueMark() }
          expectError(
            await changeTeam(session, updateBranch, {
              ...south,
              params,
              body,
            }),
            "not_found",
          )
          expectError(
            await changeTeam(session, removeBranch, { ...south, params }),
            "not_found",
          )
          expectSaved(await changeTeam(session, updateBranch, { params, body }))
          const { reply, profile } = await profileOf(session)
          expectRule(
            reply,
            profile.branches.some(
              (branch) => branch.id === id && branch.name === body.name,
            ),
            `філію «${body.name}» серед branches`,
          )
        },
        remove,
      )
      const { reply, profile } = await profileOf(session)
      expectRule(
        reply,
        !profile.branches.some((branch) => branch.id === id),
        "видаленої філії немає",
      )
    },
  },
] as const satisfies readonly Scenario[]
