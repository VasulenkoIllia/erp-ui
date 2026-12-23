import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { checkContrast } from "./check-contrast.mjs"
import { generateThemes } from "./generate-themes.mjs"
import { contrastRatio, mixOklab, oklchToHex } from "./lib/color.mjs"

const tokens = JSON.parse(
  readFileSync(new URL("./palette-tokens.json", import.meta.url), "utf8"),
)
const { dataColors, ...palettes } = tokens

const channels = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const hexDiff = (token) => {
  const actual = channels(oklchToHex(token.css))
  const expected = channels(token.hex)
  return Math.max(...actual.map((c, i) => Math.abs(c - expected[i])))
}

test("контраст за WCAG: біле й чорне — 21:1, однакові — 1:1", () => {
  assert.equal(Math.round(contrastRatio("#ffffff", "#000000") * 100) / 100, 21)
  assert.equal(contrastRatio("oklch(0.5 0.1 250)", "oklch(0.5 0.1 250)"), 1)
})

// hex у токенах — довідкові; допускаємо різницю округлення в 1 на канал.
test("OKLCH → hex збігається з hex у токенах (±1 на канал)", () => {
  for (const palette of Object.values(palettes)) {
    for (const mode of [palette.light, palette.dark]) {
      for (const [key, token] of Object.entries(mode)) {
        if (key === "charts") continue
        assert.ok(
          hexDiff(token) <= 1,
          `${key}: ${token.css} → ${oklchToHex(token.css)}, у токенах ${token.hex}`,
        )
      }
    }
  }
  for (const mode of ["light", "dark"])
    for (const name of dataColors.order)
      for (const [role, token] of Object.entries(dataColors[mode][name]))
        assert.ok(
          hexDiff(token) <= 1,
          `${mode}.${name}.${role}: ${token.css} → ${oklchToHex(token.css)}, у токенах ${token.hex}`,
        )
})

test("кольори даних (ADR-0118): повний набір в обох темах, темні — лише для екрана, утиліти Tailwind", () => {
  assert.equal(dataColors.order.length, 10)
  for (const mode of ["light", "dark"])
    assert.deepEqual(Object.keys(dataColors[mode]), dataColors.order)
  const css = generateThemes(tokens)
  assert.match(
    css,
    /@media not print \{\n {2}:root\.dark \{\n {4}--data-gray: /,
  )
  assert.match(css, /:root,\n\[data-theme="light"\] \{\n {2}--data-gray: /)
  for (const name of dataColors.order)
    assert.ok(
      css.includes(
        `--color-data-${name}-foreground: var(--data-${name}-foreground);`,
      ),
      `немає утиліти text-data-${name}-foreground`,
    )
})

test("назви кольорів даних — імена CSS-змінних: латиниця, без повторів, ті самі в обох темах", () => {
  const withOrder = (order, light = dataColors.light) => ({
    ...tokens,
    dataColors: { ...dataColors, order, light },
  })
  assert.throws(() => generateThemes(withOrder("blue")), /непорожній масив/)
  assert.throws(
    () => generateThemes(withOrder([...dataColors.order, "blue"])),
    /повторюються/,
  )
  assert.throws(
    () => generateThemes(withOrder(["blue;}", ...dataColors.order])),
    /малих латинських/,
  )
  const withoutRed = Object.fromEntries(
    Object.entries(dataColors.light).filter(([name]) => name !== "red"),
  )
  assert.throws(
    () => generateThemes(withOrder(dataColors.order, withoutRed)),
    /dataColors\.light: кольори не збігаються/,
  )
})

test("зразки палітр (ADR-0121): основний колір кожної, у темній темі — темний і лише для екрана", () => {
  const css = generateThemes(tokens)
  const [light, dark] = css.split("/* Palette swatches — dark */")
  for (const [id, palette] of Object.entries(palettes)) {
    assert.ok(light.includes(`--palette-${id}: ${palette.light.primary.css};`))
    assert.ok(dark.includes(`--palette-${id}: ${palette.dark.primary.css};`))
    assert.ok(css.includes(`--color-palette-${id}: var(--palette-${id});`))
  }
  assert.match(
    dark,
    /^\n@media not print \{\n {2}:root\.dark \{\n {4}--palette-/,
  )
})

test("themes.css згенеровано з актуальних токенів", () => {
  const css = readFileSync(new URL("./themes.css", import.meta.url), "utf8")
  assert.equal(css, generateThemes(tokens))
})

test("папір світлий: темна тема лише для екрана, аркуш перегляду світлий (ADR-0062)", () => {
  const css = generateThemes(tokens)
  for (const name of Object.keys(palettes)) {
    assert.match(
      css,
      new RegExp(
        `@media not print \\{\\n  (:root\\.dark,\\n  )?:root\\.dark\\[data-palette="${name}"\\]`,
      ),
      `${name}: темна тема не в @media not print`,
    )
    assert.ok(
      css.includes(`:root[data-palette="${name}"] [data-theme="light"]`),
      `${name}: немає світлої області аркуша`,
    )
  }
})

test("усі обов'язкові пари контрасту проходять", () => {
  const failures = checkContrast(tokens).report.filter((r) => !r.pass)
  assert.deepEqual(failures, [])
})

test("color-mix в OKLab: краї дають вихідні кольори, середина — між ними", () => {
  const a = "oklch(0.53 0.2 262)"
  const b = "oklch(0.2 0.02 262)"
  assert.equal(oklchToHex(mixOklab(a, b, 0)), oklchToHex(a))
  assert.equal(oklchToHex(mixOklab(a, b, 1)), oklchToHex(b))
  const mid = /^oklch\(([\d.]+) /.exec(mixOklab(a, b, 0.5))
  assert.ok(mid && Math.abs(Number(mid[1]) - 0.365) < 1e-3)
})

test("hover основного кольору не знижує контраст тексту кнопки", () => {
  for (const palette of Object.values(palettes)) {
    for (const mode of [palette.light, palette.dark]) {
      const base = contrastRatio(mode.primaryForeground.css, mode.primary.css)
      const hover = contrastRatio(
        mode.primaryForeground.css,
        mixOklab(mode.primary.css, mode.foreground.css, 0.15),
      )
      assert.ok(hover >= base, `${palette.name}: ${hover} < ${base}`)
    }
  }
})
