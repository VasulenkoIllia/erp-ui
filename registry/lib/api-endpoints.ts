/**
 * Усі адреси контракту кіта одним об'єктом (ADR-0109): метод, шлях, схема тіла, схема відповіді й ADR.
 * З нього складається довідник `docs/erp-ui/API.md`; сервер на TypeScript бере звідси адреси й ті самі схеми.
 *
 * Застосунок цього файла не імпортує: клієнти й моки беруть свою карту зі свого файла контракту. Адреси
 * модуля зі своїм тілом лежать у його `contract.ts` (`<МОДУЛЬ>_ENDPOINTS`), бо модулі ставляться окремо.
 */
import { ACCOUNT_ENDPOINTS } from "@/registry/lib/account"
import { AUDIT_ENDPOINTS } from "@/registry/lib/audit"
import { AUTH_ENDPOINTS } from "@/registry/lib/auth-core"
import { COMPANY_ENDPOINTS } from "@/registry/lib/company"
import type { EndpointMap } from "@/registry/lib/endpoints"
import { INVITATION_ENDPOINTS } from "@/registry/lib/invitations"
import { INVITE_CHECK_ENDPOINTS } from "@/registry/lib/invite-check"
import { MESSAGE_TEMPLATE_ENDPOINTS } from "@/registry/lib/message-templates"
import { NOTIFICATION_ENDPOINTS } from "@/registry/lib/notifications"
import { NUMBERING_ENDPOINTS } from "@/registry/lib/numbering"
import { PERIOD_LOCK_ENDPOINTS } from "@/registry/lib/period-lock"
import { PREFERENCES_ENDPOINTS } from "@/registry/lib/preferences-core"
import { REALTIME_ENDPOINTS } from "@/registry/lib/realtime"
import {
  JOB_ENDPOINTS,
  LIST_SETTINGS_ENDPOINTS,
  RESOURCE_ENDPOINTS,
} from "@/registry/lib/resource-endpoints"
import { ROLE_ENDPOINTS } from "@/registry/lib/roles"
import { SAVED_VIEW_ENDPOINTS } from "@/registry/lib/saved-views"
import { SECURITY_ENDPOINTS } from "@/registry/lib/security-policy"
import { TIMELINE_ENDPOINTS } from "@/registry/lib/timeline"
import { TRASH_ENDPOINTS } from "@/registry/lib/trash"
import { PUSH_ENDPOINTS } from "@/registry/lib/web-push"
import { WEBHOOK_ENDPOINTS } from "@/registry/lib/webhooks"

/** Групи в порядку довідника: вхід, кабінет, компанія й доступ, події, записи, документи. */
export const API_ENDPOINTS = {
  auth: AUTH_ENDPOINTS,
  inviteCheck: INVITE_CHECK_ENDPOINTS,
  account: ACCOUNT_ENDPOINTS,
  preferences: PREFERENCES_ENDPOINTS,
  company: COMPANY_ENDPOINTS,
  roles: ROLE_ENDPOINTS,
  invitations: INVITATION_ENDPOINTS,
  security: SECURITY_ENDPOINTS,
  audit: AUDIT_ENDPOINTS,
  notifications: NOTIFICATION_ENDPOINTS,
  push: PUSH_ENDPOINTS,
  webhooks: WEBHOOK_ENDPOINTS,
  realtime: REALTIME_ENDPOINTS,
  resources: RESOURCE_ENDPOINTS,
  jobs: JOB_ENDPOINTS,
  listSettings: LIST_SETTINGS_ENDPOINTS,
  savedViews: SAVED_VIEW_ENDPOINTS,
  timeline: TIMELINE_ENDPOINTS,
  messageTemplates: MESSAGE_TEMPLATE_ENDPOINTS,
  trash: TRASH_ENDPOINTS,
  periodLock: PERIOD_LOCK_ENDPOINTS,
  numbering: NUMBERING_ENDPOINTS,
} as const satisfies Readonly<Record<string, EndpointMap>>
