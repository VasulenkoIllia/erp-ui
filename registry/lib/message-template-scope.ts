/**
 * Для яких записів шаблон листа і які змінні там є (UI12, ADR-0128): проект описує їх для екрана шаблонів.
 *
 *   const scopes = [{ resource: "invoices", label: t("invoices"), variables: (language) => sampleGroups(language) }]
 */
import type { Language } from "@/registry/lib/i18n-core"
import {
  letterValuesOf,
  type LetterVariableGroup,
} from "@/registry/lib/letter-variables"

export interface MessageTemplateScope {
  /** Ресурс записів; `null` — «Для будь-яких»: без свого опису змінні там ті, що є в усіх інших. */
  readonly resource: string | null
  /** Назва мовою інтерфейсу: «Рахунки». */
  readonly label: string
  /** Змінні зі значеннями-прикладами мовою листа. */
  readonly variables: (language: Language) => readonly LetterVariableGroup[]
}

/** Змінні, які є для записів кожного ресурсу: лише їх може мати шаблон «Для будь-яких». */
export function commonGroups(
  scopes: readonly MessageTemplateScope[],
  language: Language,
): readonly LetterVariableGroup[] {
  const [first = [], ...rest] = scopes.map(({ variables }) =>
    variables(language),
  )
  const known = rest.map((groups) => letterValuesOf(groups))
  return first
    .map((group) => ({
      ...group,
      variables: group.variables.filter(({ key }) =>
        known.every((values) => Object.hasOwn(values, key)),
      ),
    }))
    .filter(({ variables }) => variables.length)
}

/** Змінні ресурсу мовою шаблону; проект не описав ресурсу — `null`, і мітки перевірити ні з чим. */
export function groupsFor(
  scopes: readonly MessageTemplateScope[],
  resource: string | null,
  language: Language,
): readonly LetterVariableGroup[] | null {
  const scope = scopes.find((item) => item.resource === resource)
  return scope ? scope.variables(language) : null
}
