/**
 * Перевірка бекенду в тестовому проекті (ADR-0126): набір, який проект отримав з реєстру, іде так, як радить
 * посібник, — окремою командою Vitest, драйвер на готових описах модулів, сервер за HTTP. Сервер — моки кіта з
 * того самого проекту (`tests/consumer/conformance/server.mjs`).
 *
 * Дані моків — ті самі, що в самоперевірці кіта (`FIXTURES` з `apps/demo/src/kit`): шляхи реєстру стають шляхами
 * проекту, файли лежать поруч під тими самими назвами.
 */
import { spawn } from "node:child_process"
import { cpSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

/** Дані самоперевірки кіта, які беруть одне одного як сусідів. */
export const FIXTURES_DIR = "apps/demo/src/kit"
export const FIXTURES = [
  "conformance.fixtures.ts",
  "conformance-modules.fixtures.ts",
]
const SERVER_START_TIMEOUT_MS = 60_000
/** Моки, яких немає ні в пакунку `mocks`, ні в модулях, а дані самоперевірки їх беруть. */
export const CONFORMANCE_MOCK_ITEMS = [
  "lib/mock-message-templates",
  "lib/mock-views",
]

/** Шляхи реєстру → шляхи проекту, як їх переписує CLI shadcn. */
const PROJECT_PATHS = [
  ["@/registry/tools/conformance/", "@/conformance/erp-ui/"],
  ["@/registry/modules/", "@/modules/"],
  ["@/registry/lib/", "@/lib/"],
]

export function toProjectPaths(source) {
  const text = PROJECT_PATHS.reduce(
    (result, [from, to]) => result.replaceAll(from, to),
    source,
  )
  if (text.includes("@/registry/"))
    throw new Error(
      `${FIXTURES.join(", ")}: шлях реєстру, якого в проекті немає`,
    )
  return text
}

/** Файли реєстру, які імпортують дані самоперевірки: `lib/mocks`, `modules/B1-contacts/mocks`. */
export const fixtureImports = (source) => [
  ...new Set(
    [...source.matchAll(/from "@\/registry\/([^"]+)"/g)].map(
      ([, name]) => name,
    ),
  ),
]

/** Рядок `{ url, password }`, який сервер друкує, коли готовий. */
function readyLine(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Сервер на моках не запустився вчасно"))
    }, SERVER_START_TIMEOUT_MS)
    let output = ""
    child.stdout.setEncoding("utf8")
    child.stdout.on("data", (chunk) => {
      output += chunk
      const line = output.split("\n").find((text) => text.startsWith('{"url"'))
      // Рядок може прийти частинами: останній, без кінця, ще не цілий.
      if (!line || !output.includes(`${line}\n`)) return
      clearTimeout(timer)
      resolve(JSON.parse(line))
    })
    child.on("error", (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on("exit", (code) => {
      clearTimeout(timer)
      reject(new Error(`Сервер на моках зупинився: код ${String(code)}`))
    })
  })
}

/** Набір із проекту `dir` проти сервера на моках; `run` — команда з виводом у консоль. */
export async function checkConformance({ root, dir, run }) {
  const files = path.join(root, "tests/consumer/conformance")
  const target = path.join(dir, "src/conformance")
  cpSync(
    path.join(files, "backend.conformance.ts"),
    path.join(target, "backend.conformance.ts"),
  )
  for (const name of ["vitest.conformance.config.ts", "server.mjs"])
    cpSync(path.join(files, name), path.join(dir, name))
  for (const name of FIXTURES)
    writeFileSync(
      path.join(target, name),
      toProjectPaths(readFileSync(path.join(root, FIXTURES_DIR, name), "utf8")),
    )

  const server = spawn("node", ["server.mjs"], {
    cwd: dir,
    // Відкритий stdin: сервер зупиняється, щойно цього процесу немає.
    stdio: ["pipe", "pipe", "inherit"],
  })
  try {
    const { url, password } = await readyLine(server)
    await run(
      dir,
      "pnpm",
      ["exec", "vitest", "run", "--config", "vitest.conformance.config.ts"],
      { CONFORMANCE_URL: url, CONFORMANCE_PASSWORD: password },
    )
  } finally {
    server.kill()
  }
}
