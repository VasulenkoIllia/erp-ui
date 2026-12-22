import { useState } from "react"

import { SegmentedControl } from "@/registry/erp/segmented-control"
import { SessionList, type SessionItem } from "@/registry/erp/session-list"
import { SessionTimeout } from "@/registry/erp/session-timeout"
import type { AuthFormFailure } from "@/registry/lib/auth-failure"
import { markActivity } from "@/registry/lib/session"
import { Button } from "@/registry/ui/button"

import { Section } from "./Section"
import { demoSessions, useLightAccessT, wait } from "./light-access-model"

const VIEWS = [
  "own",
  "failing",
  "loading",
  "error",
  "admin",
  "denied",
  "empty",
] as const
type View = (typeof VIEWS)[number]

export function SessionsSection() {
  const t = useLightAccessT()
  const [view, setView] = useState<View>("own")
  const [sessions, setSessions] = useState(demoSessions)
  const end = async (): Promise<AuthFormFailure | undefined> => {
    await wait()
    return view === "failing" ? { kind: "server" } : undefined
  }
  // «Перечитати список»: у проекті — новий запит сесій.
  const reload = async (ended: SessionItem | null) => {
    await wait()
    setSessions((current) =>
      current.filter((s) => (ended ? s.id !== ended.id : s.current)),
    )
  }
  const forOthers = view === "admin" || view === "denied"
  const shown = {
    own: sessions,
    failing: sessions,
    loading: undefined,
    error: undefined,
    admin: sessions,
    denied: sessions,
    empty: [],
  }[view]

  return (
    <Section
      title={t("sessions.title")}
      description={t("sessions.description")}
    >
      <SegmentedControl<View>
        aria-label={t("sessions.view")}
        value={view}
        onValueChange={setView}
        options={VIEWS.map((value) => ({
          value,
          label: t(`sessions.views.${value}`),
        }))}
      />
      <SessionList
        owner={forOthers || view === "empty" ? "other" : "self"}
        showUser={forOthers}
        sessions={shown}
        isError={view === "error"}
        onRetry={() => {
          setView("own")
        }}
        deniedReason={
          view === "denied" ? t("sessions.deniedReason") : undefined
        }
        onEnd={end}
        onEndOthers={forOthers || view === "empty" ? undefined : end}
        onEnded={reload}
      />
    </Section>
  )
}

const WARN_SECONDS = 60
const TIMEOUTS = ["idle", "session", "failing"] as const
type Timeout = (typeof TIMEOUTS)[number]

export function TimeoutSection() {
  const t = useLightAccessT()
  const [active, setActive] = useState<Timeout>()
  const [expiresAt, setExpiresAt] = useState<string>()
  const [result, setResult] = useState<string>()
  const finish = (text: string) => {
    setActive(undefined)
    setResult(text)
  }
  return (
    <Section title={t("timeout.title")} description={t("timeout.description")}>
      <div className="flex flex-wrap gap-2">
        {TIMEOUTS.map((kind) => (
          <Button
            key={kind}
            variant="outline"
            onClick={() => {
              // Людина щойно натиснула: у проекті це позначає сам автовихід, що стоїть увесь час.
              markActivity()
              setExpiresAt(
                new Date(Date.now() + WARN_SECONDS * 1000).toISOString(),
              )
              setActive(kind)
              setResult(undefined)
            }}
          >
            {t(`timeout.kinds.${kind}`)}
          </Button>
        ))}
      </div>
      <p role="status" className="text-sm">
        {result}
      </p>
      {active ? (
        <SessionTimeout
          idleMinutes={active === "session" ? null : 1}
          expiresAt={active === "session" ? expiresAt : null}
          warnSeconds={WARN_SECONDS}
          onExtend={async () => {
            await wait()
            finish(t("timeout.extended"))
          }}
          onSignOut={async () => {
            await wait()
            if (active === "failing") throw new TypeError("Failed to fetch")
            finish(t("timeout.signedOut"))
          }}
          onExpire={() => {
            finish(t("timeout.expired"))
          }}
        />
      ) : null}
    </Section>
  )
}
