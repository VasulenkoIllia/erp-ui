import * as React from "react"

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { PhotoGallery } from "@/registry/erp/photo-gallery"
import {
  ProductCard,
  ProductGrid,
  ProductVariants,
  type VariantColumn,
} from "@/registry/erp/product-grid"

import { waitForDialogFocus } from "@/test/dialog-focus"

describe("PhotoGallery", () => {
  const photos = [
    { sources: ["copy-1.jpg", "supplier-1.jpg"], href: "large-1.jpg" },
    { sources: [null, "supplier-2.jpg"] },
  ]

  it("головне фото з мініатюрами, велике в новій вкладці, без referrer і ліниво", async () => {
    render(<PhotoGallery photos={photos} name="Чашка" badge={<span>1</span>} />)
    const main = screen.getByRole("img", { name: "Чашка" })
    expect(main).toHaveAttribute("src", "copy-1.jpg")
    expect(main).toHaveAttribute("loading", "lazy")
    expect(main).toHaveAttribute("referrerpolicy", "no-referrer")
    const link = screen.getByRole("link", {
      name: "Відкрити велике фото «Чашка» у новій вкладці",
    })
    expect(link).toHaveAttribute("href", "large-1.jpg")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noreferrer")
    const second = screen.getByRole("button", { name: "Фото 2 з 2" })
    expect(second).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(second)
    expect(second).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("img", { name: "Чашка" })).toHaveAttribute(
      "src",
      "supplier-2.jpg",
    )
    // Без href — без посилання.
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.getByText("1")).toBeInTheDocument()
  })

  it("своя копія не завантажилась — посилання постачальника, далі «Фото не завантажилось»", () => {
    render(<PhotoGallery photos={photos.slice(0, 1)} name="Чашка" />)
    fireEvent.error(screen.getByRole("img", { name: "Чашка" }))
    const fallback = screen.getByRole("img", { name: "Чашка" })
    expect(fallback).toHaveAttribute("src", "supplier-1.jpg")
    fireEvent.error(fallback)
    expect(screen.queryByRole("img", { name: "Чашка" })).not.toBeInTheDocument()
    expect(screen.getByText("Фото не завантажилось")).toBeInTheDocument()
  })

  it("без фото — «Без фото», мініатюр немає", () => {
    render(<PhotoGallery photos={[]} name="Ручка" />)
    expect(screen.getByText("Без фото")).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("та сама адреса двічі пробується раз; фото без адрес — «Без фото»", () => {
    const { rerender } = render(
      <PhotoGallery
        photos={[{ sources: ["same.jpg", null, "same.jpg"] }]}
        name="Чашка"
      />,
    )
    fireEvent.error(screen.getByRole("img", { name: "Чашка" }))
    expect(screen.getByText("Фото не завантажилось")).toBeInTheDocument()
    rerender(
      <PhotoGallery
        photos={[{ sources: [null, undefined] }, { sources: [""] }]}
        name="Чашка"
      />,
    )
    expect(screen.getByText("Без фото")).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("вигляд параметрами: типово сіре тло й квадрат; біла плитка — світлі поверхні, 4:3, мініатюри 56 px (ADR-0106)", () => {
    const { container, rerender } = render(
      <PhotoGallery photos={photos} name="Чашка" />,
    )
    const frame = container.querySelector('[data-slot="photo-gallery-frame"]')
    // Поверхня мініатюри — її єдиний дочірній елемент; обводка й кільце фокуса — на самій кнопці.
    const faces = () =>
      screen.getAllByRole("button").map((thumb) => thumb.firstElementChild)
    expect(frame).toHaveClass("aspect-square", "bg-muted")
    expect(frame).not.toHaveAttribute("data-theme")
    expect(screen.getByRole("group", { name: "Фото: Чашка" })).toHaveAttribute(
      "data-slot",
      "photo-gallery-thumbs",
    )
    for (const thumb of screen.getAllByRole("button")) {
      expect(thumb).toHaveAttribute("data-slot", "photo-gallery-thumb")
      expect(thumb).toHaveClass("size-11")
    }
    for (const face of faces()) {
      expect(face).toHaveClass("bg-muted")
      expect(face).not.toHaveAttribute("data-theme")
    }

    rerender(
      <PhotoGallery
        photos={photos}
        name="Чашка"
        surface="white"
        aspect="4/3"
        thumbSize="lg"
      />,
    )
    expect(frame).toHaveAttribute("data-theme", "light")
    expect(frame).toHaveClass("aspect-4/3", "bg-card", "text-card-foreground")
    expect(frame).not.toHaveClass("bg-muted")
    for (const thumb of screen.getAllByRole("button")) {
      expect(thumb).toHaveClass("size-14")
      // Кільце фокуса й позначка вибраної — теми сторінки: на темній картці їх видно.
      expect(thumb).not.toHaveAttribute("data-theme")
    }
    for (const face of faces()) {
      expect(face).toHaveAttribute("data-theme", "light")
      expect(face).toHaveClass("bg-card")
    }
  })

  it("велике фото — лише за адресою http(s)", () => {
    const { rerender } = render(
      <PhotoGallery
        photos={[{ sources: ["a.jpg"], href: "javascript:alert(1)" }]}
        name="Чашка"
      />,
    )
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    rerender(
      <PhotoGallery
        photos={[{ sources: ["a.jpg"], href: "/photos/large/a.jpg" }]}
        name="Чашка"
      />,
    )
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/photos/large/a.jpg",
    )
  })
})

interface Item {
  id: string
  name: string
}

const ITEMS: Item[] = Array.from({ length: 100 }, (_, index) => ({
  id: String(index),
  name: `Товар ${String(index)}`,
}))

describe("ProductGrid", () => {
  it("сотня карток не перемальовується без зміни записів; змінений — лише він", () => {
    const renderItem = vi.fn((item: Item) => <ProductCard title={item.name} />)
    function Page({ items, query }: { items: Item[]; query: string }) {
      const stable = React.useCallback((item: Item) => renderItem(item), [])
      return (
        <>
          <input aria-label="Пошук" value={query} readOnly />
          <ProductGrid
            items={items}
            getKey={(item) => item.id}
            renderItem={stable}
            label="Результати"
          />
        </>
      )
    }
    const { rerender } = render(<Page items={ITEMS} query="" />)
    expect(renderItem).toHaveBeenCalledTimes(100)
    expect(screen.getAllByRole("listitem")).toHaveLength(100)
    expect(
      screen.getByRole("heading", { level: 3, name: "Товар 0" }),
    ).toBeInTheDocument()
    rerender(<Page items={ITEMS} query="ч" />)
    expect(renderItem).toHaveBeenCalledTimes(100)
    const changed = ITEMS.map((item, index) =>
      index === 5 ? { ...item, name: "Нова назва" } : item,
    )
    rerender(<Page items={changed} query="ч" />)
    expect(renderItem).toHaveBeenCalledTimes(101)
    expect(
      screen.getByRole("article", { name: "Нова назва" }),
    ).toBeInTheDocument()
  })

  it("фото картки — над рядком під ним: зона дотику посилання не перехоплює мініатюри (ADR-0106)", () => {
    render(
      <ProductCard
        title="Чашка"
        photo={<PhotoGallery photos={[]} name="Чашка" />}
      />,
    )
    const photo = screen
      .getByRole("article")
      .querySelector('[data-slot="product-card-photo"]')
    expect(photo).toHaveClass("relative", "z-1")
    // Сама галерея поза карткою стосу шарів не створює.
    expect(photo?.querySelector('[data-slot="photo-gallery"]')).not.toHaveClass(
      "z-1",
    )
  })

  it("перше завантаження — скелетони, список зайнятий", async () => {
    render(
      <ProductGrid
        items={[]}
        getKey={(item: Item) => item.id}
        renderItem={(item) => <ProductCard title={item.name} />}
        label="Результати"
        loading
        skeletonCount={3}
      />,
    )
    expect(screen.getByRole("list", { name: "Результати" })).toHaveAttribute(
      "aria-busy",
      "true",
    )
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Завантаження карток",
      )
    })
  })
})

interface Variant {
  sku: string
  size: string | null
  price: number | null
}

const COLUMNS: VariantColumn<Variant>[] = [
  { id: "sku", header: "Артикул", value: (row) => row.sku },
  { id: "size", header: "Розмір", value: (row) => row.size },
  { id: "price", header: "Ціна", value: (row) => row.price, numeric: true },
  { id: "note", header: "Примітка", value: () => null, keep: true },
]

const ROWS: Variant[] = [
  { sku: "A-1", size: null, price: 10 },
  { sku: "A-2", size: null, price: null },
]

describe("ProductVariants", () => {
  it("таблиця з'являється, коли її відкрили; порожні колонки сховано", () => {
    render(
      <ProductCard
        title="Чашка"
        variants={
          <ProductVariants
            summary="2 варіанти"
            label="Варіанти: Чашка"
            columns={COLUMNS}
            rows={[
              { sku: "A-1", size: null, price: 10 },
              { sku: "A-2", size: null, price: null },
            ]}
            getRowId={(row) => row.sku}
          />
        }
      />,
    )
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
    const details = screen.getByText("2 варіанти").closest("details")
    if (!details) throw new Error("no details")
    details.open = true
    fireEvent(details, new Event("toggle"))
    const headers = screen
      .getAllByRole("columnheader")
      .map((header) => header.textContent)
    expect(headers).toEqual(["Артикул", "Ціна", "Примітка"])
    expect(screen.getAllByRole("row")).toHaveLength(3)
  })

  it("у розгортці вміст під таблицею з'являється разом із нею", () => {
    render(
      <ProductVariants
        summary="2 варіанти"
        label="Варіанти: Чашка"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(row) => row.sku}
      >
        <p>Збіги в конкурентів</p>
      </ProductVariants>,
    )
    expect(screen.queryByText("Збіги в конкурентів")).not.toBeInTheDocument()
    const details = screen.getByText("2 варіанти").closest("details")
    if (!details) throw new Error("no details")
    details.open = true
    fireEvent(details, new Event("toggle"))
    expect(screen.getByText("Збіги в конкурентів")).toBeInTheDocument()
  })

  it.each(["popstate", "hashchange"] as const)(
    "display=sheet: кнопка відкриває панель з назвою, підписом і таблицею в області з прокруткою; %s закриває (ADR-0106)",
    async (event) => {
      const user = userEvent.setup()
      render(
        <ProductCard
          title="Чашка"
          variants={
            <ProductVariants
              display="sheet"
              summary="2 варіанти"
              label="Варіанти: Чашка"
              title="Чашка керамічна"
              description="Постачальник А · MG-310 · 2 варіанти"
              columns={COLUMNS}
              rows={ROWS}
              getRowId={(row) => row.sku}
            >
              <p>Збіги в конкурентів</p>
            </ProductVariants>
          }
        />,
      )
      // Без <details>: правило двох колонок сітки картку не чіпає.
      expect(
        screen.getByRole("article").querySelector("details"),
      ).not.toBeInTheDocument()
      expect(screen.queryByRole("table")).not.toBeInTheDocument()
      const button = screen.getByRole("button", { name: "2 варіанти" })
      expect(button).toHaveAttribute("data-slot", "product-variants")
      await user.click(button)
      await waitForDialogFocus()

      const dialog = screen.getByRole("dialog", { name: "Чашка керамічна" })
      expect(dialog).toHaveAccessibleDescription(
        "Постачальник А · MG-310 · 2 варіанти",
      )
      const region = within(dialog).getByRole("region", {
        name: "Варіанти: Чашка",
      })
      expect(region).toHaveAttribute("tabindex", "0")
      expect(
        within(region).getByRole("table", { name: "Варіанти: Чашка" }),
      ).toBeInTheDocument()
      expect(
        within(region)
          .getAllByRole("columnheader")
          .map((header) => header.textContent),
      ).toEqual(["Артикул", "Ціна", "Примітка"])
      expect(within(region).getByText("Збіги в конкурентів")).toBeVisible()

      act(() => {
        window.dispatchEvent(new Event(event))
      })
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      })
      expect(screen.queryByRole("table")).not.toBeInTheDocument()
    },
  )

  it("display=sheet без title: заголовок панелі — label", async () => {
    const user = userEvent.setup()
    render(
      <ProductVariants
        display="sheet"
        summary="2 варіанти"
        label="Варіанти: Чашка"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(row) => row.sku}
      />,
    )
    await user.click(screen.getByRole("button", { name: "2 варіанти" }))
    await waitForDialogFocus()
    expect(
      screen.getByRole("dialog", { name: "Варіанти: Чашка" }),
    ).toBeInTheDocument()
  })
})
