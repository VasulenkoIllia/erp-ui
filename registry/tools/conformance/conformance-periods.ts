/**
 * Закритий період (ADR-0069, ADR-0112): дата закриття, винятки й облікові документи в ньому. Сценарії закривають
 * дуже давню дату й повертають попередню: решти документів компанії це не зачіпає.
 */
import { addDays, todayIn } from "@/lib/dates"
import {
  PERIOD_LOCK_ENDPOINTS,
  PERIOD_LOCK_EXCEPTION_MAX_DAYS,
  periodLockExceptionSchema,
  periodLockSchema,
  type PeriodLock,
  type PeriodLockException,
} from "@/lib/period-lock"

import { REASON } from "./conformance-graph"
import {
  ConformanceFailure,
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
} from "./conformance-http"
import {
  query,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import { absentAddresses } from "./conformance-session"
import { askTeam, personId, withCleanup } from "./conformance-team"

/** Дата, яку закривають лише сценарії: побачена на початку — слід запуску, що обірвався посередині. */
export const LOCKED_THROUGH = "2000-06-30"
const DAY_MS = 86_400_000
const EXCEPTIONS_PAGE = 100
const needs = Object.values(PERIOD_LOCK_ENDPOINTS)

export async function lockNow(
  session: ConformanceSession,
  company?: "south",
): Promise<PeriodLock> {
  const reply = await askTeam(session, PERIOD_LOCK_ENDPOINTS.one, {
    ...(company ? { company } : {}),
  })
  expectStatus(reply, 200)
  return periodLockSchema.parse(reply.body)
}

const changeLock = (
  session: ConformanceSession,
  body: Readonly<Record<string, unknown>>,
  person?: "viewer",
) =>
  askTeam(session, PERIOD_LOCK_ENDPOINTS.update, {
    ...(person ? { person } : {}),
    body,
  })

/** Дату закриття повернено: `LOCKED_THROUGH` — не дата компанії, тож замість неї період відкрито. */
async function restoreLock(
  session: ConformanceSession,
  { lockedThrough }: Pick<PeriodLock, "lockedThrough">,
): Promise<void> {
  const wanted = lockedThrough === LOCKED_THROUGH ? null : lockedThrough
  const { version, lockedThrough: current } = await lockNow(session)
  if (current === wanted) return
  expectSaved(
    await changeLock(session, {
      version,
      lockedThrough: wanted,
      reason: REASON,
    }),
  )
}

/**
 * Дата, яку лишив обірваний запуск: без цього документи давніх років (номери за роками, курс, якого немає) падали б
 * на правильному сервері, і так щозапуску. Сервер без закритого періоду назве свій сценарій, а не цей крок.
 */
export async function unlockLeftover(
  session: ConformanceSession,
): Promise<void> {
  if (absentAddresses(session.driver, needs)) return
  let isLeft = false
  try {
    const lock = await lockNow(session)
    isLeft = lock.lockedThrough === LOCKED_THROUGH
    if (isLeft) await restoreLock(session, lock)
  } catch (error) {
    if (!(error instanceof ConformanceFailure)) throw error
    if (isLeft)
      session.notes.add(
        `Дату закриття ${LOCKED_THROUGH} від обірваного запуску зняти не вдалося, відкрийте період: ${error.message}`,
      )
  }
}

/** Період по `LOCKED_THROUGH` закрито на час сценарію; далі — та дата, що була. */
export async function whileLocked(
  session: ConformanceSession,
  run: (lock: PeriodLock) => Promise<void>,
): Promise<void> {
  const before = await lockNow(session)
  // Разом із прибиранням: сервер міг закрити період і відповісти не так.
  await withCleanup(
    session,
    async () => {
      const reply = await changeLock(session, {
        version: before.version,
        lockedThrough: LOCKED_THROUGH,
        reason: REASON,
      })
      expectSaved(reply)
      await run(periodLockSchema.parse(reply.body))
    },
    () => restoreLock(session, before),
  )
}

/** Чинні винятки людини прибрано: лишитись могли від запуску, що впав посеред сценарію. */
async function withoutExceptions(
  session: ConformanceSession,
  userId: string,
): Promise<void> {
  const reply = await askTeam(session, PERIOD_LOCK_ENDPOINTS.exceptions, {
    query: query({ perPage: EXCEPTIONS_PAGE }),
  })
  expectStatus(reply, 200)
  const { data } = reply.body as { data: PeriodLockException[] }
  for (const exception of data)
    if (exception.userId === userId) await removeException(session, exception)
}

const removeException = async (
  session: ConformanceSession,
  { id }: Pick<PeriodLockException, "id">,
) => {
  const params = { id }
  expectStatus(
    await askTeam(session, PERIOD_LOCK_ENDPOINTS.removeException, { params }),
    204,
  )
}

/** Виняток «Колеги» на час перевірки. */
export async function whileExcepted(
  session: ConformanceSession,
  run: () => Promise<void>,
): Promise<void> {
  const userId = await personId(session, "colleague")
  await withoutExceptions(session, userId)
  const reply = await askTeam(session, PERIOD_LOCK_ENDPOINTS.addException, {
    body: { userId, until: inHours(24), reason: REASON },
  })
  expectSaved(reply)
  const exception = periodLockExceptionSchema.parse(reply.body)
  await withCleanup(session, run, () => removeException(session, exception))
}

const inHours = (hours: number) =>
  new Date(Date.now() + (hours * DAY_MS) / 24).toISOString()

/** Правила нового винятку: кому, до коли й чому; хибні — 422, другий тій самій людині — теж. */
async function expectExceptionRules(
  session: ConformanceSession,
  userId: string,
  strangerId: string,
): Promise<void> {
  const valid = { userId, until: inHours(24), reason: REASON }
  const grant = (changes: Partial<typeof valid>, person?: "viewer") =>
    askTeam(session, PERIOD_LOCK_ENDPOINTS.addException, {
      ...(person ? { person } : {}),
      body: { ...valid, ...changes },
    })
  expectError(await grant({ userId: "" }, "viewer"), "forbidden")
  for (const [changes, field, code] of [
    [{ userId: "" }, "userId", "required"],
    [{ userId: strangerId }, "userId", "not_found"],
    [{ until: "2030-01-01" }, "until", "invalid"],
    [{ until: inHours(-1) }, "until", "past"],
    [
      { until: inHours(24 * (PERIOD_LOCK_EXCEPTION_MAX_DAYS + 3)) },
      "until",
      "too_far",
    ],
    [{ reason: " " }, "reason", "required"],
  ] as const)
    expectFieldError(await grant(changes), field, code)
  const granted = await grant({})
  expectSaved(granted)
  const { id } = periodLockExceptionSchema.parse(granted.body)
  expectFieldError(await grant({}), "userId", "duplicate")
  const inSouth = await askTeam(session, PERIOD_LOCK_ENDPOINTS.exceptions, {
    company: "south",
    query: query({ perPage: EXCEPTIONS_PAGE }),
  })
  expectStatus(inSouth, 200)
  const { data } = inSouth.body as { data: PeriodLockException[] }
  expectRule(
    inSouth,
    !data.some((exception) => exception.id === id),
    `жодного винятку ${id} в іншій компанії`,
  )
  expectError(
    await askTeam(session, PERIOD_LOCK_ENDPOINTS.removeException, {
      params: { id },
      company: "south",
    }),
    "not_found",
  )
}

export const PERIOD_SCENARIOS = [
  {
    id: "period.lock",
    title:
      "закрити можна лише минуле; відкрити назад — з причиною; версія й право — як у запису",
    norm: "ADR-0069",
    needs,
    async run(session) {
      const today = todayIn("UTC")
      const before = await lockNow(session)
      const { version: known } = before
      expectError(
        await changeLock(session, { version: known + 1 }, "viewer"),
        "forbidden",
      )
      // Прийняту з вади дату повертаємо: інакше решта документів компанії лишились би закритими.
      await withCleanup(
        session,
        async () => {
          // Завтра — майбутнє в будь-якому поясі компанії, крім крайніх: беремо два дні.
          expectFieldError(
            await changeLock(session, {
              version: known,
              lockedThrough: addDays(today, 2),
            }),
            "lockedThrough",
            "future",
          )
        },
        () => restoreLock(session, before),
      )
      await whileLocked(session, async ({ version, lockedThrough }) => {
        const seen = await askTeam(session, PERIOD_LOCK_ENDPOINTS.one, {
          person: "nobody",
        })
        expectStatus(seen, 200)
        expectRule(
          seen,
          periodLockSchema.parse(seen.body).lockedThrough === LOCKED_THROUGH &&
            lockedThrough === LOCKED_THROUGH,
          `lockedThrough "${LOCKED_THROUGH}": дату бачить кожен у компанії`,
        )
        expectError(
          await changeLock(session, {
            version: version + 1,
            lockedThrough: LOCKED_THROUGH,
          }),
          "conflict",
        )
        for (const earlier of [addDays(LOCKED_THROUGH, -1), null])
          expectFieldError(
            await changeLock(session, { version, lockedThrough: earlier }),
            "reason",
            "required",
          )
      })
    },
  },
  {
    id: "period.exceptions",
    title:
      "виняток — людині компанії, до тижня, з причиною й один; без права — 403",
    norm: "ADR-0069",
    needs,
    async run(session) {
      const userId = await personId(session, "manager")
      const strangerId = await personId(session, "stranger")
      // Виняток, який сервер мав відхилити, відкрив би закритий період і після перевірки.
      const clean = async () => {
        for (const id of [userId, strangerId])
          await withoutExceptions(session, id)
      }
      await clean()
      expectError(
        await askTeam(session, PERIOD_LOCK_ENDPOINTS.exceptions, {
          person: "viewer",
        }),
        "forbidden",
      )
      await withCleanup(
        session,
        () => expectExceptionRules(session, userId, strangerId),
        clean,
      )
    },
  },
] as const satisfies readonly Scenario[]
