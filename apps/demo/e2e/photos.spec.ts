import { expect, test, type Locator, type Page } from "@playwright/test"

import {
  expectNoA11yViolations,
  expectNoHorizontalScroll,
  openWith,
} from "./helpers"

/**
 * Фото (частина UI11, ADR-0101): те, чого модульні тести не бачать — справжні файли, декодування,
 * canvas і JPEG, вставка з буфера, обрізання мишею й двома кутами, запасні джерела фото, сітка на
 * вузькому екрані, axe.
 */
const PAGE = "/#/photos"

interface PngOptions {
  width: number
  height: number
  /** Без тла: прозоре має лягти на біле. */
  transparent?: boolean
  color?: string
}

/** PNG, намальований у браузері: справжній файл для поля вибору й буфера обміну. */
async function pngOf(page: Page, options: PngOptions): Promise<Buffer> {
  const base64 = await page.evaluate(
    ({ width, height, transparent, color }) => {
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext("2d")
      if (!context) throw new Error("no canvas")
      if (!transparent) {
        context.fillStyle = color ?? "deepskyblue"
        context.fillRect(0, 0, width, height)
      }
      context.fillStyle = "crimson"
      context.fillRect(width / 4, height / 4, width / 2, height / 2)
      return canvas
        .toDataURL("image/png")
        .slice("data:image/png;base64,".length)
    },
    options,
  )
  return Buffer.from(base64, "base64")
}

/** Перше поле сторінки; друге — недоступне. */
const field = (page: Page) => page.locator('[data-slot="photo-input"]').first()
const thumbs = (page: Page) =>
  page
    .getByRole("list", { name: "Вибрані фото" })
    .getByRole("button", { name: /^Фото \d з \d/ })
const cropArea = (page: Page) =>
  field(page).getByRole("application", { name: /^Обрізання фото/ })

async function choose(page: Page, files: { name: string; buffer: Buffer }[]) {
  await field(page)
    .getByTestId("photo-input-file")
    .setInputFiles(files.map((file) => ({ ...file, mimeType: "image/png" })))
}

/** Вставка з буфера, як Ctrl+V: подія paste з файлом на цілі. */
async function paste(
  target: Locator,
  name: string,
  buffer: Buffer,
  text?: string,
) {
  await target.evaluate(
    (element, { name, bytes, text }) => {
      const data = new DataTransfer()
      if (text) data.setData("text/plain", text)
      data.items.add(
        new File([new Uint8Array(bytes)], name, { type: "image/png" }),
      )
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      )
    },
    { name, bytes: [...buffer], text },
  )
}

test.describe("поле фото", () => {
  test("кілька файлів, обрізання мишею, двома кутами й з клавіатури", async ({
    page,
  }) => {
    // Фото 800 × 600 на 1440 займає 432 px: усе має бути у вікні, бо миша клікає за координатами.
    await page.setViewportSize({ width: 1440, height: 1100 })
    await openWith(page, {}, PAGE)
    await choose(page, [
      {
        name: "front.png",
        buffer: await pngOf(page, { width: 1600, height: 1200 }),
      },
      {
        name: "side.png",
        buffer: await pngOf(page, {
          width: 800,
          height: 600,
          color: "seagreen",
        }),
      },
    ])
    await expect(thumbs(page)).toHaveCount(2)
    await expect(field(page).getByTestId("photo-output")).toHaveText(
      "На виході 800 × 600 px",
    )
    const area = cropArea(page)
    await area.scrollIntoViewIfNeeded()
    const box = await area.boundingBox()
    if (!box) throw new Error("no crop area")
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, {
      steps: 5,
    })
    await page.mouse.up()
    await expect(
      page.getByRole("button", { name: "Фото 2 з 2: side.png обрізано" }),
    ).toBeVisible()
    await expect(field(page).getByTestId("photo-output")).toHaveText(
      /^На виході (39\d|40\d) × (23\d|24\d) px$/,
    )
    // Без перетягування: два кути по черзі.
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5)
    await expect(field(page).getByTestId("photo-crop-status")).toHaveText(
      "Перший кут вибрано, торкніться другого",
    )
    await page.mouse.click(box.x + box.width * 0.9, box.y + box.height * 0.9)
    await expect(field(page).getByTestId("photo-output")).toHaveText(
      /^На виході (31\d|32\d) × (23\d|24\d) px$/,
    )
    await field(page).getByRole("button", { name: "Усе фото" }).click()
    await expect(field(page).getByTestId("photo-output")).toHaveText(
      "На виході 800 × 600 px",
    )
    // Клавіатура: перша стрілка — рамка на 80 %, Shift зі стрілкою — розмір, Delete — усе фото.
    await area.focus()
    await page.keyboard.press("ArrowDown")
    await expect(field(page).getByTestId("photo-output")).toHaveText(
      "На виході 640 × 480 px",
    )
    await page.keyboard.press("Shift+ArrowLeft")
    await expect(field(page).getByTestId("photo-output")).toHaveText(
      "На виході 624 × 480 px",
    )
    await page.keyboard.press("Delete")
    await expect(field(page).getByTestId("photo-output")).toHaveText(
      "На виході 800 × 600 px",
    )
  })

  test("вставка скриншота будь-де, але не тексту в полі; повтор і SVG відхиляються", async ({
    page,
  }) => {
    await openWith(page, {}, PAGE)
    const shot = await pngOf(page, { width: 1200, height: 900 })
    await paste(page.locator("body"), "image.png", shot)
    await expect(thumbs(page)).toHaveCount(1)
    await expect(page.locator("#erp-ui-announcer")).toHaveText(
      "Додано фото «image.png»",
    )
    // Той самий скриншот ще раз — відхилено, хоч назва та сама й час інший.
    await paste(page.locator("body"), "image.png", shot)
    await expect(field(page).getByRole("alert")).toHaveText(
      "«image.png» уже додано.",
    )
    // Текст із таблиці, що несе й картинку, іде в поле вводу.
    const query = page.getByRole("textbox", { name: "Що шукаємо" })
    await paste(
      query,
      "table.png",
      await pngOf(page, { width: 300, height: 200 }),
      "SKU-1",
    )
    await expect(thumbs(page)).toHaveCount(1)
    await field(page)
      .getByTestId("photo-input-file")
      .setInputFiles({
        name: "logo.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      })
    await expect(field(page).getByRole("alert")).toHaveText(
      "«logo.svg» не фото JPEG, PNG чи WebP.",
    )
  })

  test("«Шукати» дочікується фото й отримує JPEG до 1024 px, прозоре на білому", async ({
    page,
  }) => {
    await openWith(page, {}, PAGE)
    await choose(page, [
      {
        name: "clear.png",
        buffer: await pngOf(page, {
          width: 600,
          height: 900,
          transparent: true,
        }),
      },
    ])
    await expect(thumbs(page)).toHaveCount(1)
    const big = await pngOf(page, { width: 4000, height: 3000 })
    await paste(page.locator("body"), "big.png", big)
    await page.getByRole("button", { name: "Шукати" }).click()
    const sent = page.getByTestId("photo-sent")
    await expect(sent).toHaveCount(2)
    await expect(sent.nth(0)).toHaveText(/^Фото 1: 600 × 900 px, /)
    await expect(sent.nth(1)).toHaveText(/^Фото 2: 1024 × 768 px, /)
    const corner = await page
      .getByRole("img", { name: "Фото 1, як його отримав би сервер" })
      .evaluate(async (image: HTMLImageElement) => {
        await image.decode()
        const blob = await fetch(image.src).then((response) => response.blob())
        const canvas = document.createElement("canvas")
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext("2d")
        context?.drawImage(image, 0, 0)
        return {
          type: blob.type,
          pixel: [...(context?.getImageData(2, 2, 1, 1).data ?? [])],
        }
      })
    expect(corner.type).toBe("image/jpeg")
    expect(corner.pixel.slice(0, 3).every((value) => value > 250)).toBe(true)
  })

  test("подвійний клік прибирає одне фото; фокус після «Прибрати» — на сусідньому", async ({
    page,
  }) => {
    await openWith(page, {}, PAGE)
    await choose(page, [
      {
        name: "a.png",
        buffer: await pngOf(page, {
          width: 400,
          height: 300,
          color: "orange",
        }),
      },
      {
        name: "b.png",
        buffer: await pngOf(page, {
          width: 400,
          height: 300,
          color: "seagreen",
        }),
      },
      {
        name: "c.png",
        buffer: await pngOf(page, {
          width: 400,
          height: 300,
          color: "slateblue",
        }),
      },
    ])
    await expect(thumbs(page)).toHaveCount(3)
    // Другий клік подвійного падає на «Прибрати» фото, що стало на це місце, і його не чіпає.
    await page
      .getByRole("button", { name: "Прибрати фото 1: a.png" })
      .dblclick()
    await expect(thumbs(page)).toHaveCount(2)
    await page.getByRole("button", { name: "Прибрати фото 2: c.png" }).click()
    await expect(
      page.getByRole("button", { name: "Фото 1 з 1: b.png" }),
    ).toBeFocused()
    await page
      .getByRole("button", { name: "Прибрати фото", exact: true })
      .click()
    await expect(thumbs(page)).toHaveCount(0)
    await expect(
      field(page).getByRole("button", { name: "Вибрати фото" }),
    ).toBeFocused()
  })
})

test.describe("порядок фото", () => {
  test("перетягування мініатюри й «Раніше» / «Пізніше»; перше — головне", async ({
    page,
  }) => {
    await openWith(page, {}, PAGE)
    const files = []
    for (const [name, color] of [
      ["a.png", "orange"],
      ["b.png", "seagreen"],
      ["c.png", "slateblue"],
    ] as const)
      files.push({
        name,
        buffer: await pngOf(page, { width: 400, height: 300, color }),
      })
    await choose(page, files)
    await expect(thumbs(page)).toHaveCount(3)
    const order = () =>
      thumbs(page).evaluateAll((items) =>
        items.map((item) => /\w\.png/.exec(item.textContent)?.[0]),
      )
    await expect(thumbs(page).first()).toContainText("головне")

    // «c» — на місце перед «a»: ліва половина першої мініатюри.
    const items = page
      .getByRole("list", { name: "Вибрані фото" })
      .locator(":scope > li")
    await items.nth(2).dragTo(items.nth(0), {
      targetPosition: { x: 8, y: 20 },
    })
    await expect.poll(order).toEqual(["c.png", "a.png", "b.png"])
    await expect(thumbs(page).first()).toContainText("c.png")
    await expect(thumbs(page).first()).toContainText("головне")

    // Показане фото — останнє додане «c»: «Пізніше» двічі веде його в кінець.
    const later = page.getByRole("button", { name: "Пізніше: фото «c.png»" })
    await later.click()
    await later.click()
    await expect.poll(order).toEqual(["a.png", "b.png", "c.png"])
    await expect(later).toBeFocused()
    await expect(later).toHaveAttribute("aria-disabled", "true")
    await expect(page.locator("#erp-ui-announcer")).toContainText(
      "Фото «c.png» тепер 3 з 3",
    )
  })
})

test.describe("перегляд фото й сітка", () => {
  test("запасне джерело, «Фото не завантажилось», «Без фото», велике в новій вкладці", async ({
    page,
  }) => {
    await openWith(page, {}, PAGE)
    const galleries = page.locator('[data-slot="photo-gallery"]')
    await expect(
      galleries.nth(0).getByRole("img", { name: "Чашка керамічна 310 мл" }),
    ).toHaveAttribute("src", "photos/mug.svg")
    await expect(
      galleries.nth(0).getByRole("link", {
        name: "Відкрити велике фото «Чашка керамічна 310 мл» у новій вкладці",
      }),
    ).toHaveAttribute("target", "_blank")
    await expect(galleries.nth(2)).toContainText("Фото не завантажилось")
    await expect(galleries.nth(3)).toContainText("Без фото")
    await galleries.nth(1).getByRole("button", { name: "Фото 2 з 2" }).click()
    await expect(
      galleries.nth(1).getByRole("img", { name: "Кепка п'ятипанельна" }),
    ).toHaveAttribute("src", "photos/bag.svg")
  })

  test("сотня карток; варіанти малюються при відкритті, порожні колонки сховано", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openWith(page, {}, PAGE)
    const grid = page.getByRole("list", { name: "Результати пошуку" })
    await expect(grid.getByRole("article")).toHaveCount(6)
    await page.getByRole("combobox", { name: "Скільки карток" }).click()
    await page.getByRole("option", { name: "100" }).click()
    await expect(grid.getByRole("article")).toHaveCount(100)
    const card = grid
      .getByRole("article", { name: "Чашка керамічна 310 мл" })
      .first()
    const before = await card.boundingBox()
    await expect(card.getByRole("table")).toHaveCount(0)
    await card.getByText("4 варіанти").click()
    const table = card.getByRole("table", {
      name: "Варіанти: Чашка керамічна 310 мл",
    })
    await expect(table.getByRole("columnheader")).toHaveText([
      "Артикул",
      "Колір",
      "Залишок",
      "Ціна",
    ])
    const after = await card.boundingBox()
    expect((after?.width ?? 0) > (before?.width ?? 0) * 1.8).toBe(true)
    await page.getByRole("checkbox", { name: "Завантаження" }).click()
    await expect(
      page.getByRole("list", { name: "Результати пошуку" }),
    ).toHaveAttribute("aria-busy", "true")
    await page.getByRole("checkbox", { name: "Завантаження" }).click()
    await page.getByRole("checkbox", { name: "Нічого не знайдено" }).click()
    await expect(
      page.getByRole("heading", { name: "Нічого не знайдено" }),
    ).toBeVisible()
  })

  test("варіанти в бічній панелі: картки ряду однакові, зміна адреси «Назад» закриває панель (ADR-0106)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openWith(page, {}, PAGE)
    await showVariantsInSheet(page)
    const cards = page
      .getByRole("list", { name: "Результати пошуку" })
      .getByRole("article")
    const card = cards.first()
    // Панель запису в історію не додає: «Назад» іде на попередню адресу й закриває панель разом із нею. Тут попередній
    // запис — та сама сторінка (на іншій сторінці панель зникла б разом із сіткою), тож закриває саме слухач панелі.
    await page.evaluate(() => {
      history.pushState(null, "", location.href)
    })
    const button = card.getByRole("button", { name: "4 варіанти" })
    const before = await card.boundingBox()
    await button.click()
    const sheet = page.getByRole("dialog", { name: "Чашка керамічна 310 мл" })
    await expect(sheet).toContainText("Постачальник А · MG-310 · 4 варіанти")
    const region = sheet.getByRole("region", {
      name: "Варіанти: Чашка керамічна 310 мл",
    })
    await expect(region).toBeFocused()
    await expect(region.getByRole("columnheader")).toHaveText([
      "Артикул",
      "Колір",
      "Залишок",
      "Ціна",
    ])
    // Сторінка під модальною панеллю схована від скрінрідера (`aria-hidden`): картки під нею — з `includeHidden`.
    const under = page
      .getByRole("list", { name: "Результати пошуку", includeHidden: true })
      .getByRole("article", { includeHidden: true })
    await expect(
      under.first().getByRole("table", { includeHidden: true }),
    ).toHaveCount(0)
    const [first, second] = await Promise.all([
      under.nth(0).boundingBox(),
      under.nth(1).boundingBox(),
    ])
    if (!before || !first || !second) throw new Error("no cards")
    expect(first.width).toBe(before.width)
    expect(first.width).toBe(second.width)
    // Посеред появи панель ще зсунута на дробові пікселі: міряємо, коли вона з'явилась.
    await expect(sheet).toHaveCSS("opacity", "1")
    expect(Math.round((await sheet.boundingBox())?.width ?? 0)).toBe(672)

    await page.goBack()
    await expect(sheet).toHaveCount(0)
    await expect(page).toHaveURL(/#\/photos$/)
    await expect(button).toBeFocused()
  })

  test("біла плитка в темній темі; край мініатюри над зоною дотику посилання — мініатюра (ADR-0106)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openWith(page, { theme: "dark" }, PAGE)
    await page.getByRole("checkbox", { name: "Біла плитка 4:3" }).click()
    const card = page
      .getByRole("list", { name: "Результати пошуку" })
      .getByRole("article")
      .first()
    const frame = card.locator('[data-slot="photo-gallery-frame"]')
    await expect(frame).toHaveAttribute("data-theme", "light")
    expect(await rgbOf(frame)).toEqual([255, 255, 255])
    const box = await frame.boundingBox()
    expect(Math.round(((box?.width ?? 0) / (box?.height ?? 1)) * 100)).toBe(133)
    const thumb = card.getByRole("button", { name: "Фото 1 з 2" })
    expect((await thumb.boundingBox())?.width).toBe(56)
    await card.getByRole("button", { name: "Фото 2 з 2" }).click()
    await expect(thumb).toHaveAttribute("aria-pressed", "false")

    // Короткий підпис постачальника ставить посилання під мініатюри: його зона дотику 44 px заходить на них.
    const link = card.getByRole("link", {
      name: "Сторінка товару «Чашка керамічна 310 мл» на сайті постачальника, у новій вкладці",
    })
    await link.evaluate((element) => {
      const [supplier, code] = element.parentElement?.children ?? []
      if (supplier) supplier.textContent = "Б"
      if (code) code.textContent = " · 1"
    })
    const target = await link.evaluate((element) => {
      const zone = getComputedStyle(element, "::before")
      const rect = element.getBoundingClientRect()
      return {
        left: rect.left + rect.width / 2 - parseFloat(zone.width) / 2,
        right: rect.left + rect.width / 2 + parseFloat(zone.width) / 2,
        top: rect.top + rect.height / 2 - parseFloat(zone.height) / 2,
      }
    })
    const thumbBox = await thumb.boundingBox()
    if (!thumbBox) throw new Error("no thumb")
    const point = {
      x: Math.max(thumbBox.x, target.left) + 2,
      y: thumbBox.y + thumbBox.height - 2,
    }
    // Точка справді і в мініатюрі, і в зоні посилання: інакше тест нічого не доводить.
    expect(point.x).toBeLessThan(
      Math.min(thumbBox.x + thumbBox.width, target.right),
    )
    expect(point.y).toBeGreaterThan(target.top)
    await page.mouse.click(point.x, point.y)
    await expect(thumb).toHaveAttribute("aria-pressed", "true")
    expect(page.context().pages()).toHaveLength(1)
  })
})

/** Колір тла елемента в RGB: Chromium повертає токени теми як oklch. */
async function rgbOf(locator: Locator): Promise<number[]> {
  return locator.evaluate((element) => {
    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1
    const context = canvas.getContext("2d")
    if (!context) throw new Error("no canvas")
    context.fillStyle = getComputedStyle(element).backgroundColor
    context.fillRect(0, 0, 1, 1)
    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
  })
}

async function showVariantsInSheet(page: Page): Promise<void> {
  await page.getByRole("combobox", { name: "Варіанти" }).click()
  await page.getByRole("option", { name: "У бічній панелі" }).click()
}

for (const theme of ["light", "dark"] as const) {
  test(`телефон 360 ${theme}: фото й картки без прокрутки вбік, axe`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await openWith(page, { theme }, PAGE)
    await choose(page, [
      {
        name: "front.png",
        buffer: await pngOf(page, { width: 1600, height: 1200 }),
      },
      {
        name: "a-very-long-file-name-from-the-phone-camera.png",
        buffer: await pngOf(page, { width: 900, height: 1600 }),
      },
    ])
    await expect(thumbs(page)).toHaveCount(2)
    await cropArea(page).focus()
    await page.keyboard.press("ArrowUp")
    const card = page
      .getByRole("list", { name: "Результати пошуку" })
      .getByRole("article")
      .first()
    await card.getByText("4 варіанти").click()
    await expectNoHorizontalScroll(page)
    await expectNoA11yViolations(page)
  })

  test(`телефон 360 ${theme}: біла плитка й панель варіантів на всю ширину без прокрутки вбік, axe`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await openWith(page, { theme }, PAGE)
    await page.getByRole("checkbox", { name: "Біла плитка 4:3" }).click()
    await showVariantsInSheet(page)
    await page
      .getByRole("list", { name: "Результати пошуку" })
      .getByRole("article")
      .first()
      .getByRole("button", { name: "4 варіанти" })
      .click()
    const sheet = page.getByRole("dialog", { name: "Чашка керамічна 310 мл" })
    await expect(sheet.getByRole("table")).toBeVisible()
    // Поява панелі починається кадром пізніше: axe посеред неї бачить напівпрозорий підпис.
    await expect(sheet).toHaveCSS("opacity", "1")
    // Уся ширина вікна (без смуги прокрутки, якщо вона є), а не 3/4, як у шторки типово.
    const viewportWidth = await page.evaluate(
      () => document.documentElement.clientWidth,
    )
    expect(Math.round((await sheet.boundingBox())?.width ?? 0)).toBe(
      viewportWidth,
    )
    await expectNoHorizontalScroll(page)
    await expectNoA11yViolations(page)
  })

  test(`1440 ${theme}: axe`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openWith(page, { theme }, PAGE)
    await choose(page, [
      {
        name: "front.png",
        buffer: await pngOf(page, { width: 1600, height: 1200 }),
      },
    ])
    await expect(thumbs(page)).toHaveCount(1)
    await expectNoA11yViolations(page)
  })
}
