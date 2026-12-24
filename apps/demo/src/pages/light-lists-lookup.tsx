import { useId, useState, type ReactNode } from "react"

import { PinButton } from "@/registry/erp/pin-button"
import { RecordLookup } from "@/registry/erp/record-lookup"
import { SegmentedControl } from "@/registry/erp/segmented-control"
import type { RequestFailure } from "@/registry/lib/request-failure"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/registry/ui/field"

import { Section } from "./Section"
import {
  clientById,
  CLIENTS,
  createClient,
  messageFailure,
  PIN_LIMIT,
  SOURCE_MODES,
  useLightListsT,
  wait,
  type Client,
  type SourceMode,
} from "./light-lists-model"

const KNOWN_CLIENT_ID = 3
const LOADED_CLIENT_ID = 12
/** Запису з таким `id` «сервер» не має: його видалили. */
const DELETED_CLIENT_ID = 999

/** Клієнт рахунку: пошук на «сервері», «Створити «…»», стани списку. */
export function LookupSection() {
  const t = useLightListsT()
  const id = useId()
  const [mode, setMode] = useState<SourceMode>("works")
  const [client, setClient] = useState<Client | null>(null)
  const [created, setCreated] = useState<string>()
  const create = async (name: string) => {
    const next = await createClient(name || t("lookup.newName"))
    setClient(next)
    setCreated(t("lookup.created", { name: next.name }))
  }
  return (
    <Section title={t("lookup.title")} description={t("lookup.description")}>
      <SegmentedControl<SourceMode>
        aria-label={t("lookup.modeLabel")}
        value={mode}
        onValueChange={setMode}
        options={SOURCE_MODES.map((value) => ({
          value,
          label: t(`lookup.modes.${value}`),
        }))}
      />
      <Field className="max-w-md">
        <FieldLabel htmlFor={id}>{t("lookup.client")}</FieldLabel>
        <RecordLookup
          id={id}
          source={CLIENTS[mode]}
          label={t("lookup.client")}
          value={client?.id ?? null}
          record={client}
          onValueChange={(_, record) => {
            setClient(record)
            setCreated(undefined)
          }}
          clearable
          create={{
            onCreate: (name) => {
              void create(name)
            },
          }}
        />
        <FieldDescription>{t("lookup.hint")}</FieldDescription>
      </Field>
      <p role="status" className="text-sm">
        {created}
      </p>
    </Section>
  )
}

function StateField({
  label,
  isInvalid,
  children,
}: {
  label: string
  isInvalid?: boolean
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children(id)}
    </Field>
  )
}

/** Стани поля: звідки підпис значення, без права створювати, помилка, лише читання, вимкнено. */
export function LookupStatesSection() {
  const t = useLightListsT()
  const errorId = useId()
  const [values, setValues] = useState<Record<string, number | null>>({
    known: KNOWN_CLIENT_ID,
    loaded: LOADED_CLIENT_ID,
    missing: DELETED_CLIENT_ID,
    failed: LOADED_CLIENT_ID,
    denied: null,
    invalid: null,
    readOnly: KNOWN_CLIENT_ID,
    disabled: KNOWN_CLIENT_ID,
  })
  const field = (key: string, id: string) => ({
    id,
    source: CLIENTS.works,
    label: t(`states.${key}` as "states.known"),
    value: values[key] ?? null,
    onValueChange: (next: number | null) => {
      setValues((now) => ({ ...now, [key]: next }))
    },
  })
  return (
    <Section title={t("states.title")} description={t("states.description")}>
      <div className="@container">
        <div className="grid gap-4 @xl:grid-cols-2">
          <StateField label={t("states.known")}>
            {(id) => (
              <RecordLookup
                {...field("known", id)}
                record={clientById(KNOWN_CLIENT_ID)}
                clearable
              />
            )}
          </StateField>
          <StateField label={t("states.loaded")}>
            {(id) => <RecordLookup {...field("loaded", id)} />}
          </StateField>
          <StateField label={t("states.missing")}>
            {(id) => <RecordLookup {...field("missing", id)} />}
          </StateField>
          <StateField label={t("states.failed")}>
            {(id) => (
              <RecordLookup {...field("failed", id)} source={CLIENTS.failing} />
            )}
          </StateField>
          <StateField label={t("states.denied")}>
            {(id) => (
              <RecordLookup
                {...field("denied", id)}
                create={{
                  onCreate: () => undefined,
                  deniedReason: t("states.deniedReason"),
                }}
              />
            )}
          </StateField>
          <StateField label={t("states.invalid")} isInvalid>
            {(id) => (
              <>
                <RecordLookup
                  {...field("invalid", id)}
                  aria-invalid
                  aria-describedby={errorId}
                />
                <FieldError id={errorId}>{t("states.required")}</FieldError>
              </>
            )}
          </StateField>
          <StateField label={t("states.readOnly")}>
            {(id) => (
              <RecordLookup
                {...field("readOnly", id)}
                record={clientById(KNOWN_CLIENT_ID)}
                readOnly
              />
            )}
          </StateField>
          <StateField label={t("states.disabled")}>
            {(id) => (
              <RecordLookup
                {...field("disabled", id)}
                record={clientById(KNOWN_CLIENT_ID)}
                disabled
              />
            )}
          </StateField>
        </div>
      </div>
    </Section>
  )
}

const PIN_KINDS = ["works", "limit", "offline"] as const
type PinKind = (typeof PIN_KINDS)[number]

/** Закріплення в шапці картки: збережено, межа проекту, збій мережі. */
export function PinSection() {
  const t = useLightListsT()
  const [isPinned, setPinned] = useState(false)
  const save = async (
    kind: PinKind,
    next: boolean,
  ): Promise<RequestFailure | undefined> => {
    await wait()
    if (kind === "offline") throw new TypeError("Failed to fetch")
    if (kind === "limit")
      return messageFailure(t("invoices.pinLimit", { max: PIN_LIMIT }))
    setPinned(next)
    return undefined
  }
  return (
    <Section title={t("pin.title")} description={t("pin.description")}>
      <ul className="grid gap-3">
        {PIN_KINDS.map((kind) => (
          <li key={kind} className="flex flex-wrap items-center gap-3">
            <PinButton
              recordId={kind}
              pinned={kind === "works" && isPinned}
              name={t(`pin.kinds.${kind}`)}
              variant="button"
              onPinnedChange={(next) => save(kind, next)}
            />
            <span className="text-sm">{t(`pin.kinds.${kind}`)}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}
