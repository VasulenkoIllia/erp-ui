/**
 * Останній власник компанії в моках (ADR-0127): дія, після якої в компанії не лишилось би людини з усіма правами, —
 * 409 `last_owner`. Таких дій дві: видалити свій акаунт (`lib/mock-me`) і забрати права в ролі, яку маєш сам
 * (`lib/mock-team`). Заблокувати, вилучити власника чи змінити його ролі може лише той, хто сам має всі права, тож
 * там власник лишається. Сервер проекту перевіряє правило в тій самій транзакції, що й дію.
 */
import { mockBlocked } from "@/registry/lib/mock-account"
import {
  mockPermissionsIn,
  readMockCompanyRoles,
  readMockUserRoles,
  withCompanyRole,
  type MockCompanyRolesState,
} from "@/registry/lib/mock-company-roles"
import { mockCompanyIdsOf } from "@/registry/lib/mock-scope"
import {
  errorResponse,
  isMockCompanyMember,
  mockUsersList,
  type MockUser,
} from "@/registry/lib/mock-server"
import type { MockRole } from "@/registry/lib/mock-team"

const EVERY_RIGHT = "*"

const lastOwner = () =>
  errorResponse(409, {
    code: "last_owner",
    message: "The company would be left without a person with full access",
  })

const membersOf = (companyId: string | null) =>
  mockUsersList().filter((user) => isMockCompanyMember(user, companyId))

/** Чи є серед людей власник: має в компанії всі права й не заблокований. */
function hasOwner(
  people: readonly MockUser[],
  companyId: string | null,
  roles: MockCompanyRolesState = readMockCompanyRoles(),
): boolean {
  const assigned = readMockUserRoles()
  return people.some(
    (user) =>
      mockBlocked(user) === null &&
      mockPermissionsIn(user, companyId, assigned, roles).includes(EVERY_RIGHT),
  )
}

/** Роль стане такою, як `next`: 409, якщо власника в компанії тоді не буде; `null` — можна. */
export function lastOwnerOfRole(
  companyId: string | null,
  next: MockRole,
): Response | null {
  const people = membersOf(companyId)
  const roles = readMockCompanyRoles()
  return hasOwner(people, companyId, roles) &&
    !hasOwner(people, companyId, withCompanyRole(roles, companyId, next))
    ? lastOwner()
    : null
}

/**
 * Людина видаляє свій акаунт: 409, якщо хоч одна її компанія лишилась би з людьми, але без власника. Хто працює в
 * компанії сам, той акаунт видалити може: лишати її нікому.
 */
export function lastOwnerLeaving(user: MockUser): Response | null {
  const isAbandoned = (companyId: string | null) => {
    const others = membersOf(companyId).filter(({ id }) => id !== user.id)
    return (
      others.length > 0 &&
      hasOwner([user], companyId) &&
      !hasOwner(others, companyId)
    )
  }
  return mockCompanyIdsOf(user).some(isAbandoned) ? lastOwner() : null
}
