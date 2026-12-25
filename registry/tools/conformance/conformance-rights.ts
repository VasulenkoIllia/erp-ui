/**
 * Права на самому записі (ADR-0037, ADR-0038, ADR-0039): «Свої» замість «Усіх», позначка `deniedActions`,
 * відповідальний і передача запису колезі.
 */
import { denialsOf } from "./conformance-graph"
import {
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectStatus,
  listOf,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  cannotChange,
  query,
  type ResourceBench,
  type ResourceScenario,
} from "./conformance-scenario"
import {
  personId,
  ROLE_ADDRESSES,
  rolesOf,
  withColleague,
} from "./conformance-team"

const colleague = { person: "colleague" } as const
/** Версія, якої в запису не було: відмова через право приходить раніше за 409. */
const WRONG_VERSION = -1

/**
 * Дії ресурсу, для яких каталог прав дає вибір «Свої / Усі»; без `needed` правило до ресурсу не
 * застосовується: бекенд може не мати «своїх» записів узагалі.
 */
export async function ownActions(
  { session, probe }: ResourceBench,
  needed: string,
): Promise<ReadonlySet<string>> {
  const { resources } = await rolesOf(session)
  const actions = resources.find(({ id }) => id === probe.resource)?.actions
  const own = new Set(
    actions?.filter((action) => action.own).map((action) => action.id),
  )
  if (!own.has(needed))
    throw new ConformanceSkip(
      `каталог прав не дає вибору «Свої / Усі» для дії ${needed}`,
    )
  return own
}

/**
 * Право саме на цю дію (ADR-0057): «Колега» з рештою прав ресурсу отримує відмову, а з ним самим — виконує. Сервер,
 * що замість права на дію дивиться на `update` чи відмовляє всім, інакше виглядав би правильним. `also` — права,
 * потрібні дії поза ресурсом: на документ, який вона створює.
 */
export async function withActionRight(
  { session, probe }: ResourceBench,
  action: string,
  attempt: (isAllowed: boolean) => Promise<void>,
  also: readonly string[] = [],
): Promise<void> {
  const { resource } = probe
  const { resources, reply } = await rolesOf(session)
  const actions = resources.find(({ id }) => id === resource)?.actions ?? []
  expectRule(
    reply,
    actions.some(({ id }) => id === action),
    `право ${resource}:${action} у каталозі прав`,
  )
  const others = actions.filter(({ id }) => id !== action)
  await withColleague(
    session,
    [...others.map(({ id }) => `${resource}:${id}`), ...also],
    () => attempt(false),
  )
  const own = new Set(["read", "create", action])
  await withColleague(
    session,
    [...[...own].map((id) => `${resource}:${id}`), ...also],
    () => attempt(true),
  )
}

/** Позначка на записі — та сама в рядку списку й у картці. */
async function expectMarks(
  bench: ResourceBench,
  { id, text }: { id: string; text: string },
  check: (reply: Reply, record: AnyRecord | undefined) => void,
): Promise<void> {
  const list = await bench.list(query({ q: text }), colleague)
  expectStatus(list, 200)
  check(
    list,
    listOf(list).data.find((row) => row.id === id),
  )
  const card = await bench.one(id, colleague)
  expectStatus(card, 200)
  check(card, recordOf(card))
}

export const RIGHT_SCENARIOS = [
  {
    id: "rights.own-read",
    title:
      "перегляд лише «своїх»: чужого запису немає ні в списку, ні за адресою (404), і змінити його не можна",
    norm: "RIGHTS-11.3",
    needs: ROLE_ADDRESSES,
    async run(bench) {
      await ownActions(bench, "read")
      const { resource } = bench.probe
      const { permanent, unchangeable } = bench.probe
      const rights = [
        "read:own",
        "create",
        ...(unchangeable ? [] : ["update"]),
        ...(permanent ? [] : ["delete"]),
      ]
      await withColleague(
        bench.session,
        rights.map((right) => `${resource}:${right}`),
        async () => {
          const text = bench.mark()
          const { id, version } = await bench.created(text)
          const own = await bench.created(text, {}, colleague)
          const list = await bench.list(query({ q: text }), colleague)
          expectStatus(list, 200)
          expectRule(
            list,
            listOf(list).total === 1 && listOf(list).data[0]?.id === own.id,
            `лише свій запис ${own.id}`,
          )
          const picked = await bench.list(query({ id }), colleague)
          expectStatus(picked, 200)
          expectRule(
            picked,
            listOf(picked).total === 0,
            "порожню добірку за `id` чужого запису",
          )
          expectStatus(await bench.one(own.id, colleague), 200)
          expectError(await bench.one(id, colleague), "not_found")
          // Стара версія дала б 409 із чужим записом у `current`.
          for (const known of unchangeable ? [] : [version, WRONG_VERSION])
            expectError(
              await bench.update(id, { version: known }, colleague),
              "not_found",
            )
          if (!permanent)
            expectError(await bench.remove(id, colleague), "not_found")
        },
      )
    },
  },
  {
    id: "rights.own-change",
    title:
      "зміна лише «своїх»: чужий запис видно з позначкою `deniedActions`, а дія — 403 раніше за 409 і 422",
    norm: "RIGHTS-11.4",
    needs: ROLE_ADDRESSES,
    missing: cannotChange,
    async run(bench) {
      const own = await ownActions(bench, "update")
      const { probe } = bench
      const canDelete = own.has("delete") && !probe.permanent
      const actions = canDelete ? ["update", "delete"] : ["update"]
      await withColleague(
        bench.session,
        ["read", "create", ...actions.map((action) => `${action}:own`)].map(
          (right) => `${probe.resource}:${right}`,
        ),
        async () => {
          const text = bench.mark()
          const { id } = await bench.created(text)
          await expectMarks(bench, { id, text }, (reply, record) => {
            for (const action of actions)
              expectRule(
                reply,
                denialsOf(record)[action] === "own",
                `deniedActions.${action} = "own" на чужому записі ${id}`,
              )
          })
          const change = { [probe.textField]: "", version: WRONG_VERSION }
          expectError(await bench.update(id, change, colleague), "forbidden")
          if (canDelete)
            expectError(await bench.remove(id, colleague), "forbidden")
          expectStatus(await bench.one(id), 200)
          const mine = bench.mark()
          const saved = await bench.created(mine, {}, colleague)
          await expectMarks(
            bench,
            { id: saved.id, text: mine },
            (reply, row) => {
              expectRule(
                reply,
                actions.every((action) => denialsOf(row)[action] === undefined),
                `свій запис ${saved.id} без заборон`,
              )
            },
          )
          const changed = await bench.update(
            saved.id,
            {
              ...(await bench.change(bench.mark())),
              version: saved.version,
            },
            colleague,
          )
          expectStatus(changed, 200)
          if (canDelete)
            expectStatus(await bench.remove(saved.id, colleague), 204)
        },
      )
    },
  },
  {
    id: "rights.own-transfer",
    title:
      "відповідальний — автор; передати можна лише тому, хто бачить ресурс, і тоді запис уже не свій",
    norm: "RIGHTS-11.5",
    needs: ROLE_ADDRESSES,
    missing: (probe) =>
      probe.responsibleField
        ? cannotChange(probe)
        : "в описі ресурсу немає `responsibleField`",
    async run(bench) {
      const { resource, responsibleField = "" } = bench.probe
      await ownActions(bench, "read")
      const { session } = bench
      const author = await personId(session, "colleague")
      const rights = ["read:own", "create", "update"]
      await withColleague(
        session,
        rights.map((right) => `${resource}:${right}`),
        async () => {
          const created = await bench.create(
            await bench.body(bench.mark()),
            colleague,
          )
          expectStatus(created, 201)
          const { id, version, [responsibleField]: holder } = recordOf(created)
          expectRule(
            created,
            holder === author,
            `${responsibleField}: "${author}" — автор запису`,
          )
          // Людина іншої компанії й людина без права на ресурс.
          for (const key of ["stranger", "nobody"] as const)
            expectFieldError(
              await bench.update(
                id,
                { [responsibleField]: await personId(session, key), version },
                colleague,
              ),
              responsibleField,
              "invalid",
            )
          const next = await personId(session, "manager")
          const given = await bench.update(
            id,
            { [responsibleField]: next, version },
            colleague,
          )
          expectStatus(given, 200)
          expectError(await bench.one(id, colleague), "not_found")
          const seen = await bench.one(id)
          expectStatus(seen, 200)
          expectRule(
            seen,
            recordOf(seen)[responsibleField] === next,
            `${responsibleField}: "${next}" після передачі`,
          )
        },
      )
    },
  },
  {
    id: "rights.server-marks",
    title:
      "`deniedActions` ставить сервер: із тіла запиту позначка не береться",
    norm: "RIGHTS-11.1",
    async run(bench) {
      const forged = { deniedActions: { update: "own", delete: "own" } }
      const text = bench.mark()
      const created = await bench.create(await bench.body(text, forged))
      // Відхилити зайве поле цілком сервер теж може (ADR-0112).
      const isRefused = created.status === 422
      if (!isRefused) expectStatus(created, 201)
      const record = isRefused ? await bench.created(text) : recordOf(created)
      if (!bench.probe.unchangeable) await bench.changedDespite(record, forged)
      const seen = await bench.one(record.id)
      expectStatus(seen, 200)
      // Свої позначки сервер ставити може: чернетку документа, скажімо, ще не можна провести.
      expectRule(
        seen,
        !Object.values(denialsOf(recordOf(seen))).includes("own"),
        "запис без позначки «own» для «Власника»",
      )
    },
  },
] as const satisfies readonly ResourceScenario[]
