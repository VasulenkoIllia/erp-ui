import { useErpAuthProvider } from "@/registry/erp/auth-layout"
import {
  ReauthPrompt,
  useReauthPrompt,
  type ReauthProof,
} from "@/registry/erp/reauth-prompt"
import { useMe } from "@/registry/hooks/use-me"
import { isApiError } from "@/registry/lib/api"
import { isReauthRequired } from "@/registry/lib/auth"
import type { AuthFormFailure } from "@/registry/lib/auth-failure"

/** Перевірка на сервері кіта (`POST /auth/reauth`) і чи є в людини застосунок кодів. */
function useKitReauth() {
  const provider = useErpAuthProvider()
  const { data: me } = useMe()
  return {
    hasTotp: me?.factors.includes("totp") ?? false,
    onConfirm: async (
      proof: ReauthProof,
    ): Promise<AuthFormFailure | undefined> => {
      try {
        await provider.reauthenticate(
          "code" in proof ? { method: "totp", code: proof.code } : proof,
        )
        return undefined
      } catch (error) {
        if (isApiError(error) && error.fieldErrors?.password)
          return { kind: "credentials" }
        throw error
      }
    },
  }
}

/**
 * Повторне підтвердження перед чутливою дією (ADR-0010): показати пароль зі сховища, змінити 2FA
 * чи email, видалити акаунт. Сервер відповідає 403 `reauth_required` — `guard` відкриває діалог
 * (пароль або код застосунку) і після підтвердження повторює дію один раз.
 *
 *   const { guard, dialog } = useReauth()
 *   await guard(() => auth.deleteAccount())
 *   return <>{…}{dialog}</>
 *
 * Діалог і `guard` — з `erp/reauth-prompt`; там же вони для проекту зі своїм сервером (ADR-0119).
 */
export function useReauth() {
  return useReauthPrompt({ needsReauth: isReauthRequired, ...useKitReauth() })
}

export function ReauthDialog(props: {
  open: boolean
  onConfirmed: () => void
  onCancel: () => void
}) {
  return <ReauthPrompt {...props} {...useKitReauth()} />
}
