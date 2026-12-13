import { useCallback } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"

import { useMe } from "@/hooks/use-me"
import { permissionScope } from "@/lib/roles"

import { useDealsT } from "../use-deals-t"

type Entity = "deal" | "lead"
type Saved = { readonly responsibleId?: string | null }

/** Людина бачить лише свої записи ресурсу (`read:own`, ADR-0039). Профілю немає — не знаємо, тож «ні». */
export function useSeesOwnOnly(resource: string): boolean {
  const { data: me } = useMe()
  return me
    ? permissionScope(me.permissions, resource, "read") === "own"
    : false
}

/**
 * Збережений запис людині вже не видно (ADR-0039): на «Свої» вона передала угоду чи лід колезі, зняла
 * відповідального чи створила на колегу. Тоді сповіщення й `true`: картки їй не відкрити. Бекенд без поля
 * відповідального (`undefined` у відповіді) записів не передає.
 */
export function useAnnounceHandover(entity: Entity, resource: string) {
  const t = useDealsT()
  const { data: me } = useMe()
  const seesOwnOnly = useSeesOwnOnly(resource)
  return useCallback(
    (saved: Saved) => {
      if (!seesOwnOnly || saved.responsibleId === undefined) return false
      if (saved.responsibleId === me?.id) return false
      toast.info(t(entity === "deal" ? "deal.transferred" : "lead.transferred"))
      return true
    },
    [t, me?.id, seesOwnOnly, entity],
  )
}

/** Після збереження на картці: невидимий запис — до списку, а не «не знайдено». */
export function useLeaveAfterHandover(
  entity: Entity,
  resource: string,
  listPath: string,
) {
  const announce = useAnnounceHandover(entity, resource)
  const navigate = useNavigate()
  return (saved: Saved) => {
    if (announce(saved)) void navigate(listPath)
  }
}
