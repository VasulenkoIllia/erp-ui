/**
 * Рядки кіта російською, що завжди в пам'яті (простір імен `erp-ui`, ADR-0110): каркас застосунку (меню,
 * шапка, сесія, вигляд, сповіщення), загальні рядки компонентів і назви кольорів даних. Ті самі ключі, що в
 * `i18n-uk-base.ts` і `i18n-uk-data-colors.ts`; входять у `lib/i18n-ru`. Множина: `_one/_few/_many/_other`.
 */
import type { ErpUiTranslation } from "@/registry/lib/i18n-uk"
import type { ukBase } from "@/registry/lib/i18n-uk-base"
import type { ukDataColors } from "@/registry/lib/i18n-uk-data-colors"

export const ruBase = {
  common: {
    close: "Закрыть",
    loading: "Загрузка",
    table: "Таблица",
    more: "Ещё",
    copied: "Скопировано",
    copyFailed: "Не удалось скопировать. Выделите и скопируйте вручную",
    showOptions: "Показать варианты",
    clear: "Очистить",
    yes: "Да",
    no: "Нет",
    notInList: "нет в списке",
  },
  nav: {
    title: "Навигация",
    description: "Разделы приложения",
    toggle: "Свернуть или развернуть меню",
  },
  breadcrumb: {
    label: "Путь к странице",
  },
  shell: {
    skipToContent: "Перейти к содержимому",
    mainNav: "Основная навигация",
    bottomNav: "Быстрые разделы",
    more: "Ещё",
  },
  commandPalette: {
    open: "Поиск и команды",
    placeholder: "Найти раздел или действие…",
    label: "Палитра команд",
    empty: "Ничего не найдено",
    navigate: "выбрать",
    run: "выполнить",
    close: "закрыть",
    openSection: "Открыть: {{section}}",
    recordGroup: "Открытая запись: {{name}}",
  },
  notifications: {
    label_one: "Уведомления: {{count}} новое",
    label_few: "Уведомления: {{count}} новых",
    label_many: "Уведомления: {{count}} новых",
    label_other: "Уведомления: {{count}} нового",
    labelNone: "Уведомления",
    title: "Уведомления",
    empty: "Новых уведомлений нет",
  },
  userMenu: {
    label: "Меню пользователя: {{name}}, {{initials}}",
    signOut: "Выйти",
  },
  company: {
    label: "Компания",
    switch: "Сменить компанию",
  },
  appearance: {
    palette: "Палитра",
    theme: "Тема",
    density: "Плотность",
    language: "Язык",
    darkSidebar: "Тёмная боковая панель",
    asProject: "Как в проекте",
    asCompany: "Как в компании",
  },
  palettes: {
    sapphire: "Сапфир",
    graphite: "Графит",
    indigo: "Индиго",
    teal: "Бирюза",
    terracotta: "Терракота",
  },
  themes: {
    light: "Светлая",
    dark: "Тёмная",
    system: "Как в системе",
  },
  densities: {
    comfortable: "Обычная",
    compact: "Компактная",
  },
  pageState: {
    empty: {
      title: "Здесь пока пусто",
      description: "Создайте первую запись, и она появится в этом списке.",
    },
    noResults: {
      title: "Ничего не найдено",
      description:
        "Ни одна запись не соответствует фильтрам. Измените условия или сбросьте фильтры.",
      reset: "Сбросить фильтры",
    },
    error: {
      title: "Не удалось загрузить данные",
      description:
        "Произошла ошибка на сервере или в сети. Ваши данные не потеряны.",
      retry: "Попробовать ещё раз",
      reload: "Обновить страницу",
    },
    chunk: {
      title: "Нужно обновить страницу",
      description:
        "Приложение могло обновиться, пока страница была открыта. Обновите её, чтобы продолжить.",
      futileTitle: "Обновление не помогло",
      futileDescription:
        "Эту часть приложения всё ещё не удаётся загрузить. Попробуйте через минуту или обратитесь к администратору.",
      unsavedWarning:
        "Есть несохранённые изменения. После обновления они пропадут.",
      reloadAnyway: "Всё равно обновить",
      keepEditing: "Не обновлять",
    },
    forbidden: {
      title: "Нет доступа",
      description:
        "Этот раздел недоступен для вашей роли. Обратитесь к администратору компании.",
    },
    offline: {
      title: "Нет соединения",
      description:
        "Проверьте интернет. Как только соединение восстановится, данные обновятся.",
      retry: "Проверить ещё раз",
    },
    notFound: {
      title: "Страница не найдена",
      description: "Возможно, ссылка устарела или запись удалена.",
    },
    loading: "Загрузка данных",
  },
  dataTable: {
    rows_one: "{{value}} запись",
    rows_few: "{{value}} записи",
    rows_many: "{{value}} записей",
    rows_other: "{{value}} записи",
    refreshing: "Обновляем…",
    updatedAt: "Обновлено в {{time}}",
    refresh: "Обновить",
    loadingRow: "Загрузка строки",
    windowFailed: "Не удалось загрузить строки с {{from}} по {{to}}.",
    range: "{{from}}-{{to}} из {{total}}",
    previous: "Предыдущая страница",
    next: "Следующая страница",
    pagination: "Страницы: {{label}}",
    sortBy: "Сортировка",
    ascending: "{{column}}, по возрастанию",
    descending: "{{column}}, по убыванию",
  },
  objectPage: {
    details: "Подробности",
    tabs: "Разделы записи",
  },
  recordHeader: {
    stepOf: "{{step}} из {{total}}",
    stepDone: "выполнено",
  },
  ra: {
    notification: {
      updated: "Изменения сохранены",
      created: "Запись создана",
      deleted: "Запись удалена",
      item_doesnt_exist: "Записи не существует",
      http_error: "Ошибка связи с сервером",
      logged_out: "Сеанс завершён. Войдите снова",
      not_authorized: "Нет доступа к этому действию",
      canceled: "Действие отменено",
    },
    auth: {
      auth_check_error: "Войдите, чтобы продолжить",
      sign_in_error: "Не удалось войти",
    },
    message: {
      invalid_form: "В форме есть ошибки. Проверьте поля",
    },
  },
  conflict: {
    title: "Запись изменил другой пользователь",
    description:
      "Пока вы редактировали, кто-то сохранил другие значения. Сравните и выберите, что оставить.",
    field: "Поле",
    mine: "Ваши изменения",
    theirs: "Сохранено сейчас",
    overwrite: "Сохранить мои изменения",
    reload: "Взять сохранённое",
  },
  apiErrors: {
    validation: "Проверьте выделенные поля",
    unauthenticated: "Сеанс закончился. Войдите снова",
    forbidden: "Недостаточно прав для этого действия",
    not_found: "Запись не найдена. Возможно, её удалили",
    conflict: "Запись изменил другой пользователь",
    rate_limited: "Слишком много запросов. Попробуйте через минуту",
    server: "Ошибка сервера. Попробуйте ещё раз",
    offline: "Нет соединения с сервером",
    challenge_required: "Нужно подтвердить вход",
    captcha_required: "Подтвердите, что вы не бот",
    token_expired: "Ссылка устарела. Запросите новую",
    reauth_required: "Подтвердите, что это вы, и попробуйте ещё раз",
    password_change_required: "Сначала установите новый пароль",
    factor_required:
      "Компания требует двухэтапную проверку. Сначала добавьте другой способ",
    last_owner:
      "В компании не останется человека со всеми правами. Сначала дайте полные права другому человеку",
    impersonation_forbidden:
      "Недоступно, пока вы работаете от имени другого пользователя",
    factor_setup_required: "Сначала настройте двухэтапную проверку",
    ip_not_allowed:
      "Вход из этой сети запрещён политикой компании. Обратитесь к администратору",
    account_blocked:
      "Аккаунт заблокирован. Обратитесь к администратору компании.",
    transition_not_allowed:
      "Это действие нельзя выполнить с записью в этом статусе",
    method_not_allowed: "Сервер не поддерживает это действие",
    pin_limit:
      "Закреплено максимум возможных записей. Открепите одну, чтобы закрепить другую.",
    restore_conflict: "Восстановить нельзя: место записи заняла другая запись",
    request_id_reused:
      "Этот запрос уже выполнен с другими данными. Проверьте, что сохранено. Чтобы отправить новые данные, откройте форму заново",
    unknown: "Что-то пошло не так. Попробуйте ещё раз",
    chunk_load:
      "Не удалось загрузить часть приложения. Обновите страницу: возможно, вышла новая версия",
    provider: "{{message}} (ответ сервиса: {{provider}})",
  },
  auth: {
    or: "или",
    failed: "Не удалось войти: {{message}}",
    fieldErrors: {
      required: "Заполните это поле",
      invalid: "Проверьте значение",
      weak: "Пароль слишком простой. Сделайте длиннее",
      same: "Новый пароль должен отличаться от временного",
      taken: "Аккаунт с таким email уже есть. Войдите",
      reused: "Этот пароль уже использовался. Придумайте новый",
      tooLong: "Слишком длинный текст. Сократите",
      type: "Выберите изображение",
      tooLarge: "Файл слишком большой",
    },
    session: {
      title: "Сеанс скоро закончится",
      idleTitle: "Вы ещё здесь?",
      description:
        "Через {{time}} мы выйдем из аккаунта, чтобы защитить данные.",
      extend: "Продолжить работу",
      signOut: "Выйти",
      signOutFailed:
        "Не удалось выйти. Проверьте соединение и попробуйте ещё раз.",
      signedOut: "Вы вышли",
      meFailedTitle: "Не удалось загрузить профиль",
      meFailedDescription:
        "Возможно, вы уже вошли. Проверьте соединение и попробуйте ещё раз.",
    },
    reauth: {
      title: "Подтвердите, что это вы",
      description: "Это действие требует повторного подтверждения.",
      code: "Код из приложения",
      submit: "Подтвердить",
      usePassword: "Подтвердить паролем",
      useCode: "Подтвердить кодом",
      cancelled: "Действие не выполнено: подтверждение отменено",
    },
    account: {
      passwordTitle: "Пароль",
      currentPassword: "Текущий пароль",
      newPassword: "Новый пароль",
      changePassword: "Сменить пароль",
      passwordChanged: "Пароль изменён",
      wrongCurrent: "Текущий пароль не подходит",
      emailTitle: "Email для входа",
      newEmail: "Новый email",
      emailCode: "Введите код, отправленный на {{destination}}.",
      emailChanged: "Email изменён; на старый адрес отправлено уведомление",
      dataTitle: "Ваши данные",
      dataDescription:
        "Архив со всеми вашими данными или полное удаление аккаунта (GDPR).",
      export: "Скачать мои данные",
      exportQueued: "Готовим архив. Ссылка придёт на {{email}}",
      delete: "Удалить аккаунт",
      deleteTitle: "Удалить аккаунт навсегда?",
      deleteDescription:
        "Аккаунт и доступ ко всем компаниям будут удалены без восстановления. Документы компаний остаются в компаниях.",
      deleteConfirm: "Чтобы подтвердить, введите {{word}}",
      deleteWord: "УДАЛИТЬ",
      deleteSubmit: "Удалить аккаунт",
      cancel: "Отменить",
    },
    impersonation: {
      action: "Войти как…",
      actionFor: "Войти как {{name}}",
      title: "Войти как {{name}}?",
      description:
        "Вы будете видеть приложение так, как его видит {{name}}. Пароль, email и способы входа изменить нельзя. Все действия запишутся в журнал от вашего имени.",
      reasonLabel: "Причина",
      reasonHint:
        "Например, номер обращения в поддержку. Причина и ваше имя попадут в журнал аудита.",
      submit: "Войти как {{name}}",
      region: "Режим «Войти как…»",
      banner: "Вы работаете как {{name}}.",
      bannerHint:
        "Все действия записываются в журнал под вашим именем ({{admin}}).",
      stop: "Вернуться в свой аккаунт",
      started: "Вы работаете как {{name}}",
      stopped: "Вы вернулись в свой аккаунт",
    },
    brand: {
      terms: "Условия использования",
      privacy: "Политика конфиденциальности",
      support: "Поддержка: {{email}}",
      legal: "Документы",
    },
  },
  currency: {
    placeholder: "Найдите код или название",
    empty: "Такой валюты нет",
  },
  timezone: {
    placeholder: "Найдите город или UTC",
    empty: "Такого пояса нет",
  },
  inbox: {
    title: "Уведомления",
    listLabel: "Уведомления",
    filterLabel: "Какие уведомления показать",
    all: "Все",
    unread: "Непрочитанные",
    unreadCount: "Непрочитанные: {{count}}",
    markAllRead: "Прочитать всё",
    allRead: "Всё отмечено прочитанным",
    markRead: "Отметить прочитанным",
    markUnread: "Отметить непрочитанным",
    markReadFor: "Отметить прочитанным: {{title}}",
    markUnreadFor: "Отметить непрочитанным: {{title}}",
    new: "Новое",
    empty: "Уведомлений нет.",
    emptyUnread: "Всё прочитано.",
    showAll: "Все уведомления",
    shown: "Показано {{shown}} из {{total}}",
    more: "Показать ещё",
  },
  dates: {
    openCalendar: "Выбрать в календаре",
    day: "дд",
    month: "мм",
    year: "гггг",
    timePlaceholder: "чч:мм",
    period: "Период",
    rangeFrom: "С",
    rangeTo: "По",
    rangeAny: "Любой период",
    rangePresets: "Быстрый выбор",
    rangeCalendar: "Выбрать период в календаре",
    done: "Готово",
    today: "Сегодня",
    selected: "выбрано",
    presets: {
      today: "Сегодня",
      yesterday: "Вчера",
      thisWeek: "Эта неделя",
      lastWeek: "Прошлая неделя",
      last7Days: "Последние 7 дней",
      last30Days: "Последние 30 дней",
      thisMonth: "Этот месяц",
      lastMonth: "Прошлый месяц",
      thisQuarter: "Этот квартал",
      lastQuarter: "Прошлый квартал",
      thisYear: "Этот год",
      lastYear: "Прошлый год",
    },
  },
  confirm: {
    cancel: "Отменить",
    typeToConfirm: "Чтобы подтвердить, введите «{{word}}»",
    wordMismatch: "Введите «{{word}}» точно, как написано",
    undo: "Отменить",
  },
  forms: {
    unsavedTitle: "Выйти без сохранения?",
    unsavedDescription:
      "Изменения на этой странице не сохранены. Если выйти, они пропадут.",
    unsavedLeave: "Выйти без сохранения",
    unsavedStay: "Остаться",
    errorSummary_one: "Исправьте {{count}} ошибку",
    errorSummary_few: "Исправьте {{count}} ошибки",
    errorSummary_many: "Исправьте {{count}} ошибок",
    errorSummary_other: "Исправьте {{count}} ошибки",
    noChanges: "Изменений нет, сохранять нечего",
  },
  phone: {
    country: "Страна",
    otherCountries: "Другие страны",
  },
  validation: {
    required: "Заполните это поле",
    edrpou: {
      length: "Код ЕГРПОУ должен содержать 8 цифр",
      checksum: "Ошибка в ЕГРПОУ: не совпадает контрольная цифра",
    },
    rnokpp: {
      length: "РНУКПН должен содержать 10 цифр",
      checksum: "Ошибка в РНУКПН: не совпадает контрольная цифра",
    },
    vatIpn: {
      length: "ИНН плательщика НДС должен содержать 12 цифр",
      checksum: "Ошибка в ИНН: не совпадает контрольная цифра",
    },
    iban: {
      country: "Украинский IBAN начинается с UA",
      length: "IBAN должен содержать UA и 27 цифр",
      checksum: "Ошибка в IBAN: проверьте цифры",
    },
    phone: {
      incomplete: "Номер неполный",
      invalid: "Такого номера не существует. Проверьте код и цифры",
    },
    email: "Проверьте адрес: он должен быть вида name@example.com",
    date: {
      incomplete: "Введите дату полностью: {{format}}",
      invalid: "Такой даты нет. Проверьте день и месяц",
      min: "Не раньше {{date}}",
      max: "Не позже {{date}}",
      order: "Конец периода не может быть раньше начала",
    },
    time: {
      invalid: "Введите время в формате чч:мм, от 00:00 до 23:59",
    },
    number: {
      min: "Не меньше {{min}}",
      max: "Не больше {{max}}",
      whole: "Только целое число",
    },
  },
  documentGenerator: {
    // Підпис дії з розширення: заглушка, доки вантажиться чанк генератора (ADR-0087).
    action: "Документ из шаблона",
  },
  dataColors: {
    gray: "Серый",
    brown: "Коричневый",
    orange: "Оранжевый",
    yellow: "Жёлтый",
    green: "Зелёный",
    teal: "Бирюзовый",
    blue: "Синий",
    purple: "Фиолетовый",
    pink: "Розовый",
    red: "Красный",
  },
} satisfies ErpUiTranslation<typeof ukBase & typeof ukDataColors>
