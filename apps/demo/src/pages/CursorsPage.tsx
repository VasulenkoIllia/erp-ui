import { useState } from "react"

import { Button } from "@/registry/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/registry/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/ui/select"
import { Slider } from "@/registry/ui/slider"
import { Tabs, TabsList, TabsTrigger } from "@/registry/ui/tabs"

import { ROUTES } from "@/router"

import { sample, useCursorsT } from "./cursors-model"
import { Row, Rows, Toggle } from "./cursors-rows"
import { DisabledSection, OtherSection } from "./cursors-state-sections"
import { PageHeader } from "./PageHeader"
import { Section } from "./Section"

/** Власні радіо проекту без компонента кіта: рука й на кружку, і на підписі, що його обгортає. */
function RadioSample() {
  const t = useCursorsT()
  return (
    <div
      role="radiogroup"
      aria-label={t("pointer.radio")}
      className="flex flex-wrap gap-3"
    >
      <label className="flex min-h-touch items-center gap-2">
        <input
          type="radio"
          name="cursor-radio"
          defaultChecked
          className="size-4 accent-primary"
          {...sample("pointer")}
        />
        <span {...sample("pointer")}>{t("sample.radioCash")}</span>
      </label>
      <label className="flex min-h-touch items-center gap-2">
        <input
          type="radio"
          name="cursor-radio"
          className="size-4 accent-primary"
        />
        <span>{t("sample.radioCard")}</span>
      </label>
    </div>
  )
}

function PointerSection() {
  const t = useCursorsT()
  return (
    <Section title={t("pointer.title")} description={t("pointer.description")}>
      <Rows>
        <Row label={t("pointer.button")} cursor="pointer">
          <Button {...sample("pointer")}>{t("sample.save")}</Button>
          <Button variant="outline" {...sample("pointer")}>
            {t("sample.cancel")}
          </Button>
        </Row>
        <Row label={t("pointer.ownButton")} cursor="pointer">
          <button
            type="button"
            className="min-h-touch rounded-md border border-input px-3"
            {...sample("pointer")}
          >
            {t("sample.ownButton")}
          </button>
        </Row>
        <Row label={t("pointer.link")} cursor="pointer">
          <a
            href={`#${ROUTES.cursors}`}
            className="inline-flex min-h-touch items-center text-primary underline underline-offset-4"
            {...sample("pointer")}
          >
            {t("sample.link")}
          </a>
        </Row>
        <Row label={t("pointer.tab")} cursor="pointer">
          <Tabs defaultValue="all">
            <TabsList aria-label={t("sample.tabsLabel")}>
              <TabsTrigger value="all">{t("sample.tabAll")}</TabsTrigger>
              <TabsTrigger value="drafts" {...sample("pointer")}>
                {t("sample.tabDrafts")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </Row>
        <Row label={t("pointer.checkbox")} cursor="pointer">
          <Toggle
            id="cursor-check"
            kind="checkbox"
            cursor="pointer"
            label={t("sample.checkbox")}
          />
        </Row>
        <Row label={t("pointer.switch")} cursor="pointer">
          <Toggle
            id="cursor-switch"
            kind="switch"
            cursor="pointer"
            label={t("sample.switch")}
          />
        </Row>
        <Row label={t("pointer.radio")} cursor="pointer">
          <RadioSample />
        </Row>
        <Row label={t("pointer.slider")} cursor="pointer">
          {/* Ширину дає обгортка: корінь повзунка бере всю ширину свого контейнера. */}
          <div className="w-40">
            <Slider
              defaultValue={[40]}
              thumbLabel={t("sample.slider")}
              {...sample("pointer")}
            />
          </div>
        </Row>
        <Row label={t("pointer.summary")} cursor="pointer">
          <details>
            <summary
              className="min-h-touch rounded-md py-1.5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...sample("pointer")}
            >
              {t("sample.summary")}
            </summary>
            <p className="text-muted-foreground">{t("sample.details")}</p>
          </details>
        </Row>
      </Rows>
    </Section>
  )
}

function MenusSection() {
  const t = useCursorsT()
  const [isPinned, setIsPinned] = useState(true)
  const options = [
    { value: "uah", label: t("sample.optionUah") },
    { value: "eur", label: t("sample.optionEur") },
    { value: "usd", label: t("sample.optionUsd"), disabled: true },
  ]
  return (
    <Section title={t("menus.title")} description={t("menus.description")}>
      <Rows>
        <Row label={t("menus.menu")} cursor="pointer">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" {...sample("pointer")} />}
            >
              {t("sample.menu")}
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem {...sample("pointer")}>
                {t("sample.menuOpen")}
              </DropdownMenuItem>
              <DropdownMenuCheckboxItem
                checked={isPinned}
                onCheckedChange={setIsPinned}
                {...sample("pointer")}
              >
                {t("sample.menuPinned")}
              </DropdownMenuCheckboxItem>
              <DropdownMenuItem disabled {...sample("default")}>
                {t("sample.menuDisabled")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </Row>
        <Row label={t("menus.select")} cursor="pointer">
          <Select items={options} defaultValue="uah">
            <SelectTrigger
              aria-label={t("sample.selectLabel")}
              {...sample("pointer")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  {...sample(option.disabled ? "default" : "pointer")}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </Rows>
    </Section>
  )
}

/**
 * Курсори (ADR-0107, SPEC §6.7): рука на всьому, що натискається, «заборонено» на недоступному полі,
 * решта видів. Правило одне, у `tokens/base.css`; зразки тут не мають класів курсора, крім межі зміни
 * ширини.
 */
export function CursorsPage() {
  const t = useCursorsT()
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} lead={t("lead")} />
      <PointerSection />
      <MenusSection />
      <DisabledSection />
      <OtherSection />
    </div>
  )
}
