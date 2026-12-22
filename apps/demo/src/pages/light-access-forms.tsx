import { useState } from "react"

import { ChallengeForm } from "@/registry/erp/challenge-form"
import {
  ReauthPrompt,
  useReauthPrompt,
  type ReauthProof,
} from "@/registry/erp/reauth-prompt"
import { BackupCodesDialog, TotpSetupDialog } from "@/registry/erp/totp-setup"
import { isReauthCancelled } from "@/registry/lib/auth-failure"
import type { Challenge } from "@/registry/lib/auth-core"
import { Badge } from "@/registry/ui/badge"
import { Button } from "@/registry/ui/button"

import { Section } from "./Section"
import {
  BACKUP_CODES,
  BLOCKED_CODE,
  checkCode,
  checkPassword,
  DEMO_BACKUP_CODE,
  DEMO_CODE,
  DEMO_PASSWORD,
  isReauthNeeded,
  LIMIT_CODE,
  OFFLINE_CODE,
  ReauthNeededError,
  TOTP_SETUP,
  useLightAccessT,
  wait,
} from "./light-access-model"

/** Без SMS, листів і ключів: застосунок і резервні коди, як у проекті зі своїм сервером. */
const TOTP_CHALLENGE: Challenge = {
  method: "totp",
  methods: ["totp", "backup_code"],
  secondFactor: true,
}

const confirmProof = (proof: ReauthProof) =>
  "code" in proof ? checkCode(proof.code) : checkPassword(proof.password)

/** Дія, на яку «сервер» спершу просить підтвердження, а повтор після нього виконує. */
function useGuardedAction(hasTotp: boolean) {
  const { guard, dialog } = useReauthPrompt({
    needsReauth: isReauthNeeded,
    hasTotp,
    onConfirm: confirmProof,
  })
  const run = () => {
    let isRepeated = false
    return guard(async () => {
      await wait()
      if (isRepeated) return
      isRepeated = true
      throw new ReauthNeededError("reauth_required")
    })
  }
  return { run, dialog }
}

export function ReauthSection() {
  const t = useLightAccessT()
  const [result, setResult] = useState<string>()
  const [open, setOpen] = useState(false)
  const { run, dialog } = useGuardedAction(true)
  return (
    <Section title={t("reauth.title")} description={t("reauth.description")}>
      <ul className="list-disc space-y-1 pl-4 text-sm">
        <li>{t("reauth.password", { password: DEMO_PASSWORD })}</li>
        <li>{t("reauth.code", { code: DEMO_CODE })}</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => {
            run().then(
              () => {
                setResult(t("reauth.shown"))
              },
              (error: unknown) => {
                if (!isReauthCancelled(error)) throw error
                setResult(t("reauth.cancelled"))
              },
            )
          }}
        >
          {t("reauth.guarded")}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setOpen(true)
          }}
        >
          {t("reauth.direct")}
        </Button>
      </div>
      <p role="status" className="text-sm">
        {result}
      </p>
      {dialog}
      <ReauthPrompt
        open={open}
        onConfirm={confirmProof}
        onConfirmed={() => {
          setOpen(false)
          setResult(t("reauth.shown"))
        }}
        onCancel={() => {
          setOpen(false)
          setResult(t("reauth.cancelled"))
        }}
      />
    </Section>
  )
}

export function ChallengeSection() {
  const t = useLightAccessT()
  const [attempt, setAttempt] = useState(0)
  const [isDone, setIsDone] = useState(false)
  return (
    <Section
      title={t("challenge.title")}
      description={t("challenge.description")}
    >
      <ul className="list-disc space-y-1 pl-4 text-sm">
        <li>
          {t("challenge.valid", { code: DEMO_CODE, backup: DEMO_BACKUP_CODE })}
        </li>
        <li>{t("challenge.limit", { code: LIMIT_CODE })}</li>
        <li>{t("challenge.blocked", { code: BLOCKED_CODE })}</li>
        <li>{t("challenge.offline", { code: OFFLINE_CODE })}</li>
      </ul>
      {isDone ? (
        <div className="space-y-3">
          <p role="status" className="text-sm">
            {t("challenge.done")}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setIsDone(false)
            }}
          >
            {t("challenge.again")}
          </Button>
        </div>
      ) : (
        <div className="max-w-sm rounded-lg border p-4">
          <ChallengeForm
            key={attempt}
            challenge={TOTP_CHALLENGE}
            trustedDeviceDays={30}
            onVerify={async (_method, code) => {
              const failure = await checkCode(code)
              if (!failure) setIsDone(true)
              return failure
            }}
            onRestart={() => {
              setAttempt((current) => current + 1)
            }}
          />
        </div>
      )}
    </Section>
  )
}

export function TotpSection() {
  const t = useLightAccessT()
  const [isOn, setIsOn] = useState(false)
  const [isSetupOpen, setIsSetupOpen] = useState(false)
  const [codes, setCodes] = useState<string[] | null>(null)
  const { run, dialog } = useGuardedAction(isOn)
  /** І увімкнення, і вимкнення — чутливі: з чужої відкритої сесії інакше прив'яжуть свій застосунок. */
  const guarded = (action: () => void) => () => {
    run().then(action, (error: unknown) => {
      if (!isReauthCancelled(error)) throw error
    })
  }
  return (
    <Section title={t("totp.title")} description={t("totp.description")}>
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={isOn ? "success" : "secondary"}>
          {isOn ? t("totp.on") : t("totp.off")}
        </Badge>
        {isOn ? (
          <Button
            variant="outline"
            onClick={guarded(() => {
              setIsOn(false)
            })}
          >
            {t("totp.disable")}
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={guarded(() => {
              setIsSetupOpen(true)
            })}
          >
            {t("totp.enable")}
          </Button>
        )}
      </div>
      {isSetupOpen ? (
        <TotpSetupDialog
          setup={TOTP_SETUP}
          onVerify={async (code) => {
            const failure = await checkCode(code)
            if (failure) return failure
            setIsSetupOpen(false)
            setIsOn(true)
            setCodes(BACKUP_CODES)
            return undefined
          }}
          onClose={() => {
            setIsSetupOpen(false)
          }}
        />
      ) : null}
      <BackupCodesDialog
        codes={codes}
        account="manager"
        onClose={() => {
          setCodes(null)
        }}
      />
      {dialog}
    </Section>
  )
}
