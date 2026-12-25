/**
 * Куди вказує адреса вебхука в моках (ADR-0113 п. 4): внутрішня мережа, цей самий комп'ютер і службові адреси
 * хмари — 422 `internal`. Клієнт цього не перевіряє: вирішує сервер, і перед кожним надсиланням теж, уже за адресою,
 * на яку розв'язалось ім'я. `http://localhost` лишається для розробки, як і в `webhookUrlIssue`.
 */
import { ipInCidr } from "@/registry/lib/security-policy"
import { webhookUrlIssue } from "@/registry/lib/webhooks"

/** Приватні, локальні й службові мережі IPv4 (RFC 6890); 169.254.169.254 — метадані хмари. */
const INTERNAL_NETWORKS = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "224.0.0.0/3",
]
/**
 * Назовні в IPv6 веде лише `2000::/3`, крім `2002::/16`: усередині тієї адреси може лежати приватна IPv4. Решта — свої
 * мережі, `::1`, адреси IPv4 у записі IPv6 й перетворення адрес (`64:ff9b::/96`).
 */
const PUBLIC_IPV6 = /^\[(?!2002:)[23][\da-f]{3}:/
/** Імена своєї мережі: `redis`, `crm.internal`, `printer.local`. */
const INTERNAL_NAME = /^[^.]+\.?$|\.(?:localhost|local|internal|home\.arpa)\.?$/

/** `URL` зводить запис IPv4 до чотирьох чисел (`2130706433` → `127.0.0.1`), тож інших форм тут не буває. */
const isInternalHost = (host: string) =>
  host.startsWith("[")
    ? !PUBLIC_IPV6.test(host)
    : INTERNAL_NAME.test(host) ||
      INTERNAL_NETWORKS.some((network) => ipInCidr(host, network))

/** Чому сервер не прийме адреси підписки; `null` — прийме. */
export function mockWebhookUrlIssue(value: string) {
  const issue = webhookUrlIssue(value)
  if (issue) return issue
  const { protocol, hostname } = new URL(value.trim())
  // Без TLS `webhookUrlIssue` пускає лише локальний приймач розробника.
  if (protocol === "http:") return null
  return isInternalHost(hostname) ? "internal" : null
}
