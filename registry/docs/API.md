# Довідник API

> Файл кіта erp-ui: згенеровано з переліку адрес (`API_ENDPOINTS` у `lib/api-endpoints` і `contract.ts` модулів)
> і оновлюється разом із кітом. Руками його не правимо. Рішення про перелік — ADR-0109 кіта.

Шляхи — від початку адрес API (`API_PREFIX`, типово `/api/v1`). Запит несе компанію в `X-Company-Id` і мову в
`Accept-Language`, відповідь — кінець сесії в `X-Session-Expires-At`. Формат списку, помилок і версії запису —
`SPEC.md`, §17, і ADR зі стовпця «Норма». Точні правила полів (довжини, формати, залежності) — у zod-схемах
поруч із картою адрес: стовпці «Тіло запиту» й «Відповідь» показують лише поля верхнього рівня, `?` позначає
необов'язкове поле, `…` — поля розширення проекту.

Позначка «без входу» — адреса працює без сесії; «між кроками входу» — для людини, що почала вхід. Решта, як і
друга група без початого входу, без сесії відповідає 401 `unauthenticated`. Стовпець
«Помилки» — коди відмов понад спільні для всіх (401 `unauthenticated`, 429 `rate_limited`, 5xx); `—` — коди
адреси ще не описано, чого чекати — у ADR зі стовпця «Норма». Чи сервер так і відповідає, перевіряє набір
`tools/conformance` (ADR-0126).

## Вхід і сесія

Карта: `AUTH_ENDPOINTS`, `lib/auth-core`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /me` | — | `id: string, name: string, email: string, phone?: string, avatarUrl?: string, roles: string[], permissions: string[], companies: { id, name, description? }[], companyId: string \| null, factors: ("totp" \| "backup_code" \| "sms" \| "email" \| "passkey")[], sessionExpiresAt?: string, impersonator?: { id, name }, position?: string, timezone?: string, signature?: string` | `forbidden` | ADR-0003 |
| `GET /auth/methods` (без входу) | — | `password: boolean, passwordless: ("email" \| "sms" \| "passkey")[], providers: { id, type, name }[], passwordReset: boolean, signUp: boolean, trustedDeviceDays: integer, idleTimeoutMinutes: integer \| null, captchaSiteKey?: string, branding?: { name, logoUrl?, logoDarkUrl?, palette?, panel?, supportEmail?, termsUrl?, privacyUrl? }, passwordPolicy?: { minLength }` | — | ADR-0010 |
| `POST /auth/login` (без входу) | `email: string, password: string, captchaToken?: string` | `{ status: "authenticated", companyId?: string \| null } або { status: "challenge", challenge: { methods, method, destination?, resendIn?, codeLength?, secondFactor } } або { status: "password_change_required", reason?: "temporary" \| "expired" \| "policy" } або { status: "factor_setup_required", factors: ("totp" \| "sms" \| "email" \| "passkey")[] }` | `unauthenticated`, `account_blocked`, `ip_not_allowed`, `captcha_required` | ADR-0003 |
| `POST /auth/start` (без входу) | `method: "email" \| "sms", identifier: string, captchaToken?: string` | як відповідь `POST /auth/login` | — | ADR-0010 |
| `POST /auth/challenge/send` (між кроками входу) | `method: "totp" \| "backup_code" \| "sms" \| "email" \| "passkey"` | `methods: ("totp" \| "backup_code" \| "sms" \| "email" \| "passkey")[], method: "totp" \| "backup_code" \| "sms" \| "email" \| "passkey", destination?: string, resendIn?: integer, codeLength?: integer, secondFactor: boolean` | — | ADR-0010 |
| `POST /auth/challenge/verify` (між кроками входу) | `method: "totp" \| "backup_code" \| "sms" \| "email", code: string, trustDevice?: boolean` | як відповідь `POST /auth/login` | — | ADR-0010 |
| `POST /auth/link` (без входу) | `token: string` | як відповідь `POST /auth/login` | — | ADR-0010 |
| `POST /auth/passkey/options` (без входу) | — | `publicKey: any` | — | ADR-0010 |
| `POST /auth/passkey/verify` (без входу) | `credential: any, trustDevice?: boolean` | як відповідь `POST /auth/login` | — | ADR-0010 |
| `GET /auth/sso/:provider/start` (без входу) | — | — | — | ADR-0010 |
| `POST /auth/password/forgot` (без входу) | `email: string, captchaToken?: string` | — | — | ADR-0010 |
| `POST /auth/password/reset` (без входу) | `token: string, password: string` | як відповідь `POST /auth/login` | — | ADR-0010 |
| `POST /auth/invite/accept` (без входу) | `token: string, name?: string, password?: string` | як відповідь `POST /auth/login` | `token_expired`, `conflict`, `validation`, `impersonation_forbidden` | ADR-0010 |
| `POST /auth/signup` (без входу) | `name: string, email: string (email), password: string, company: { name, code? }, captchaToken?: string` | як відповідь `POST /auth/login` | — | ADR-0010 |
| `POST /auth/password/change-required` (між кроками входу) | `password: string` | як відповідь `POST /auth/login` | — | ADR-0010 |
| `POST /auth/reauth` | `{ password: string } або { method: "totp" \| "backup_code" \| "sms" \| "email" \| "passkey", code: string }` | `grantedUntil: string` | `validation`, `impersonation_forbidden` | ADR-0010 |
| `POST /auth/session/extend` | — | `expiresAt: string` | — | ADR-0010 |
| `POST /auth/logout` (без входу) | — | — | — | ADR-0003 |
| `POST /me/password` | `currentPassword: string, newPassword: string` | — | `validation`, `impersonation_forbidden` | ADR-0010 |
| `POST /me/email` | `email: string` | як відповідь `POST /auth/challenge/send` | `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0010 |
| `POST /me/email/verify` | `code: string` | — | `validation`, `impersonation_forbidden` | ADR-0010 |
| `POST /me/export` | — | — | `impersonation_forbidden` | ADR-0010 |
| `DELETE /me` | — | — | `last_owner`, `reauth_required`, `impersonation_forbidden` | ADR-0010 |
| `POST /auth/impersonation` | `userId: string, reason: string` | — | `forbidden`, `not_found`, `validation`, `conflict`, `reauth_required` | ADR-0011 |
| `DELETE /auth/impersonation` | — | — | `conflict` | ADR-0011 |
| `POST /auth/factor-setup/complete` (між кроками входу) | — | як відповідь `POST /auth/login` | — | ADR-0012 |
| `POST /auth/recovery-request` (між кроками входу) | `comment: string` | — | — | ADR-0012 |

## Перевірка запрошення

Карта: `INVITE_CHECK_ENDPOINTS`, `lib/invite-check`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `POST /auth/invite/check` (без входу) | `token: string` | `email: string, name?: string, companyName: string, invitedBy?: string, account?: "new" \| "existing" \| "current" \| "other"` | `token_expired` | ADR-0032 |
| `GET /auth/invite` (без входу) | — | як відповідь `POST /auth/invite/check` | `token_expired` | ADR-0032 |

## Кабінет користувача

Карта: `ACCOUNT_ENDPOINTS`, `lib/account`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /me/security` | — | `factors: { id, type, name?, destination?, createdAt, lastUsedAt? }[], available: ("totp" \| "sms" \| "email" \| "passkey")[], backupCodes: { remaining, total } \| null, twoFactorRequired: boolean, newSignInAlerts: boolean, passwordChangedAt?: string \| null` | — | ADR-0011 |
| `PATCH /me/security` | `newSignInAlerts: boolean` | — | `validation`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/factors/totp` | — | `setupId: string, secret: string, uri: string` | `forbidden`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/factors/totp/verify` | `setupId: string, code: string` | `factor: { id, type, name?, destination?, createdAt, lastUsedAt? }, backupCodes?: string[]` | `token_expired`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/factors/sms` | `phone: string` | `setupId: string, destination: string, resendIn?: integer, codeLength?: integer` | `forbidden`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/factors/sms/verify` | `setupId: string, code: string` | `factor: { id, type, name?, destination?, createdAt, lastUsedAt? }, backupCodes?: string[]` | `token_expired`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/factors/email` | — | `factor: { id, type, name?, destination?, createdAt, lastUsedAt? }, backupCodes?: string[]` | `forbidden`, `conflict`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/factors/passkey/options` | — | `publicKey: any` | `forbidden`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/factors/passkey` | `name: string, credential: any` | `factor: { id, type, name?, destination?, createdAt, lastUsedAt? }, backupCodes?: string[]` | `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `PATCH /me/factors/:id` | `name: string` | `id: string, type: "totp" \| "sms" \| "email" \| "passkey", name?: string, destination?: string, createdAt: string, lastUsedAt?: string \| null` | `not_found`, `validation`, `impersonation_forbidden` | ADR-0011 |
| `DELETE /me/factors/:id` | — | — | `not_found`, `factor_required`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `POST /me/backup-codes` | — | `codes: string[]` | `factor_required`, `reauth_required`, `impersonation_forbidden` | ADR-0011 |
| `GET /me/sessions` | — | `{ id, current, device, ip?, location?, createdAt, lastActiveAt, impersonatedBy? }[]` | — | ADR-0011 |
| `DELETE /me/sessions/:id` | — | — | `not_found`, `impersonation_forbidden` | ADR-0011 |
| `DELETE /me/sessions` | — | — | `impersonation_forbidden` | ADR-0011 |
| `GET /me/trusted-devices` | — | `{ id, current, device, location?, createdAt, expiresAt }[]` | — | ADR-0011 |
| `DELETE /me/trusted-devices/:id` | — | — | `not_found`, `impersonation_forbidden` | ADR-0011 |
| `DELETE /me/trusted-devices` | — | — | `impersonation_forbidden` | ADR-0011 |
| `GET /me/sign-ins` | — | `data: { id, at, result, method, provider?, device, ip?, location?, newDevice?, impersonatedBy? }[], total: integer` | — | ADR-0011 |
| `PATCH /me` | `name?: string, position?: string, phone?: string, timezone?: string, signature?: string` | — | — | ADR-0012 |
| `PUT /me/avatar` | форма `multipart/form-data`: `file` | `avatarUrl: string` | — | ADR-0012 |
| `DELETE /me/avatar` | — | — | — | ADR-0012 |
| `GET /me/api-tokens` | — | `tokens: { id, name, prefix, scopes, createdAt, expiresAt, lastUsedAt? }[], scopes: { id, label, group }[]` | `forbidden` | ADR-0012 |
| `POST /me/api-tokens` | `name: string, scopes: string[], expiresInDays: number \| null` | `token: string, item: { id, name, prefix, scopes, createdAt, expiresAt, lastUsedAt? }` | `forbidden`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0012 |
| `DELETE /me/api-tokens/:id` | — | — | `forbidden`, `not_found`, `impersonation_forbidden` | ADR-0012 |
| `GET /me/notification-settings` | — | `channels: { id, label? }[], events: { id, group, label, description?, channels, required?, defaults }[], settings: Record<string, string[]>, quietHours: { enabled, from, to }` | — | ADR-0013 |
| `PUT /me/notification-settings` | `settings: Record<string, string[]>, quietHours: { enabled, from, to }` | як відповідь `GET /me/notification-settings` | — | ADR-0013 |

## Вподобання

Карта: `PREFERENCES_ENDPOINTS`, `lib/preferences-core`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /me/preferences` | — | `palette?: "sapphire" \| "graphite" \| "indigo" \| "teal" \| "terracotta", theme?: "light" \| "dark" \| "system", density?: "comfortable" \| "compact", sidebar?: "light" \| "dark", language?: "uk" \| "en" \| "ru" \| "de", chosen?: string[] \| null` | — | ADR-0123 |
| `PUT /me/preferences` | `palette: "sapphire" \| "graphite" \| "indigo" \| "teal" \| "terracotta", theme: "light" \| "dark" \| "system", density: "comfortable" \| "compact", sidebar: "light" \| "dark", language: "uk" \| "en" \| "ru" \| "de", chosen?: ("palette" \| "theme" \| "density" \| "sidebar" \| "language")[]` | `palette: "sapphire" \| "graphite" \| "indigo" \| "teal" \| "terracotta", theme: "light" \| "dark" \| "system", density: "comfortable" \| "compact", sidebar: "light" \| "dark", language: "uk" \| "en" \| "ru" \| "de", chosen?: string[] \| null` | — | ADR-0123 |

## Компанія й філії

Карта: `COMPANY_ENDPOINTS`, `lib/company`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /company` | — | `id: string, name: string, legalName: string, kind: "legal" \| "fop", edrpou?: string, rnokpp?: string, vatPayer: boolean, vatIpn?: string, iban?: string, bankName?: string, address?: string, phone?: string, email?: string, website?: string, director?: { name, position }, accountant?: string, logoUrl: string \| null, stampUrl: string \| null, palette?: "sapphire" \| "graphite" \| "indigo" \| "teal" \| "terracotta" \| null, baseCurrency?: string \| null, language?: string \| null, timezone?: string \| null, fiscalYearStartMonth?: integer \| null, branches: { id, name, code?, address?, phone? }[]` | `forbidden` | ADR-0014 |
| `PATCH /company` | `name?: string, legalName?: string, kind?: "legal" \| "fop", edrpou?: string, rnokpp?: string, vatPayer?: boolean, vatIpn?: string, iban?: string, bankName?: string, address?: string, phone?: string, email?: string, website?: string, director?: { name, position }, accountant?: string, palette?: "sapphire" \| "graphite" \| "indigo" \| "teal" \| "terracotta" \| null, baseCurrency?: string \| null, language?: string \| null, timezone?: string \| null, fiscalYearStartMonth?: integer \| null` | як відповідь `GET /company` | `forbidden`, `validation`, `conflict`, `impersonation_forbidden` | ADR-0014 |
| `PUT /company/:kind` | форма `multipart/form-data`: `file` | `url: string` | `forbidden`, `validation`, `impersonation_forbidden` | ADR-0014 |
| `DELETE /company/:kind` | — | — | `forbidden`, `impersonation_forbidden` | ADR-0014 |
| `POST /company/branches` | `name: string, code?: string, address?: string, phone?: string` | `id: string, name: string, code?: string, address?: string, phone?: string` | `forbidden`, `validation`, `impersonation_forbidden` | ADR-0014 |
| `PATCH /company/branches/:id` | `name?: string, code?: string, address?: string, phone?: string` | `id: string, name: string, code?: string, address?: string, phone?: string` | `forbidden`, `not_found`, `validation`, `impersonation_forbidden` | ADR-0014 |
| `DELETE /company/branches/:id` | — | — | `forbidden`, `not_found`, `impersonation_forbidden` | ADR-0014 |

## Ролі

Карта: `ROLE_ENDPOINTS`, `lib/roles`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /roles` | — | `roles: { id, name, description?, system, permissions, usersCount }[], resources: { id, label, group?, actions }[]` | `forbidden` | ADR-0014 |
| `POST /roles` | `name: string, description?: string, permissions: string[]` | `id: string, name: string, description?: string, system: boolean, permissions: string[], usersCount: integer` | `forbidden`, `validation`, `impersonation_forbidden` | ADR-0014 |
| `PATCH /roles/:id` | `name?: string, description?: string, permissions?: string[]` | як відповідь `POST /roles` | `forbidden`, `not_found`, `validation`, `conflict`, `last_owner`, `reauth_required`, `impersonation_forbidden` | ADR-0014 |
| `DELETE /roles/:id` | — | — | `forbidden`, `not_found`, `conflict`, `impersonation_forbidden` | ADR-0014 |
| `PUT /users/:id/roles` | `roles: string[]` | — | `forbidden`, `not_found`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0014 |

## Запрошення

Карта: `INVITATION_ENDPOINTS`, `lib/invitations`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /invitations` | — | `{ id, email, name?, roles, invitedBy, createdAt, lastSentAt, expiresAt, status }[]` | `forbidden` | ADR-0014 |
| `POST /invitations` | `email: string, name?: string, roles: string[], message?: string` | `id: string, email: string, name?: string, roles: string[], invitedBy: string, createdAt: string, lastSentAt: string, expiresAt: string, status: "pending" \| "expired"` | `forbidden`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0014 |
| `POST /invitations/:id/resend` | — | як відповідь `POST /invitations` | `forbidden`, `not_found`, `validation`, `conflict`, `reauth_required`, `impersonation_forbidden` | ADR-0014 |
| `DELETE /invitations/:id` | — | — | `forbidden`, `not_found`, `conflict`, `impersonation_forbidden` | ADR-0014 |

## Безпека компанії й доступ користувачів

Карта: `SECURITY_ENDPOINTS`, `lib/security-policy`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /security-policy` | — | `policy: { twoFactor, twoFactorRoles, allowedFactors, passwordless, ssoProviders, password, sessionMinutes, idleTimeoutMinutes, trustedDeviceDays, ipAllowlist }, options: { roles, providers, currentIp? }, canUpdate?: boolean` | `forbidden` | ADR-0012 |
| `PUT /security-policy` | `twoFactor: "off" \| "roles" \| "all", twoFactorRoles: string[], allowedFactors: ("totp" \| "sms" \| "email" \| "passkey")[], passwordless: ("email" \| "sms" \| "passkey")[], ssoProviders: string[], password: { minLength, expiryDays, preventReuse }, sessionMinutes: integer, idleTimeoutMinutes: integer \| null, trustedDeviceDays: integer, ipAllowlist: string[]` | ті самі поля, що в тілі запиту | `forbidden`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0012 |
| `GET /recovery-requests` | — | `{ id, userId, userName, email, requestedAt, comment? }[]` | `forbidden` | ADR-0012 |
| `DELETE /recovery-requests/:id` | — | — | `forbidden`, `impersonation_forbidden`, `not_found` | ADR-0012 |
| `POST /users/:id/reset-factors` | `reason: string` | — | `forbidden`, `not_found`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0012 |
| `GET /users/:id/access` | — | `userId: string, status: "active" \| "blocked", blocked: { at, by, reason } \| null, roles: string[], canManage?: boolean, canRemove?: boolean, factors: ("totp" \| "sms" \| "email" \| "passkey")[], lastSignInAt: string \| null, sessions: { id, current, device, ip?, location?, createdAt, lastActiveAt, impersonatedBy?, user }[]` | `forbidden`, `not_found` | ADR-0013 |
| `GET /sessions` | — | `data: { id, current, device, ip?, location?, createdAt, lastActiveAt, impersonatedBy?, user }[], total: integer` | `forbidden`, `validation` | ADR-0013 |
| `DELETE /sessions/:id` | — | — | `forbidden`, `not_found`, `conflict`, `impersonation_forbidden` | ADR-0013 |
| `POST /users/:id/sign-out` | — | — | `forbidden`, `not_found`, `impersonation_forbidden` | ADR-0013 |
| `POST /users/:id/block` | `reason: string` | — | `forbidden`, `not_found`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0013 |
| `POST /users/:id/unblock` | — | — | `forbidden`, `not_found`, `reauth_required`, `impersonation_forbidden` | ADR-0013 |
| `POST /users/:id/remove-from-company` | — | — | `forbidden`, `not_found`, `validation`, `conflict`, `reauth_required`, `impersonation_forbidden` | ADR-0041 |

## Журнал аудиту

Карта: `AUDIT_ENDPOINTS`, `lib/audit`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /audit-events` | — | `data: { id, at, action, category, actionLabel?, result?, actor, impersonatedBy?, target?, ip?, device?, location?, reason?, changes?, details? }[], total: integer` | `forbidden`, `validation` | ADR-0013 |
| `GET /audit-events/export` | — | файл | `forbidden` | ADR-0013 |

## Сповіщення

Карта: `NOTIFICATION_ENDPOINTS`, `lib/notifications`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /notifications` | — | `data: { id, type, title, body?, createdAt, readAt, severity?, actor?, link? }[], total: integer, unread: integer` | — | ADR-0014 |
| `GET /notifications/unread-count` | — | `count: integer` | — | ADR-0014 |
| `PATCH /notifications/:id` | `read: boolean` | `id: string, type: string, title: string, body?: string, createdAt: string, readAt: string \| null, severity?: "info" \| "success" \| "warning" \| "error", actor?: { name }, link?: string` | — | ADR-0014 |
| `POST /notifications/read-all` | — | — | — | ADR-0014 |

## Push-сповіщення

Карта: `PUSH_ENDPOINTS`, `lib/web-push`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /me/push/public-key` | — | `publicKey: string` | — | ADR-0046 |
| `POST /me/push/subscriptions` | `endpoint: string, expirationTime: number \| null, keys: { p256dh, auth }` | — | `validation`, `impersonation_forbidden` | ADR-0046 |
| `POST /me/push/subscriptions/remove` | `endpoint: string` | — | `impersonation_forbidden` | ADR-0046 |
| `POST /me/push/test` | `endpoint: string` | — | `not_found`, `impersonation_forbidden` | ADR-0046 |

## Вебхуки

Карта: `WEBHOOK_ENDPOINTS`, `lib/webhooks`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /webhooks` | — | `webhooks: { id, url, description?, events, active, secretPrefix, createdAt, lastDelivery, failures }[], events: { id, label, group?, description? }[]` | `forbidden` | ADR-0013 |
| `POST /webhooks` | `url: string, description?: string, events: string[], active: boolean` | `webhook: { id, url, description?, events, active, secretPrefix, createdAt, lastDelivery, failures }, secret: string` | `forbidden`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0013 |
| `PATCH /webhooks/:id` | `url?: string, description?: string, events?: string[], active?: boolean` | `id: string, url: string, description?: string, events: string[], active: boolean, secretPrefix: string, createdAt: string, lastDelivery: { at, status, statusCode? } \| null, failures: integer` | `forbidden`, `not_found`, `validation`, `reauth_required`, `impersonation_forbidden` | ADR-0013 |
| `DELETE /webhooks/:id` | — | — | `forbidden`, `not_found`, `impersonation_forbidden` | ADR-0013 |
| `POST /webhooks/:id/rotate-secret` | — | `secret: string` | `forbidden`, `not_found`, `reauth_required`, `impersonation_forbidden` | ADR-0013 |
| `POST /webhooks/:id/test` | — | `id: string, webhookId: string, event: string, at: string, status: "success" \| "failed" \| "pending", statusCode?: integer, durationMs?: integer, attempt: integer, error?: string, request: { headers, body }, response?: { body? }` | `forbidden`, `not_found`, `impersonation_forbidden` | ADR-0013 |
| `GET /webhooks/:id/deliveries` | — | `data: { id, webhookId, event, at, status, statusCode?, durationMs?, attempt, error?, request, response? }[], total: integer` | `forbidden`, `not_found`, `validation` | ADR-0013 |
| `POST /webhook-deliveries/:id/redeliver` | — | як відповідь `POST /webhooks/:id/test` | `forbidden`, `not_found`, `impersonation_forbidden` | ADR-0013 |

## Події в реальному часі

Карта: `REALTIME_ENDPOINTS`, `lib/realtime`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /events` | — | — | — | ADR-0051 |

## Записи ресурсу

Карта: `RESOURCE_ENDPOINTS`, `lib/resource-endpoints`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /:resource` | — | список `{ data, total }` | `forbidden`, `validation` | ADR-0002 |
| `GET /:resource/:id` | — | запис ресурсу за схемою контракту модуля | `forbidden`, `not_found` | ADR-0002 |
| `POST /:resource` | запис ресурсу за схемою контракту модуля | запис ресурсу за схемою контракту модуля | `forbidden`, `validation`, `request_id_reused` | ADR-0002 |
| `PATCH /:resource/:id` | змінені поля запису й `version` | запис ресурсу за схемою контракту модуля | `forbidden`, `not_found`, `conflict`, `validation` | ADR-0002 |
| `DELETE /:resource/:id` | — | — | `forbidden`, `not_found` | ADR-0002 |
| `POST /:resource/bulk/:action` | `{ ids: string[], reason?: string } або { filter: Record<string, string \| number \| boolean \| null \| (string \| number \| boolean)[]>, exclude?: string[], reason?: string }` | `jobId: string` | `forbidden`, `validation` | ADR-0018 |
| `POST /:resource/import/check` | `requestId: string, fileName?: string, matchField?: string, onDuplicate?: "skip" \| "update", rows: { row, values }[]` | `rows: { row, action, errors? }[]` | — | ADR-0049 |
| `POST /:resource/import` | як тіло `POST /:resource/import/check` | `jobId: string` | — | ADR-0049 |
| `PUT /:resource/:id/pin` | — | — | `forbidden`, `not_found`, `pin_limit` | ADR-0024 |
| `DELETE /:resource/:id/pin` | — | — | `forbidden`, `not_found` | ADR-0024 |
| `GET /:resource/:id/lock` | — | `holder: { id, name } \| null, expiresAt: string \| null` | — | ADR-0051 |
| `PUT /:resource/:id/lock` | — | `holder: { id, name } \| null, expiresAt: string \| null` | — | ADR-0051 |
| `DELETE /:resource/:id/lock` | — | — | — | ADR-0051 |
| `POST /:resource/:id/:action` | `version: integer, reason?: string` | запис ресурсу за схемою контракту модуля | `forbidden`, `not_found`, `conflict`, `validation`, `transition_not_allowed` | ADR-0057 |
| `GET /:resource/:id/flow` | — | `documents: ({ resource, id, links?, access, number, date?, status?, docStatus?, total? } \| { resource, id, links?, access, number? })[], truncated?: boolean` | `forbidden`, `not_found` | ADR-0061 |

## Фонові задачі

Карта: `JOB_ENDPOINTS`, `lib/resource-endpoints`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /jobs/:id` | — | `id: string, resource: string, action: string, status: "queued" \| "running" \| "done" \| "failed", total: integer, processed: integer, succeeded: integer, failed: integer, failures: { code, message?, count, retryable, items }[], outcomes?: { created, updated, skipped }, error?: { code, message }` | `not_found` | ADR-0018 |
| `POST /jobs/:id/retry` | — | `jobId: string` | — | ADR-0018 |

## Налаштування списку

Карта: `LIST_SETTINGS_ENDPOINTS`, `lib/resource-endpoints`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /me/list-settings/:resource` | — | `perPage: integer \| null, collapsedColumns?: string[] \| null` | — | ADR-0024 |
| `PATCH /me/list-settings/:resource` | `perPage?: integer \| null, collapsedColumns?: string[] \| null` | `perPage: integer \| null, collapsedColumns?: string[] \| null` | — | ADR-0024 |

## Види списку

Карта: `SAVED_VIEW_ENDPOINTS`, `lib/saved-views`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /me/views` | — | `data: { id, version, resource, name, params, isDefault }[], total: integer` | — | ADR-0017 |
| `POST /me/views` | `resource: string, name: string, params: string, isDefault: boolean` | `id: string, version: integer, resource: string, name: string, params: string, isDefault: boolean` | — | ADR-0017 |
| `PATCH /me/views/:id` | `name?: string, params?: string, isDefault?: boolean, version: integer` | `id: string, version: integer, resource: string, name: string, params: string, isDefault: boolean` | — | ADR-0017 |
| `DELETE /me/views/:id` | — | — | — | ADR-0017 |

## Стрічка запису

Карта: `TIMELINE_ENDPOINTS`, `lib/timeline`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /:resource/:id/timeline` | — | `data: ({ id, at, author, kind, body, version, editedAt?, deniedActions? } \| { id, at, author, kind, body, direction, status?, party? } \| { id, at, author, kind, changes } \| { id, at, author, kind, file, deniedActions? } \| { id, at, author, kind, activity } \| { id, at, author, text? })[], total: integer` | — | ADR-0053 |
| `POST /:resource/:id/timeline` | `requestId: string, kind: "note" \| "message", body: { type, content }` | `{ id, at, author, kind, body, version, editedAt?, deniedActions? } \| { id, at, author, kind, body, direction, status?, party? } \| { id, at, author, kind, changes } \| { id, at, author, kind, file, deniedActions? } \| { id, at, author, kind, activity } \| { id, at, author, text? }` | — | ADR-0053 |
| `PATCH /:resource/:id/timeline/:entryId` | `version: integer, body: { type, content }` | як відповідь `POST /:resource/:id/timeline` | — | ADR-0053 |
| `DELETE /:resource/:id/timeline/:entryId` | — | — | — | ADR-0053 |
| `POST /:resource/:id/timeline/:entryId/resend` | — | як відповідь `POST /:resource/:id/timeline` | `forbidden`, `not_found` | ADR-0128 |
| `POST /:resource/:id/files` | форма `multipart/form-data`: `requestId`, `file` | як відповідь `POST /:resource/:id/timeline` | — | ADR-0053 |
| `GET /:resource/:id/followers` | — | `data: { id, name }[]` | — | ADR-0053 |
| `PUT /:resource/:id/followers/:userId` | — | — | — | ADR-0053 |
| `DELETE /:resource/:id/followers/:userId` | — | — | — | ADR-0053 |
| `GET /:resource/:id/activities` | — | `data: { id, version, type, title, dueDate, assignee, deniedActions? }[]` | — | ADR-0053 |
| `POST /:resource/:id/activities` | `type: string, title: string, dueDate: string, assigneeId: string, requestId: string` | `id: string, version: integer, type: string, title: string, dueDate: string, assignee: { id, name }, deniedActions?: Record<string, string>` | — | ADR-0053 |
| `PATCH /:resource/:id/activities/:activityId` | `type?: string, title?: string, dueDate?: string, assigneeId?: string, version: integer, status?: "done" \| "cancelled"` | як відповідь `POST /:resource/:id/activities` | — | ADR-0053 |
| `GET /me/activities` | — | `data: { id, version, type, title, dueDate, assignee, deniedActions?, record }[], total: integer` | — | ADR-0054 |

## Шаблони листів і готові відповіді

Карта: `MESSAGE_TEMPLATE_ENDPOINTS`, `lib/message-templates`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /message-templates` | — | `data: { id, version, companyId?, kind, name, resource, language, subject, body }[], total: integer` | `forbidden`, `validation` | ADR-0128 |
| `GET /message-templates/:id` | — | `id: string, version: integer, companyId?: string \| null, kind: "email" \| "reply", name: string, resource: string \| null, language: "uk" \| "en" \| "ru" \| "de" \| null, subject: string, body: string \| { type }` | `forbidden`, `not_found` | ADR-0128 |
| `POST /message-templates` | `kind: "email" \| "reply", name: string, resource: string \| null, language: "uk" \| "en" \| "ru" \| "de" \| null, subject: string, body: string \| { type }` | як відповідь `GET /message-templates/:id` | `forbidden`, `validation` | ADR-0128 |
| `PATCH /message-templates/:id` | `kind?: "email" \| "reply", name?: string, resource?: string \| null, language?: "uk" \| "en" \| "ru" \| "de" \| null, subject?: string, body?: string \| { type }, version: integer` | як відповідь `GET /message-templates/:id` | `forbidden`, `not_found`, `conflict`, `validation` | ADR-0128 |
| `DELETE /message-templates/:id` | — | — | `forbidden`, `not_found` | ADR-0128 |

## Кошик

Карта: `TRASH_ENDPOINTS`, `lib/trash`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /trash/settings` | — | `retentionDays: integer, resources: string[]` | — | ADR-0095 |
| `GET /trash` | — | `data: { resource, id, deletedAt, purgeAt, deletedBy, record }[], total: integer` | — | ADR-0095 |
| `POST /trash/:resource/:id/restore` | — | `id: string, version: integer, …` | — | ADR-0095 |

## Закриття періоду

Карта: `PERIOD_LOCK_ENDPOINTS`, `lib/period-lock`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /period-lock/current` | — | `id: string, version: integer, lockedThrough: string \| null, exception?: { until, reason } \| null` | `forbidden` | ADR-0069 |
| `PATCH /period-lock/current` | `lockedThrough?: string \| null, reason?: string, version: integer` | як відповідь `GET /period-lock/current` | `forbidden`, `conflict`, `validation` | ADR-0069 |
| `GET /period-lock-exceptions` | — | `data: { id, userId, userName, until, reason, grantedBy, grantedAt }[], total: integer` | `forbidden`, `validation` | ADR-0069 |
| `POST /period-lock-exceptions` | `userId: string, until: string (date-time), reason: string` | `id: string, userId: string, userName: string, until: string (date-time), reason: string, grantedBy: { id, name }, grantedAt: string (date-time)` | `forbidden`, `validation` | ADR-0069 |
| `DELETE /period-lock-exceptions/:id` | — | — | `forbidden`, `not_found` | ADR-0069 |

## Нумерація документів

Карта: `NUMBERING_ENDPOINTS`, `lib/numbering`.

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /numbering-series` | — | `data: { id, version, companyId?, resource, template, resetYearly, perBranch }[], total: integer` | `forbidden`, `validation` | ADR-0058 |
| `GET /numbering-series/:id` | — | `id: string, version: integer, companyId?: string \| null, resource: string, template: string, resetYearly: boolean, perBranch: boolean` | `forbidden`, `not_found` | ADR-0058 |
| `PATCH /numbering-series/:id` | `template?: string, resetYearly?: boolean, perBranch?: boolean, version: integer` | як відповідь `GET /numbering-series/:id` | `forbidden`, `not_found`, `conflict`, `validation` | ADR-0058 |
| `GET /numbering-counters` | — | `data: { id, series, branchId, year, value }[], total: integer` | `forbidden`, `validation` | ADR-0058 |

## Ресурси модулів

Кожен ресурс відповідає на загальні адреси ресурсу (розділ «Записи ресурсу»): замість `:resource` —
назва ресурсу, запис — за схемою з `contract.ts` модуля. Право — `<ресурс>:<дія>`.

### A1-company

| Ресурс | Дії права |
| --- | --- |
| `company` | `update` |
| `currencies` | `read`, `create`, `update` |
| `exchange-rates` | `read`, `create`, `update`, `delete` |

### A2-users

| Ресурс | Дії права |
| --- | --- |
| `users` | `read`, `create`, `update`, `impersonate` |
| `roles` | `read`, `update` |

### A4-import-export

| Ресурс | Дії права |
| --- | --- |
| `import-runs` | `read` |

### A5-audit

| Ресурс | Дії права |
| --- | --- |
| `audit` | `read` |

### A6-dictionaries

| Ресурс | Дії права |
| --- | --- |
| `taxes` | `read`, `create`, `update` |
| `units` | `read`, `create`, `update` |
| `payment-terms` | `read`, `create`, `update` |
| `tags` | `read`, `create`, `update` |
| `reasons` | `read`, `create`, `update` |
| `dictionary-defaults` | `read`, `update` |

### B1-contacts

| Ресурс | Дії права |
| --- | --- |
| `contacts` | `read`, `create`, `update`, `delete` |
| `organizations` | `read`, `create`, `update`, `delete` |
| `segments` | `read`, `create`, `update`, `delete` |

### B2-deals

| Ресурс | Дії права |
| --- | --- |
| `deals` | `read`, `create`, `update`, `delete`, `quote` |
| `leads` | `read`, `create`, `update`, `delete`, `convert` |

Свої адреси модуля:

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `POST /leads/conversions` | `requestId: string, leadId: string, version: integer, contact: { mode } \| { mode, id }, client: { mode } \| { mode, id }, deal: { title, amount?, closeDate? } \| null` | `id: string, leadId: string, contactId: string, clientId: string \| null, dealId: string \| null, createdAt: string (date-time)` | — | ADR-0117 |
| `POST /deals/:id/quote` | `version: integer` | `id: string, …` | — | ADR-0117 |
| `GET /deals/forecast` | — | `data: { id, count, amount, weighted }[], total: integer` | — | ADR-0117 |

### B3-sales

| Ресурс | Дії права |
| --- | --- |
| `quotes` | `read`, `create`, `update`, `delete`, `submit`, `accept`, `decline`, `order`, `cancel`, `amend` |
| `orders` | `read`, `create`, `update`, `delete`, `submit`, `complete`, `invoice`, `cancel`, `amend` |

### I1-tasks

| Ресурс | Дії права |
| --- | --- |
| `tasks` | `read`, `create`, `update`, `delete` |
| `projects` | `read`, `create`, `update`, `delete` |

### K2-invoices

| Ресурс | Дії права |
| --- | --- |
| `sales-invoices` | `read`, `create`, `update`, `delete`, `submit`, `cancel`, `reverse`, `amend`, `creditNote` |
| `sales-credit-notes` | `read`, `create`, `update`, `delete`, `submit`, `cancel`, `reverse`, `amend` |

Свої адреси модуля:

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `GET /sales-invoices/aging` | — | `data: { id, clientId, clientName, currency, buckets, total, baseCurrency, baseTotal }[], total: integer` | — | ADR-0084 |

### K4-payments

| Ресурс | Дії права |
| --- | --- |
| `sales-payments` | `read`, `create`, `cancel`, `reverse` |
| `sales-refunds` | `read`, `create`, `cancel`, `reverse` |

Свої адреси модуля:

| Адреса | Тіло запиту | Відповідь | Помилки | Норма |
| --- | --- | --- | --- | --- |
| `POST /sales-payments` | `requestId: string, date: string, clientId: string, currency: string, method: string, reference?: string \| null, amount: integer, allocations: { invoiceId, amount }[], …` | запис ресурсу за схемою контракту модуля | — | ADR-0073 |
| `GET /sales-payments/open-invoices` | — | список `{ data, total }` | — | ADR-0073 |
| `POST /sales-refunds` | як тіло `POST /sales-payments` | запис ресурсу за схемою контракту модуля | — | ADR-0083 |
| `GET /sales-refunds/overpaid-invoices` | — | список `{ data, total }` | — | ADR-0083 |

### N1-timeline

| Ресурс | Дії права |
| --- | --- |
| `timeline` | без прав: кожен бачить лише своє |

### N5-notifications

| Ресурс | Дії права |
| --- | --- |
| `notifications` | без прав: кожен бачить лише своє |

## Помилки й краї

Відповідь-помилка — `{ code, message, fieldErrors?, providerCode?, providerMessage?, current? }` з
HTTP-статусом (ADR-0002). Перелік кодів — `lib/api-errors` (ADR-0111): код пишеться малими літерами з `_`.

| Код | Статус |
| --- | --- |
| `validation` | 422 |
| `unauthenticated` | 401 |
| `forbidden` | 403 |
| `not_found` | 404 |
| `conflict` | 409 |
| `rate_limited` | 429 |
| `server` | 5xx |
| `captcha_required` | 428 |
| `token_expired` | 410 |
| `reauth_required` | 403 |
| `factor_required` | 409 |
| `last_owner` | 409 |
| `impersonation_forbidden` | 403 |
| `ip_not_allowed` | 403 |
| `account_blocked` | 403 |
| `transition_not_allowed` | 422 |
| `method_not_allowed` | 405 |
| `pin_limit` | 422 |
| `restore_conflict` | 409 |
| `request_id_reused` | 409 |

Коди, які ставить клієнт (сервер їх не шле): `offline`, `challenge_required`, `password_change_required`, `factor_setup_required`.

Спільні коди полів у `fieldErrors` (`поле → код`): `required`, `invalid`, `duplicate`, `too_long`, `too_short`, `too_large`, `too_small`, `too_many`, `unknown_field`. Свої коди
контракту (`period_locked`, `exceeds_debt`, `year_required`) — у шапці його файла й ADR зі стовпця «Норма».
Сервер на TypeScript зводить помилку zod до коду функцією `zodFieldErrors`.

Краї (ADR-0111):

- `perPage` понад 500 — 422 `validation`, `fieldErrors: { perPage: "too_large" }`; сторінку сервер не обрізає.
  Службові стрічки (журнал аудиту, сповіщення, сесії, входи, доставки вебхука, стрічка запису, «Мої справи»,
  збережені види) мають стелю 100 і понад неї відмовляють так само.
- `page` і `perPage` — цілі від 1: не число чи дріб — 422 `invalid` біля параметра, менше 1 — `too_small`
  (ADR-0126); порожній параметр — як відсутній.
- Фільтр за полем, якого ресурс не має, — 422 `validation` з `unknown_field` біля ключа, як він прийшов
  (`{ salary_gte: "unknown_field" }`); сортування за таким полем — `{ sort: "unknown_field" }`, сума —
  `{ sumOf: "unknown_field" }`.
- `q` — пошук підрядка без урахування регістру по полях пошуку ресурсу.
- Сортування: порожні значення (`null`) — останніми за зростанням і першими за спаданням; рядки — за
  правилами мови компанії.
- `requestId` — ключ ідемпотентності в межах компанії й адреси, живе не менше доби: повтор із тим самим
  тілом повертає перший результат, з іншим тілом — 409 `request_id_reused`.
- Дата документа — календарний день `РРРР-ММ-ДД`; значення з часом — 422 `invalid` біля поля (ADR-0112).
