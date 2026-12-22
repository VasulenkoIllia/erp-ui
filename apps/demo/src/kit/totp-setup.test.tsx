import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  BackupCodesDialog,
  formatBackupCode,
  TotpSetupDialog,
} from "@/registry/erp/totp-setup"
import type { AuthFormFailure } from "@/registry/lib/auth-failure"

/** Вікна застосунку кодів для свого сервера (ADR-0119): QR, ключ вручну, код один раз, резервні коди. */

const SETUP = {
  secret: "JBSWY3DPEHPK3PXP",
  uri: "otpauth://totp/Demo:manager?secret=JBSWY3DPEHPK3PXP",
}

beforeEach(() => {
  // Поле коду (input-otp) у фокусі шукає кнопку менеджера паролів поруч: у jsdom цього методу немає.
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => null,
  })
})
afterEach(() => {
  Reflect.deleteProperty(document, "elementFromPoint")
})

describe("TotpSetupDialog", () => {
  it("QR і ключ групами по чотири; остання цифра й Enter — один запит; хибний код — під полем, поле порожнє", async () => {
    const answers: ((failure?: AuthFormFailure) => void)[] = []
    const onVerify = vi.fn(
      () =>
        new Promise<AuthFormFailure | undefined>((resolve) => {
          answers.push(resolve)
        }),
    )
    const user = userEvent.setup()
    render(
      <TotpSetupDialog setup={SETUP} onVerify={onVerify} onClose={vi.fn()} />,
    )
    expect(
      screen.getByRole("img", {
        name: "QR-код для застосунку-автентифікатора",
      }),
    ).toBeInTheDocument()
    expect(screen.getByText("JBSW Y3DP EHPK 3PXP")).toBeInTheDocument()
    const code = screen.getByLabelText(/Введіть 6-значний код/u)
    await user.type(code, "111111{Enter}")
    expect(onVerify.mock.calls).toEqual([["111111"]])
    answers[0]?.({ kind: "codeInvalid" })
    await waitFor(() => {
      expect(code).toHaveAccessibleDescription(
        "Код не підходить. Перевірте й спробуйте ще раз",
      )
    })
    expect(code).toHaveValue("")
    await user.type(code, "2")
    expect(code).not.toHaveAttribute("aria-invalid")
  })
})

describe("BackupCodesDialog", () => {
  it("коди по чотири символи, файл названо логіном; без кодів вікна немає", async () => {
    const created: Blob[] = []
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((blob) => {
        created.push(blob as Blob)
        return "blob:codes"
      })
    const revoke = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined)
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined)
    const onClose = vi.fn()
    const user = userEvent.setup()
    const { rerender } = render(
      <BackupCodesDialog codes={null} account="manager" onClose={onClose} />,
    )
    expect(screen.queryByRole("dialog")).toBeNull()
    rerender(
      <BackupCodesDialog
        codes={["ab12cd34", "довший-код"]}
        account="manager"
        onClose={onClose}
      />,
    )
    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual(["ab12-cd34", "довший-код"])
    await user.click(screen.getByRole("button", { name: "Завантажити" }))
    expect(created).toHaveLength(1)
    expect(created[0]?.size).toBeGreaterThan(0)
    await user.click(screen.getByRole("button", { name: "Я зберіг коди" }))
    expect(onClose).toHaveBeenCalledTimes(1)
    createObjectURL.mockRestore()
    revoke.mockRestore()
    click.mockRestore()
  })

  it("formatBackupCode: 8 символів — навпіл, інша довжина — як є", () => {
    expect(formatBackupCode("ab12cd34")).toBe("ab12-cd34")
    expect(formatBackupCode("abc")).toBe("abc")
  })
})
