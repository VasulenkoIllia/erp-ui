/**
 * Тексти службових листів мовами кіта (ADR-0128), частина `lib/email-letters`. Функції, а не рядки i18next: лист
 * складає сервер, якому інтерфейс із його мовою не потрібен. Правила ті самі, що для текстів інтерфейсу (SPEC §11):
 * без довгих тире й емодзі, без звертання на ім'я (кличного відмінка застосунок не знає).
 */
import type { Language } from "@/registry/lib/i18n-core"

export interface LetterText {
  readonly subject: string
  /** Абзаци листа. */
  readonly lines: readonly string[]
  /** Підпис кнопки; посилання дає сервер. */
  readonly action?: string
  /** Дрібний рядок під кнопкою. */
  readonly note?: string
}

export interface EmailLetterTexts {
  /** «Діє: 10 хвилин.»: строк уже мовою листа. */
  readonly expires: (term: string) => string
  readonly login: (params: { hasCode: boolean }) => LetterText
  readonly reset: () => LetterText
  readonly invite: (params: { company: string; inviter: string }) => LetterText
  readonly verify: () => LetterText
  readonly notice: (params: { email: string }) => LetterText
  readonly export: () => LetterText
  readonly new_sign_in: (params: { device: string; time: string }) => LetterText
  readonly recovery: () => LetterText
  readonly factors_reset: (params: { admin: string }) => LetterText
}

const uk: EmailLetterTexts = {
  expires: (term) => `Строк дії: ${term}.`,
  login: ({ hasCode }) => ({
    subject: hasCode ? "Код для входу" : "Посилання для входу",
    lines: [
      hasCode
        ? "Введіть цей код на сторінці входу. Нікому його не передавайте, навіть нашій підтримці."
        : "Натисніть кнопку, щоб увійти. Нікому не пересилайте цей лист.",
    ],
    action: "Увійти",
    note: "Якщо ви не входили, нічого не робіть: без вас ніхто не ввійде.",
  }),
  reset: () => ({
    subject: "Новий пароль",
    lines: ["Ми отримали запит на новий пароль для вашого акаунта."],
    action: "Задати новий пароль",
    note: "Якщо ви цього не просили, нічого не робіть: пароль лишиться попереднім.",
  }),
  invite: ({ company, inviter }) => ({
    subject: `Запрошення в компанію ${company}`,
    lines: [
      `${inviter} запрошує вас працювати в компанії ${company}.`,
      "Прийміть запрошення й задайте пароль.",
    ],
    action: "Прийняти запрошення",
    note: "Якщо ви не чекали на запрошення, нічого не робіть.",
  }),
  verify: () => ({
    subject: "Підтвердіть адресу",
    lines: ["Введіть цей код, щоб підтвердити, що адреса ваша."],
    note: "Якщо ви не вказували цієї адреси, нічого не робіть.",
  }),
  notice: ({ email }) => ({
    subject: "Адресу для входу змінено",
    lines: [
      `Адреса для входу у ваш акаунт тепер ${email}. На попередню адресу листи більше не надходитимуть.`,
      "Якщо це були не ви, одразу напишіть адміністратору своєї компанії.",
    ],
  }),
  export: () => ({
    subject: "Ваші дані готові",
    lines: ["Ми зібрали архів із вашими персональними даними."],
    action: "Завантажити архів",
    note: "Не пересилайте цей лист: за посиланням відкриваються ваші дані.",
  }),
  new_sign_in: ({ device, time }) => ({
    subject: "Вхід із нового пристрою",
    lines: [
      "У ваш акаунт увійшли з нового пристрою.",
      `Пристрій: ${device}`,
      `Час: ${time}`,
      "Якщо це були не ви, змініть пароль і завершіть чужу сесію.",
    ],
    action: "Переглянути сесії",
  }),
  recovery: () => ({
    subject: "Запит на відновлення доступу",
    lines: [
      "Ми отримали ваш запит на відновлення доступу. Його розгляне адміністратор вашої компанії.",
      "Коли він скине другий крок входу, ви отримаєте ще один лист.",
    ],
    note: "Якщо ви цього не просили, повідомте адміністратору.",
  }),
  factors_reset: ({ admin }) => ({
    subject: "Другий крок входу скинуто",
    lines: [
      `Другий крок вашого входу скинуто. Адміністратор: ${admin}. Увійдіть із паролем і налаштуйте його знову.`,
    ],
    action: "Увійти",
    note: "Якщо ви цього не просили, повідомте адміністратору.",
  }),
}

const en: EmailLetterTexts = {
  expires: (term) => `Valid for ${term}.`,
  login: ({ hasCode }) => ({
    subject: hasCode ? "Your sign-in code" : "Your sign-in link",
    lines: [
      hasCode
        ? "Enter this code on the sign-in page. Do not share it with anyone, even our support team."
        : "Press the button to sign in. Do not forward this email.",
    ],
    action: "Sign in",
    note: "If this was not you, do nothing: nobody can sign in without this email.",
  }),
  reset: () => ({
    subject: "Set a new password",
    lines: ["We received a request for a new password for your account."],
    action: "Set a new password",
    note: "If you did not ask for this, do nothing: your password stays the same.",
  }),
  invite: ({ company, inviter }) => ({
    subject: `Invitation to ${company}`,
    lines: [
      `${inviter} invites you to work in ${company}.`,
      "Accept the invitation and set a password.",
    ],
    action: "Accept invitation",
    note: "If you did not expect this invitation, do nothing.",
  }),
  verify: () => ({
    subject: "Confirm your email address",
    lines: ["Enter this code to confirm that the address is yours."],
    note: "If you did not enter this address, do nothing.",
  }),
  notice: ({ email }) => ({
    subject: "Your sign-in address has changed",
    lines: [
      `The sign-in address of your account is now ${email}. The previous address will no longer get emails.`,
      "If this was not you, contact your company administrator at once.",
    ],
  }),
  export: () => ({
    subject: "Your data is ready",
    lines: ["We have prepared an archive with your personal data."],
    action: "Download archive",
    note: "Do not forward this email: the link opens your data.",
  }),
  new_sign_in: ({ device, time }) => ({
    subject: "Sign-in from a new device",
    lines: [
      "Someone signed in to your account from a new device.",
      `Device: ${device}`,
      `Time: ${time}`,
      "If this was not you, change your password and end that session.",
    ],
    action: "Review sessions",
  }),
  recovery: () => ({
    subject: "Access recovery request",
    lines: [
      "We received your request to recover access. Your company administrator will review it.",
      "You will get another email when your second sign-in step is reset.",
    ],
    note: "If you did not ask for this, tell your administrator.",
  }),
  factors_reset: ({ admin }) => ({
    subject: "Your second sign-in step was reset",
    lines: [
      `${admin} has reset your second sign-in step. Sign in with your password and set it up again.`,
    ],
    action: "Sign in",
    note: "If you did not ask for this, tell your administrator.",
  }),
}

const ru: EmailLetterTexts = {
  expires: (term) => `Срок действия: ${term}.`,
  login: ({ hasCode }) => ({
    subject: hasCode ? "Код для входа" : "Ссылка для входа",
    lines: [
      hasCode
        ? "Введите этот код на странице входа. Никому его не передавайте, даже нашей поддержке."
        : "Нажмите кнопку, чтобы войти. Никому не пересылайте это письмо.",
    ],
    action: "Войти",
    note: "Если вы не входили, ничего не делайте: без вас никто не войдёт.",
  }),
  reset: () => ({
    subject: "Новый пароль",
    lines: ["Мы получили запрос на новый пароль для вашего аккаунта."],
    action: "Задать новый пароль",
    note: "Если вы этого не просили, ничего не делайте: пароль останется прежним.",
  }),
  invite: ({ company, inviter }) => ({
    subject: `Приглашение в компанию ${company}`,
    lines: [
      `${inviter} приглашает вас работать в компании ${company}.`,
      "Примите приглашение и задайте пароль.",
    ],
    action: "Принять приглашение",
    note: "Если вы не ждали приглашения, ничего не делайте.",
  }),
  verify: () => ({
    subject: "Подтвердите адрес",
    lines: ["Введите этот код, чтобы подтвердить, что адрес ваш."],
    note: "Если вы не указывали этот адрес, ничего не делайте.",
  }),
  notice: ({ email }) => ({
    subject: "Адрес для входа изменён",
    lines: [
      `Адрес для входа в ваш аккаунт теперь ${email}. На прежний адрес письма больше приходить не будут.`,
      "Если это были не вы, сразу напишите администратору своей компании.",
    ],
  }),
  export: () => ({
    subject: "Ваши данные готовы",
    lines: ["Мы собрали архив с вашими персональными данными."],
    action: "Скачать архив",
    note: "Не пересылайте это письмо: по ссылке открываются ваши данные.",
  }),
  new_sign_in: ({ device, time }) => ({
    subject: "Вход с нового устройства",
    lines: [
      "В ваш аккаунт вошли с нового устройства.",
      `Устройство: ${device}`,
      `Время: ${time}`,
      "Если это были не вы, смените пароль и завершите чужую сессию.",
    ],
    action: "Посмотреть сессии",
  }),
  recovery: () => ({
    subject: "Запрос на восстановление доступа",
    lines: [
      "Мы получили ваш запрос на восстановление доступа. Его рассмотрит администратор вашей компании.",
      "Когда он сбросит второй шаг входа, вы получите ещё одно письмо.",
    ],
    note: "Если вы этого не просили, сообщите администратору.",
  }),
  factors_reset: ({ admin }) => ({
    subject: "Второй шаг входа сброшен",
    lines: [
      `Второй шаг вашего входа сброшен. Администратор: ${admin}. Войдите с паролем и настройте его снова.`,
    ],
    action: "Войти",
    note: "Если вы этого не просили, сообщите администратору.",
  }),
}

const de: EmailLetterTexts = {
  expires: (term) => `Gültigkeit: ${term}.`,
  login: ({ hasCode }) => ({
    subject: hasCode ? "Ihr Anmeldecode" : "Ihr Anmeldelink",
    lines: [
      hasCode
        ? "Geben Sie diesen Code auf der Anmeldeseite ein. Geben Sie ihn an niemanden weiter, auch nicht an unseren Support."
        : "Klicken Sie auf die Schaltfläche, um sich anzumelden. Leiten Sie diese E-Mail nicht weiter.",
    ],
    action: "Anmelden",
    note: "Falls Sie sich nicht angemeldet haben, müssen Sie nichts tun: Ohne diese E-Mail kann sich niemand anmelden.",
  }),
  reset: () => ({
    subject: "Neues Passwort",
    lines: ["Für Ihr Konto wurde ein neues Passwort angefordert."],
    action: "Neues Passwort festlegen",
    note: "Falls Sie das nicht waren, müssen Sie nichts tun: Ihr Passwort bleibt unverändert.",
  }),
  invite: ({ company, inviter }) => ({
    subject: `Einladung zu ${company}`,
    lines: [
      `${inviter} lädt Sie ein, bei ${company} mitzuarbeiten.`,
      "Nehmen Sie die Einladung an und legen Sie ein Passwort fest.",
    ],
    action: "Einladung annehmen",
    note: "Falls Sie keine Einladung erwartet haben, müssen Sie nichts tun.",
  }),
  verify: () => ({
    subject: "Bestätigen Sie Ihre E-Mail-Adresse",
    lines: [
      "Geben Sie diesen Code ein, um zu bestätigen, dass die Adresse Ihnen gehört.",
    ],
    note: "Falls Sie diese Adresse nicht angegeben haben, müssen Sie nichts tun.",
  }),
  notice: ({ email }) => ({
    subject: "Ihre Anmeldeadresse wurde geändert",
    lines: [
      `Die Anmeldeadresse Ihres Kontos lautet jetzt ${email}. An die bisherige Adresse senden wir keine E-Mails mehr.`,
      "Falls Sie das nicht waren, wenden Sie sich sofort an den Administrator Ihres Unternehmens.",
    ],
  }),
  export: () => ({
    subject: "Ihre Daten sind bereit",
    lines: ["Wir haben ein Archiv mit Ihren persönlichen Daten erstellt."],
    action: "Archiv herunterladen",
    note: "Leiten Sie diese E-Mail nicht weiter: Der Link öffnet Ihre Daten.",
  }),
  new_sign_in: ({ device, time }) => ({
    subject: "Anmeldung von einem neuen Gerät",
    lines: [
      "Bei Ihrem Konto hat sich jemand von einem neuen Gerät angemeldet.",
      `Gerät: ${device}`,
      `Zeit: ${time}`,
      "Falls Sie das nicht waren, ändern Sie Ihr Passwort und beenden Sie die fremde Sitzung.",
    ],
    action: "Sitzungen prüfen",
  }),
  recovery: () => ({
    subject: "Anfrage zur Wiederherstellung des Zugangs",
    lines: [
      "Wir haben Ihre Anfrage zur Wiederherstellung des Zugangs erhalten. Der Administrator Ihres Unternehmens prüft sie.",
      "Sobald der zweite Anmeldeschritt zurückgesetzt ist, erhalten Sie eine weitere E-Mail.",
    ],
    note: "Falls Sie das nicht angefordert haben, informieren Sie den Administrator.",
  }),
  factors_reset: ({ admin }) => ({
    subject: "Ihr zweiter Anmeldeschritt wurde zurückgesetzt",
    lines: [
      `${admin} hat Ihren zweiten Anmeldeschritt zurückgesetzt. Melden Sie sich mit Ihrem Passwort an und richten Sie ihn neu ein.`,
    ],
    action: "Anmelden",
    note: "Falls Sie das nicht angefordert haben, informieren Sie den Administrator.",
  }),
}

export const EMAIL_LETTER_TEXTS: Readonly<Record<Language, EmailLetterTexts>> =
  { uk, en, ru, de }
