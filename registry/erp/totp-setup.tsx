import * as React from "react"
import { DownloadIcon } from "lucide-react"

import { AuthFailureAlert } from "@/registry/erp/auth-failure-alert"
import { CodeField } from "@/registry/erp/code-field"
import { CopyButton } from "@/registry/erp/copy-button"
import { QrCode } from "@/registry/erp/qr-code"
import {
  authFailureText,
  isFieldFailure,
  useAuthRequest,
} from "@/registry/hooks/use-auth-request"
import { formatMinutesSeconds } from "@/registry/hooks/use-countdown"
import type { AuthFormResult } from "@/registry/lib/auth-failure"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukSecurity } from "@/registry/lib/i18n-uk-security"
import { ukSignIn } from "@/registry/lib/i18n-uk-sign-in"
import { Button } from "@/registry/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/registry/ui/dialog"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Застосунок кодів (TOTP) без ra-core й провайдера входу (ADR-0119): вікно з QR і полем коду та вікно резервних
 * кодів. Запити робить проект; кнопки «Увімкнути» й «Вимкнути» — теж його. `erp/factor-setup` ставить ті самі вікна
 * на вхід кіта.
 *
 *   {setup ? (
 *     <TotpSetupDialog
 *       setup={setup}                          // { secret, uri } зі свого сервера
 *       onVerify={async (code) => {
 *         const res = await postTotp(code)
 *         if (!res.ok) return { kind: "codeInvalid" }
 *         setSetup(null)
 *         setBackupCodes((await res.json()).backupCodes)
 *       }}
 *       onClose={() => setSetup(null)}
 *     />
 *   ) : null}
 *   <BackupCodesDialog codes={backupCodes} account={me.login} onClose={() => setBackupCodes(null)} />
 */

const TOTP_LENGTH = 6

/** «ab12cd34» → «ab12-cd34»: легше читати й переписувати; код іншої довжини — як є. */
export function formatBackupCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

export interface TotpSetupDialogProps {
  setup: {
    /** Ключ base32 для введення вручну. */
    secret: string
    /** `otpauth://totp/…` — вміст QR-коду. */
    uri: string
  }
  /** Перевірити код на сервері; після успіху вікно закриває проект. */
  onVerify: (code: string) => AuthFormResult
  onClose: () => void
  /** Вкладений діалог повторного підтвердження. */
  children?: React.ReactNode
}

/** Нове вікно відкривають з новим `setup`; закрите — прибирають з дерева. */
export function TotpSetupDialog({
  setup,
  onVerify,
  onClose,
  children,
}: TotpSetupDialogProps) {
  const t = useErpUiT(ukSecurity, ukSignIn)
  const id = React.useId()
  const [code, setCode] = React.useState("")
  const { busy, failure, secondsLeft, run, clear } = useAuthRequest()
  const codeError = isFieldFailure(failure)
    ? t("auth.challenge.invalidCode")
    : undefined
  const verify = async (value: string) => {
    if (secondsLeft > 0) return
    const outcome = await run(() => onVerify(value))
    if (outcome === "failed") setCode("")
  }
  const secret = setup.secret.replace(/(.{4})/g, "$1 ").trim()

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            // Діалог через портал: подія не має дійти до форми, у якій він стоїть у дереві React.
            event.stopPropagation()
            void verify(code)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("auth.factors.totp.title")}</DialogTitle>
            <DialogDescription>{t("auth.factors.totp.scan")}</DialogDescription>
          </DialogHeader>
          <QrCode
            value={setup.uri}
            label={t("auth.factors.totp.qrLabel")}
            className="mx-auto"
          />
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              {t("auth.factors.totp.manual")}
            </p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-md bg-muted px-2 py-1.5 font-mono text-sm break-all">
                {secret}
              </code>
              <CopyButton
                value={setup.secret}
                label={t("auth.factors.totp.copySecret")}
              />
            </div>
          </div>
          <AuthFailureAlert
            text={
              failure && !codeError ? authFailureText(t, failure) : undefined
            }
          />
          <CodeField
            id={`${id}-code`}
            label={t("auth.factors.totp.enterCode")}
            length={TOTP_LENGTH}
            value={code}
            error={codeError}
            onChange={(value) => {
              setCode(value)
              if (codeError) clear()
            }}
            onComplete={(value) => {
              void verify(value)
            }}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("auth.account.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={busy || secondsLeft > 0 || code.length < TOTP_LENGTH}
            >
              {busy ? <Spinner aria-hidden /> : null}
              {t("auth.challenge.verify")}
              {secondsLeft > 0 ? (
                <span aria-hidden className="tabular-nums">
                  {formatMinutesSeconds(secondsLeft)}
                </span>
              ) : null}
            </Button>
          </DialogFooter>
        </form>
        {children}
      </DialogContent>
    </Dialog>
  )
}

export interface BackupCodesProps {
  /** Щойно створені коди; null — вікно закрите. */
  codes: readonly string[] | null
  /** Логін чи email: у заголовку файла з кодами. */
  account: string
  onClose: () => void
}

/** Нові резервні коди — показуємо один раз: копіювати, завантажити, «Я зберіг коди». */
export function BackupCodesDialog({
  codes,
  account,
  onClose,
}: BackupCodesProps) {
  const t = useErpUiT(ukSecurity, ukSignIn)
  const formatted = (codes ?? []).map(formatBackupCode)
  const text = [
    t("auth.factors.backup.fileTitle", { account }),
    "",
    ...formatted,
    "",
  ].join("\n")

  return (
    <Dialog
      open={codes !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("auth.factors.backup.dialogTitle")}</DialogTitle>
          <DialogDescription>
            {t("auth.factors.backup.dialogDescription")}
          </DialogDescription>
        </DialogHeader>
        <ul
          aria-label={t("auth.factors.backup.listLabel")}
          className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3 font-mono text-sm"
        >
          {formatted.map((code) => (
            <li key={code} className="text-center tabular-nums">
              {code}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <CopyButton
            value={formatted.join("\n")}
            label={t("auth.factors.backup.copy")}
            variant="outline"
            showLabel
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([text], { type: "text/plain;charset=utf-8" }),
              )
              const link = document.createElement("a")
              link.href = url
              link.download = "backup-codes.txt"
              link.click()
              URL.revokeObjectURL(url)
            }}
          >
            <DownloadIcon aria-hidden />
            {t("auth.factors.backup.download")}
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t("auth.factors.backup.done")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
