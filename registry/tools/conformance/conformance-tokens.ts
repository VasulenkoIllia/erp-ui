/**
 * Токени API (ADR-0012, ADR-0036, ADR-0127): кому сервер дає токен і на що та що відкриває запит із ним. Інша програма
 * приходить із заголовком `Authorization: Bearer` без cookie й без заголовків браузера, тож перевірка чужого сайту її не
 * стосується. Токен відкриває лише записи, на які має право, і лише доки це право має його власник.
 */
import { ACCOUNT_ENDPOINTS, type ApiTokens } from "@/lib/account"
import { FIELD_ERROR_CODES } from "@/lib/api-errors"
import { AUTH_ENDPOINTS, type Me } from "@/lib/auth-core"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"
import { SERVICE_RESOURCES } from "@/lib/roles"
import { SECURITY_ENDPOINTS } from "@/lib/security-policy"

import { adminCalls, expectAllForbidden } from "./conformance-admin"
import {
  ConformanceFailure,
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
} from "./conformance-http"
import { expectNoSecret } from "./conformance-integrations"
import {
  changesBy,
  createBy,
  createToken,
  expectRefused,
  readableByToken,
  readOne,
  revokeToken,
  scopesOf,
  TOKEN_ADDRESSES,
  tokenBody,
  tokensOf,
  withToken,
  type CreatedToken,
} from "./conformance-program"
import { uniqueMark, type Scenario } from "./conformance-scenario"
import {
  askTeam,
  changeTeam,
  missingReauth,
  personId,
  restoreAccess,
  ROLE_ADDRESSES,
  seededRole,
  setRoles,
  withCleanup,
  withColleague,
} from "./conformance-team"

const { apiTokens, createApiToken, revokeApiToken } = ACCOUNT_ENDPOINTS
const south = { company: "south" } as const
const viewer = { person: "viewer" } as const

export const TOKEN_SCENARIOS = [
  {
    id: "tokens.scopes",
    title:
      "прав на людей і налаштування та прав понад свої в компанії запиту токен не має: їх немає в переліку, а запит на чужі — 422",
    norm: "RIGHTS-13.1",
    needs: TOKEN_ADDRESSES,
    async run(session) {
      const scopes = await scopesOf(session)
      const [serviceScope] = scopes.filter(({ id }) =>
        SERVICE_RESOURCES.has(id.split(":")[0] ?? ""),
      )
      if (serviceScope)
        throw new ConformanceFailure(
          `GET /me/api-tokens: у переліку прав токена «${serviceScope.id}», а до людей і налаштувань токен не ходить`,
        )
      const profile = await askTeam(session, AUTH_ENDPOINTS.me, viewer)
      expectStatus(profile, 200)
      const own = new Set((profile.body as Me).permissions)
      const beyond = scopes.find(({ id }) => !own.has(id))
      if (!beyond)
        throw new ConformanceSkip(
          "прав для токенів, яких немає в «Глядача», сервер не має",
        )
      // У «Південь» «Глядач» може все: перелік за типовою компанією чи за всіма разом видасть зайве.
      const limited = await tokensOf(session, viewer)
      expectRule(
        limited.reply,
        limited.scopes.every(({ id }) => own.has(id)) &&
          (limited.scopes.length > 0 || !scopes.some(({ id }) => own.has(id))),
        "у переліку «Глядача» права, які він має в цій компанії, і лише вони",
      )
      const reply = await createToken(session, beyond.id, viewer)
      const { invalid } = FIELD_ERROR_CODES
      await expectRefused(
        session,
        reply,
        () => {
          expectFieldError(reply, "scopes", invalid)
        },
        viewer,
      )
    },
  },
  {
    id: "tokens.company",
    title:
      "токен API — свій і своєї компанії: іншій людині й іншій компанії його не видно й не відкликати",
    norm: "RIGHTS-13.2",
    needs: TOKEN_ADDRESSES,
    async run(session) {
      const [scope = { id: "" }] = await scopesOf(session)
      const { companyId } = await session.as("owner")
      const outsider = {
        person: "stranger",
        companyId: companyId("north"),
      } as const
      const refused = await createToken(session, scope.id, outsider)
      await expectRefused(
        session,
        refused,
        () => {
          expectError(refused, "forbidden")
        },
        outsider,
      )
      const reply = await createToken(session, scope.id)
      expectSaved(reply)
      const { token, item } = reply.body as CreatedToken
      const isListed = ({ tokens }: ApiTokens) =>
        tokens.some(({ id }) => id === item.id)
      await withCleanup(
        session,
        async () => {
          const own = await tokensOf(session)
          expectRule(own.reply, isListed(own), `токен ${item.id} у списку`)
          expectNoSecret(own.reply, token)
          for (const [call, whose] of [
            [south, "в іншій компанії"],
            [viewer, "в іншої людини"],
          ] as const) {
            const other = await tokensOf(session, call)
            expectRule(
              other.reply,
              !isListed(other),
              `жодного токена ${item.id} ${whose}`,
            )
            expectError(
              await askTeam(session, revokeApiToken, {
                ...call,
                params: { id: item.id },
              }),
              "not_found",
            )
          }
        },
        () => revokeToken(session, item.id),
      )
    },
  },
  {
    id: "tokens.reauth",
    title: "новий токен API — лише з паролем ще раз: 403 `reauth_required`",
    norm: "RIGHTS-4.3",
    needs: TOKEN_ADDRESSES,
    missing: missingReauth,
    async run(session) {
      const [scope = { id: "" }] = await scopesOf(session)
      // Новий вхід: пароля в цій сесії ще не вводили.
      const actor = await session.signIn("owner")
      const reply = await askTeam(session, createApiToken, {
        actor,
        body: tokenBody(scope.id),
      })
      await expectRefused(session, reply, () => {
        expectError(reply, "reauth_required")
      })
    },
  },
  {
    id: "tokens.request",
    title:
      "токен API відкриває лише записи за своїми правами і лише у своїй компанії; решта — 403, хоч власник може все; відкликаний — 401",
    norm: "RIGHTS-13.3",
    needs: TOKEN_ADDRESSES,
    async run(session) {
      const { bench, scope } = await readableByToken(session)
      const { resource } = bench.probe
      const { companyId } = await session.as("owner")
      const own = await bench.created(bench.mark())
      const foreign = await bench.created(
        bench.mark(),
        {},
        { company: "south" },
      )
      const create = `${resource}:create`
      // Записати можна з правом на це й без заголовка `Origin`: браузера тут немає.
      if ((await scopesOf(session)).some(({ id }) => id === create))
        await withToken(session, create, {}, async (client) => {
          expectStatus(await createBy(client, bench), 201)
        })
      else
        session.notes.add(
          `tokens.request: права \`${create}\` токен не отримує, тож запису без \`Origin\` не перевірено`,
        )
      const program = await withToken(session, scope, {}, async (client) => {
        expectStatus(await readOne(client, bench, own.id), 200)
        expectError(await readOne(client, bench, foreign.id), "not_found")
        // «Власник» працює і в «Південь», а токен — лише там, де його створено.
        expectError(
          await readOne(client, bench, foreign.id, {
            companyId: companyId("south"),
          }),
          "forbidden",
        )
        expectError(await createBy(client, bench), "forbidden")
        for (const reply of await changesBy(client, bench, own.id))
          expectError(reply, "forbidden")
        const { people } = session.driver
        await expectAllForbidden(
          [
            ...adminCalls(session, () => true),
            [AUTH_ENDPOINTS.me, {}],
            [apiTokens, {}],
            [createApiToken, { body: {} }],
            ...(people
              ? [
                  [
                    RESOURCE_ENDPOINTS.list,
                    { params: { resource: "users" }, record: people.schema },
                  ] as const,
                ]
              : []),
          ],
          client,
          companyId("north"),
          "Токен «Власника» на перегляд записів",
        )
      })
      expectError(await readOne(program, bench, own.id), "unauthenticated")
    },
  },
  {
    id: "tokens.cookie",
    title:
      "поруч із токеном API cookie не читається: відкликаний токен у сесії «Власника» — 401, а не права сесії",
    norm: "RIGHTS-13.3",
    needs: TOKEN_ADDRESSES,
    async run(session) {
      const { bench, scope } = await readableByToken(session)
      const { id } = await bench.created(bench.mark())
      const reply = await createToken(session, scope)
      expectSaved(reply)
      const { token, item } = reply.body as CreatedToken
      await revokeToken(session, item.id)
      const { client } = await session.signIn("owner")
      const headers = { Authorization: `Bearer ${token}` }
      expectError(
        await readOne(client, bench, id, { headers }),
        "unauthenticated",
      )
    },
  },
  {
    id: "tokens.owner",
    title:
      "токен не може більше за свого власника зараз: право забрано — 403, людину заблоковано — 401",
    norm: "RIGHTS-13.4",
    needs: [
      ...TOKEN_ADDRESSES,
      ...ROLE_ADDRESSES,
      SECURITY_ENDPOINTS.userAccess,
      SECURITY_ENDPOINTS.blockUser,
      SECURITY_ENDPOINTS.unblockUser,
    ],
    async run(session) {
      const { bench, scope } = await readableByToken(session)
      const { id } = await bench.created(bench.mark())
      const colleague = await personId(session, "colleague")
      const empty = await seededRole(session, "empty")
      const assign = async (role: string) => {
        expectStatus(await setRoles(session, colleague, [role]), 204)
      }
      const call = { person: "colleague" } as const
      await withColleague(session, [scope], async (role) => {
        await withToken(
          session,
          scope,
          call,
          async (program) => {
            expectStatus(await readOne(program, bench, id), 200)
            await assign(empty.id)
            expectError(await readOne(program, bench, id), "forbidden")
            await assign(role.id)
            await withCleanup(
              session,
              async () => {
                expectStatus(
                  await changeTeam(session, SECURITY_ENDPOINTS.blockUser, {
                    params: { id: colleague },
                    body: { reason: uniqueMark() },
                  }),
                  204,
                )
                expectError(
                  await readOne(program, bench, id),
                  "unauthenticated",
                )
              },
              () => restoreAccess(session, "colleague", colleague),
            )
          },
          true,
        )
      })
    },
  },
] as const satisfies readonly Scenario[]
