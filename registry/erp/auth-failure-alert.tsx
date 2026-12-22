import { Alert, AlertDescription } from "@/registry/ui/alert"

/** Причина відмови над полями форми входу, коду чи підтвердження (`authFailureText`); без тексту — нічого. */
export function AuthFailureAlert({ text }: { text: string | undefined }) {
  return text ? (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  ) : null
}
