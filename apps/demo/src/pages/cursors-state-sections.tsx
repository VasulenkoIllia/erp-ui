import { Hash } from "lucide-react"

import { DeniedAction } from "@/registry/erp/permission-gate"
import { Button } from "@/registry/ui/button"
import { Input } from "@/registry/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/registry/ui/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/ui/select"
import { Slider } from "@/registry/ui/slider"
import { Tabs, TabsList, TabsTrigger } from "@/registry/ui/tabs"
import { Textarea } from "@/registry/ui/textarea"

import { sample, useCursorsT } from "./cursors-model"
import { Row, Rows, Toggle } from "./cursors-rows"
import { Section } from "./Section"

/** Вимкнені дії лишаються зі стрілкою; кнопка, недоступна з поясненням, показує «заборонено». */
function DisabledActionRows() {
  const t = useCursorsT()
  return (
    <>
      <Row label={t("disabled.button")} cursor="default">
        <Button disabled {...sample("default")}>
          {t("sample.save")}
        </Button>
      </Row>
      <Row label={t("disabled.tab")} cursor="default">
        <Tabs defaultValue="all">
          <TabsList aria-label={t("sample.tabsLabel")}>
            <TabsTrigger value="all">{t("sample.tabAll")}</TabsTrigger>
            <TabsTrigger value="archive" disabled {...sample("default")}>
              {t("sample.tabArchive")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </Row>
      <Row label={t("disabled.explained")} cursor="not-allowed">
        {/* DeniedAction своїх пропсів далі не передає: позначка зразка — на обгортці впритул до кнопки. */}
        <span className="inline-flex" {...sample("not-allowed")}>
          <DeniedAction reason={t("sample.postReason")}>
            {t("sample.post")}
          </DeniedAction>
        </span>
      </Row>
    </>
  )
}

/** Недоступні поля, прапорець, перемикач і повзунок показують «заборонено». */
function DisabledFieldRows() {
  const t = useCursorsT()
  const options = [{ value: "uah", label: t("sample.optionUah") }]
  return (
    <>
      <Row label={t("disabled.input")} cursor="not-allowed">
        <Input
          disabled
          aria-label={t("disabled.input")}
          defaultValue={t("sample.inputValue")}
          className="w-48"
          {...sample("not-allowed")}
        />
      </Row>
      <Row label={t("disabled.textarea")} cursor="not-allowed">
        <Textarea
          disabled
          aria-label={t("disabled.textarea")}
          defaultValue={t("sample.textareaValue")}
          className="w-48"
          {...sample("not-allowed")}
        />
      </Row>
      <Row label={t("disabled.select")} cursor="not-allowed">
        <Select items={options} defaultValue="uah" disabled>
          <SelectTrigger
            aria-label={t("disabled.select")}
            {...sample("not-allowed")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Row label={t("disabled.checkbox")} cursor="not-allowed">
        <Toggle
          id="cursor-check-off"
          kind="checkbox"
          cursor="not-allowed"
          label={t("sample.checkbox")}
          disabled
          defaultChecked
        />
      </Row>
      <Row label={t("disabled.switch")} cursor="not-allowed">
        <Toggle
          id="cursor-switch-off"
          kind="switch"
          cursor="not-allowed"
          label={t("sample.switch")}
          disabled
        />
      </Row>
      <Row label={t("disabled.slider")} cursor="not-allowed">
        {/* Ширину дає обгортка: корінь повзунка бере всю ширину свого контейнера. */}
        <div className="w-40">
          <Slider
            disabled
            defaultValue={[40]}
            thumbLabel={t("sample.slider")}
            {...sample("not-allowed")}
          />
        </div>
      </Row>
    </>
  )
}

/** Позначка перед вимкненим полем показує те саме, що й поле. Вимкнене поле вибору — на сторінці «Вибір». */
function DisabledGroupRow() {
  const t = useCursorsT()
  return (
    <Row label={t("disabled.group")} cursor="not-allowed">
      <InputGroup className="w-48">
        <InputGroupAddon {...sample("not-allowed")}>
          <Hash aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          disabled
          aria-label={t("disabled.group")}
          defaultValue={t("sample.addonValue")}
        />
      </InputGroup>
    </Row>
  )
}

export function DisabledSection() {
  const t = useCursorsT()
  return (
    <Section
      title={t("disabled.title")}
      description={t("disabled.description")}
    >
      <Rows>
        <DisabledActionRows />
        <DisabledFieldRows />
        <DisabledGroupRow />
        <Row label={t("disabled.readOnlyCheckbox")} cursor="default">
          <Toggle
            id="cursor-check-read"
            kind="checkbox"
            cursor="default"
            label={t("sample.checkbox")}
            readOnly
            defaultChecked
          />
        </Row>
      </Rows>
    </Section>
  )
}

export function OtherSection() {
  const t = useCursorsT()
  return (
    <Section title={t("other.title")} description={t("other.description")}>
      <Rows>
        <Row label={t("other.text")} cursor="text">
          <Input
            aria-label={t("other.text")}
            defaultValue={t("sample.inputValue")}
            className="w-48"
            {...sample("text")}
          />
        </Row>
        <Row label={t("other.readOnly")} cursor="text">
          <Input
            readOnly
            aria-label={t("other.readOnly")}
            defaultValue={t("sample.inputValue")}
            className="w-48"
            {...sample("text")}
          />
        </Row>
        <Row label={t("other.grab")} cursor="grab">
          <div
            draggable
            className="rounded-md border border-dashed border-input px-3 py-1.5 select-none"
            {...sample("grab")}
          >
            {t("sample.drag")}
          </div>
        </Row>
        <Row label={t("other.resize")} cursor="col-resize">
          {/* Лише вигляд межі з її курсором: справжня межа має фокус, значення й клавіші. */}
          <div
            aria-hidden="true"
            className="h-8 w-2 cursor-col-resize rounded-full bg-input"
            {...sample("col-resize")}
          />
        </Row>
      </Rows>
    </Section>
  )
}
