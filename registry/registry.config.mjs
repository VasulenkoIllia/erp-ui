/**
 * Опис елементів реєстру erp-ui — джерело для registry.json з частинами й docs/CATALOG.md (scripts/build-registry.mjs).
 * Кожен файл у registry/{ui,erp,templates,lib,hooks} мусить мати тут запис: так каталог завжди повний.
 *
 * status: draft — у роботі; beta — є в демо й тестах, API може змінитися; stable — після стрес-сторінки (крок 0.6).
 * demo: сторінка демо-застосунку (ключ ROUTES в apps/demo/src/router.ts), де елемент показано в усіх станах.
 * spec: розділи SPEC або ID (UI…, PF…, LC…), які елемент реалізує.
 */

export const REPO = "VasulenkoIllia/erp-ui"

/** Групи рядків кіта іншою мовою (ADR-0110): файл `lib/i18n-<мова>-<група>` → назва й що в ньому. */
const TRANSLATION_GROUPS = {
  base: ["база", "каркас застосунку й загальні рядки компонентів"],
  account: ["акаунт", "вхід, безпека акаунта й профіль"],
  access: ["доступ", "керування доступом, ролі, запрошення, аудит і вебхуки"],
  company: [
    "компанія",
    "налаштування компанії, палітра проекту, назви модулів, панель сценаріїв, перший запуск, майстер, push і «Редагує …»",
  ],
  lists: [
    "списки",
    "списки, фільтри, збережені види, вибір запису, форми записів, клавіші, кошик, імпорт і експорт",
  ],
  documents: [
    "документи",
    "стани й дії документа, потік, рядки, генератор, нумерація, друк, реквізити сторін, закриті періоди",
  ],
  planning: [
    "планування",
    "дошка, календар, повтори, стрічка запису, оформлений текст і фото",
  ],
  messages: [
    "листи",
    "лист, перегляд листа, змінні, шаблони й готові відповіді",
  ],
}

/**
 * Записи рядків кіта мовою `code` (ADR-0110): увесь переклад `lib/i18n-<code>` і його групи. Мова вантажиться
 * цілим чанком, коли людина її обирає; паритет ключів і форм множини з українськими перевіряє тест.
 */
function translationItems(code, inLanguage) {
  return {
    [`lib/i18n-${code}`]: {
      title: `Рядки кіта ${code}`,
      description: `Усі рядки кіта ${inLanguage} тими самими ключами, що в lib/i18n-uk; окремим чанком, коли людина обирає цю мову (ADR-0110). Паритет ключів і форм множини перевіряє тест.`,
      status: "beta",
      demo: "formats",
      spec: ["§11"],
    },
    ...Object.fromEntries(
      Object.entries(TRANSLATION_GROUPS).map(([group, [title, content]]) => [
        `lib/i18n-${code}-${group}`,
        {
          title: `Рядки кіта ${code}: ${title}`,
          description: `Рядки кіта ${inLanguage}, ${content}; входять у lib/i18n-${code}.`,
          status: "beta",
          demo: "formats",
          spec: ["§11"],
        },
      ]),
    ),
  }
}

/** Елементи з кодом: ключ — `<тека>/<файл без розширення>`. */
export const CODE_ITEMS = {
  "lib/utils": {
    title: "cn",
    description:
      "Злиття класів Tailwind із підтримкою утиліт щільності erp-ui.",
    status: "beta",
    spec: ["§6.5"],
  },
  "lib/i18n": {
    title: "Мови інтерфейсу",
    description:
      "i18next + react-i18next: createI18n, українська за замовчуванням, англійська з британськими форматами, російська й німецька (ADR-0110), мови проекту (опція languages, useProjectLanguages, projectLanguagesOf), <html lang>, useLanguage, useErpUiT; у пам'яті лише мова інтерфейсу, інші довантажуються (whenI18nReady, ADR-0009); рядки функції приходять із її чанком — useErpUiT(частина), useStrings і addStrings для рядків проекту (ADR-0094).",
    status: "beta",
    demo: "formats",
    spec: ["§11"],
  },
  "lib/i18n-core": {
    title: "Мови без i18next",
    description:
      "Мови інтерфейсу без i18next і React (ADR-0093): LANGUAGES, Language, DEFAULT_LANGUAGE, LOCALES, isLanguage, toLanguage, projectLanguage; для чистого шару й сервера на TypeScript, lib/i18n реекспортує.",
    status: "beta",
    demo: "formats",
    spec: ["§11"],
  },
  "lib/i18n-namespaces": {
    title: "Рядки модуля",
    description:
      "Свій простір імен i18next для модуля (ADR-0025): useNamespaceResources (українські разом зі сторінками, інші мови — лінивим чанком із повтором), useNamespaceT, перевизначення з файлу розширення — mergeMessages і MessagesOverride; createModuleT — хук перекладу модуля з рядками strings розширення з хука модуля (ADR-0085); рядки інших мов — перелік завантажувачів ModuleLoaders { en, ru, de } (ADR-0110).",
    status: "beta",
    demo: "contacts",
    spec: ["§11", "§17"],
  },
  "lib/i18n-uk": {
    title: "Рядки кіта uk",
    description:
      "Усі рядки кіта українською (простір імен erp-ui) разом: база й рядки функцій, для типів ключів (ErpUiMessages), тестів і паритету; у застосунку база вантажиться на старті, рядки функції — з її чанком (ADR-0094). У режимі розробки createI18n вантажить цей файл, щоб назвати частину, якої бракує (ukParts, kitStringPart); у продакшн-збірку він не йде.",
    status: "beta",
    demo: "formats",
    spec: ["§11"],
  },
  "lib/i18n-uk-base": {
    title: "Рядки кіта uk: база",
    description:
      "Рядки, що завжди в пам'яті (ADR-0094): каркас застосунку (меню, шапка, сесія, вигляд, сповіщення) і загальні рядки компонентів (стани, помилки, форми, перевірки, дати, таблиця); createI18n бере їх на старті.",
    status: "beta",
    demo: "formats",
    spec: ["§11", "§18.5"],
  },
  "lib/i18n-uk-sign-in": {
    title: "Рядки входу uk",
    description:
      "Вхід, реєстрація, відновлення, запрошення, коди й ключі доступу (частина розділу auth, ADR-0094): компонент передає ukSignIn у useErpUiT, рядки приходять із його чанком.",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§11"],
  },
  "lib/i18n-uk-security": {
    title: "Рядки безпеки акаунта uk",
    description:
      "Фактори входу, пристрої, сесії й журнал входів (частина розділу auth, ADR-0094): useErpUiT(ukSecurity).",
    status: "beta",
    demo: "security",
    spec: ["PF01", "§11"],
  },
  "lib/i18n-uk-profile": {
    title: "Рядки профілю uk",
    description:
      "Профіль, API-ключі й налаштування сповіщень (ADR-0094): useErpUiT(ukProfile).",
    status: "beta",
    demo: "profile",
    spec: ["PF01", "PF11", "§11"],
  },
  "lib/i18n-uk-access": {
    title: "Рядки керування доступом uk",
    description:
      "Політика безпеки компанії, скидання факторів і доступ користувача (ADR-0094): useErpUiT(ukAccess).",
    status: "beta",
    demo: "securityPolicy",
    spec: ["PF01", "§11"],
  },
  "lib/i18n-uk-roles": {
    title: "Рядки ролей uk",
    description: "Ролі й запрошення (ADR-0094): useErpUiT(ukRoles).",
    status: "beta",
    demo: "roles",
    spec: ["A2", "PF01", "§11"],
  },
  "lib/i18n-uk-audit": {
    title: "Рядки аудиту uk",
    description: "Журнал аудиту (ADR-0094): useErpUiT(ukAudit).",
    status: "beta",
    demo: "audit",
    spec: ["A5", "§11"],
  },
  "lib/i18n-uk-webhooks": {
    title: "Рядки вебхуків uk",
    description: "Вебхуки й журнал доставок (ADR-0094): useErpUiT(ukWebhooks).",
    status: "beta",
    demo: "integrations",
    spec: ["PF11", "PF17", "§11"],
  },
  "lib/i18n-uk-company": {
    title: "Рядки налаштувань компанії uk",
    description:
      "Реквізити, керівник, логотип і печатка, палітра бренду (ADR-0094): useErpUiT(ukCompany).",
    status: "beta",
    demo: "company",
    spec: ["A1", "§11"],
  },
  "lib/i18n-uk-modules": {
    title: "Назви модулів uk",
    description:
      "Назви модулів каталогу SPEC для пунктів меню розділів, яких ще немає в проекті (ADR-0094): useErpUiT(ukModules).",
    status: "beta",
    demo: "icons",
    spec: ["§14", "§11"],
  },
  "lib/i18n-uk-dev-panel": {
    title: "Рядки панелі сценаріїв uk",
    description:
      "Панель сценаріїв моків (DevPanel, ADR-0094): лише в розробці й на стенді, у перший екран збірки з бекендом не йдуть.",
    status: "beta",
    demo: "data",
    spec: ["§17", "§11"],
  },
  "lib/i18n-en": {
    title: "Рядки кіта en",
    description: "Ті самі рядки англійською; паритет ключів перевіряє тест.",
    status: "beta",
    demo: "formats",
    spec: ["§11"],
  },
  ...translationItems("ru", "російською"),
  ...translationItems("de", "німецькою"),
  "lib/i18n-uk-lists": {
    title: "Рядки списків uk",
    description:
      "Рядки кіта для вкладок-статусів, FilterBar і збережених видів українською; простір імен erp-ui, вантажаться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "data",
    spec: ["§11"],
  },
  "lib/i18n-en-lists": {
    title: "Рядки списків en",
    description:
      "Ті самі рядки списків англійською; входять у lib/i18n-en, паритет ключів перевіряє тест.",
    status: "beta",
    demo: "data",
    spec: ["§11"],
  },
  "lib/i18n-uk-records": {
    title: "Рядки вибору запису uk",
    description:
      "Рядки кіта для вибору запису (UI40) і значень із «Копіювати» (UI43) українською; простір імен erp-ui, вантажаться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "pickers",
    spec: ["§11"],
  },
  "lib/i18n-uk-shortcuts": {
    title: "Рядки клавіш uk",
    description:
      "Рядки довідки гарячих клавіш українською: групи, підписи, слова для скрінрідера; простір імен erp-ui, вантажаться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "shortcuts",
    spec: ["§11"],
  },
  "lib/i18n-en-shortcuts": {
    title: "Рядки клавіш en",
    description:
      "Ті самі рядки довідки клавіш англійською; паритет ключів перевіряє тест.",
    status: "beta",
    demo: "shortcuts",
    spec: ["§11"],
  },
  "lib/i18n-en-records": {
    title: "Рядки вибору запису en",
    description:
      "Ті самі рядки вибору запису й значень англійською; входять у lib/i18n-en, паритет ключів перевіряє тест.",
    status: "beta",
    demo: "pickers",
    spec: ["§11"],
  },
  "lib/i18n-uk-setup": {
    title: "Рядки чек-листа українською",
    description:
      "Рядки чек-листа «Почніть роботу» (ADR-0044): окремий файл простору імен erp-ui, вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "setup",
    spec: ["PF12", "§11"],
  },
  "lib/i18n-uk-wizard": {
    title: "Рядки майстра uk",
    description:
      "Рядки майстра UI06 українською: кроки, кнопки, огляд; простір імен erp-ui, вантажаться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "wizard",
    spec: ["§11", "UI06"],
  },
  "lib/i18n-en-setup": {
    title: "Рядки чек-листа англійською",
    description:
      "Рядки чек-листа «Почніть роботу» (ADR-0044): окремий файл простору імен erp-ui.",
    status: "beta",
    demo: "setup",
    spec: ["PF12", "§11"],
  },
  "lib/i18n-en-wizard": {
    title: "Рядки майстра en",
    description:
      "Ті самі рядки майстра англійською; паритет ключів перевіряє тест.",
    status: "beta",
    demo: "wizard",
    spec: ["§11", "UI06"],
  },
  "lib/currencies": {
    title: "Коди й назви валют",
    description:
      "Довідник ISO 4217 для поля вибору: коди з браузера, назва мовою інтерфейсу (ADR-0043).",
    status: "beta",
    demo: "companyModule",
    spec: ["PF02", "§11"],
  },
  "lib/key-value": {
    title: "Значення «ключ–значення»",
    description:
      "Рядки форми й об'єкт запиту: keyValueRows, keyValueRecord без порожніх рядків, keyValueSchema (помилка біля клітинки, дублікати ключів без урахування регістру), keyValueText для порівняння при конфлікті (UI42, ADR-0047).",
    status: "beta",
    demo: "forms",
    spec: ["UI42"],
  },
  "lib/wizard-progress": {
    title: "Прогрес майстра",
    description:
      "Прогрес майстра UI06: поточний і найдальший крок, чернетка; збереження в браузері (loadWizardProgress, saveWizardProgress, clearWizardProgress) з ключем компанії й людини (ADR-0043).",
    status: "beta",
    demo: "wizard",
    spec: ["§7", "UI06"],
  },
  "lib/shortcuts": {
    title: "Реєстр клавіш",
    description:
      "Єдиний перелік гарячих клавіш кіта: поєднання, групи, перевірка натискання (з фізичною клавішею на нелатинській розкладці), вимикач символьних клавіш (WCAG 2.1.4), підписи й aria-keyshortcuts (ADR-0042).",
    status: "beta",
    demo: "shortcuts",
    spec: ["PF06", "§10"],
  },
  "lib/lazy": {
    title: "Ліниві компоненти",
    description:
      "lazyWithPreload: сторінка чи важка частина окремим чанком із preload (наведення, старт, вільний браузер); збій завантаження — ChunkLoadError з повтором для erp/error-boundary; isChunkLoadError відрізняє його від помилки рендеру; whenIdle (ADR-0009, ADR-0055).",
    status: "beta",
    demo: "appearance",
    spec: ["§18.5"],
  },
  "lib/page-reload": {
    title: "Оновлення сторінки після збою чанка",
    description:
      "reloadPage з міткою, щоб оновлення не ходило по колу; reloadDidNotHelp; holdUnsavedChanges і hasUnsavedChanges: межа помилок знає про незбережені зміни без форм (ADR-0055).",
    status: "beta",
    demo: "states",
    spec: ["§8.1", "§18.5"],
  },
  "lib/announce": {
    title: "Оголошення для скрінрідера",
    description:
      'announce: текст у постійному прихованому live-регіоні (WCAG 4.1.3), бо новий role="status" скрінрідер часто не озвучує; для fallback — LoadingFallback з erp/page-state.',
    status: "beta",
    demo: "data",
    spec: ["§10"],
  },
  "lib/data-table-core": {
    title: "Логіка таблиці даних",
    description:
      "Для erp/data-table без React: опис колонки DataTableColumn (пріоритет, «лишити / перенести / сховати», липка колонка, місце в картці), сортування DataTableSort і великий список WindowedList без ra-core (ADR-0099), вікна по 100 рядків, розкладка колонок за шириною контейнера, навігація гріда W3C APG, можливості TanStack Table 9 (ADR-0016).",
    status: "beta",
    demo: "data",
    spec: ["§9", "§10"],
  },
  "lib/row-selection": {
    title: "Вибір рядків: логіка",
    description:
      "Без React: вибрані записи (переживають сторінки й прокрутку) або «усі за фільтром, крім знятих», лічильник, вибір для запиту масової дії ({ ids } чи { filter, exclude }) (ADR-0018).",
    status: "beta",
    demo: "data",
    spec: ["§8.1"],
  },
  "lib/list-state": {
    title: "Стан списку",
    description:
      "Без React: вкладка-статус, фільтри й сортування ⇄ параметри адреси тим самим синтаксисом, що й API (ADR-0002), порівняння станів, фільтр запиту з вкладкою (ADR-0017).",
    status: "beta",
    demo: "data",
    spec: ["§7", "UI03"],
  },
  "lib/module": {
    title: "Каркас модуля",
    description:
      "Спільне для модулів (ADR-0085): типи ErpModule, ModuleNavItem і ModuleResource (типи модулів — їхні псевдоніми); createModule — модуль з опису: маршрути сторінок у контексті модуля, адреса basePath веде на першу сторінку, preload чанка за тими самими маршрутами, що й роутер; createModuleContext — контекст сторінок і хук модуля, яким сторінки читають розширення на кожен рендер; moduleNavItems — пункти модуля в навігації мовою інтерфейсу, пункт із правом лише тому, хто його має; moduleNavId — активний пункт оболонки за адресою сторінки модуля.",
    status: "beta",
    demo: "contacts",
    spec: ["§14", "§17", "PF09"],
  },
  "lib/module-core": {
    title: "Ресурси модуля",
    description:
      "Типи ModuleResource і ModuleResourceWithActions без React (ADR-0093): назва ресурсу API, підпис і дії прав; їх беруть resources.ts модулів, lib/module реекспортує.",
    status: "beta",
    demo: "contacts",
    spec: ["§17"],
  },
  "lib/document-kind": {
    title: "Вид документа",
    description:
      "Спільне для документних модулів (ADR-0086): тип DocumentKind — ресурс, статуси з тоном і ключем підпису модуля, граф дій, дії зі своїм підписом і підтвердженням, основний шлях смуги етапів (модуль описує вид один раз і додає адреси й розширення); useDocumentStatuses і useDocumentTransitions — статуси й граф мовою інтерфейсу зі змінами розширення, дії кіта підписами кіта; COPY_PARAM і copyPath — адреса нової форми з копією документа.",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§7", "§14", "PF03"],
  },
  "lib/extensions": {
    title: "Точки розширення модуля",
    description:
      "Без React: зміни списку елементів модуля за ключем — додати з місцем (`place`) чи замінити, сховати й замінити (крім закріплених), переставити (applyKeyedChanges); ключі модуля в змінах і місцях перевіряє TypeScript; зміна властивостей елемента модуля без заміни (change: назва й пріоритет колонки, підпис і підказка поля форми); перетворення доданих даних на елементи шаблону (mapKeyedChanges) (ADR-0020).",
    status: "beta",
    demo: "data",
    spec: ["§17", "PF09"],
  },
  "lib/extension-fields": {
    title: "Поля розширення",
    description:
      "Нові поля запису даними (текст, число, дата, так/ні, список, запис із довідника сервера; підписи uk/en): схема контракту з ними (extendSchema), значення для моків (withMockValues), підписи й значення в журналі моків (extensionAuditOptions, запис — назвою з довідника моків), значення з запису модуля (extensionValue), значення з документа-підстави для поля з тим самим ключем, якщо підходить (inheritedFieldValues, ADR-0070), текст мовою інтерфейсу, колонка списку й поле шапки картки, запис — підписом із сервера (useExtensionFields), фільтр панелі (ADR-0020, ADR-0030).",
    status: "beta",
    demo: "data",
    spec: ["§11", "§17", "PF09"],
  },
  "lib/extension-fields-core": {
    title: "Поля розширення як дані",
    description:
      "Типи полів розширення й схеми без React (ADR-0093): extendSchema, extensionShape, withMockValues, inheritedFieldValues, extensionAuditOptions, unknownFieldType; для контрактів, моків і сервера на TypeScript, lib/extension-fields реекспортує.",
    status: "beta",
    demo: "data",
    spec: ["§17", "PF09"],
  },
  "lib/extension-field-types": {
    title: "Типи полів розширення",
    description:
      "Типи для lib/extension-fields: поле розширення (текст, число, дата, так/ні, список, запис із довідника), колонка, зміна колонки модуля, фільтр, вкладка, поле запису текстом (entry) і для шапки (displayEntry), опції журналу моків; unknownFieldType. Проект імпортує їх з lib/extension-fields (ADR-0020, ADR-0030).",
    status: "beta",
    demo: "data",
    spec: ["§17", "PF09"],
  },
  "lib/extension-form": {
    title: "Поля розширення у формі",
    description:
      "Без React: які поля розширення стоять у формі модуля (form.add; обов'язкове поза формою — помилка розробника), схеми перевірки з текстами мовою інтерфейсу, значення форми з запису й значення для запиту (порожнє — null), зміна підпису й підказки поля модуля без заміни (ADR-0020, ADR-0026).",
    status: "beta",
    demo: "contacts",
    spec: ["§8.3", "§17", "PF09"],
  },
  "lib/filters": {
    title: "Фільтри панелі",
    description:
      "Без React: опис фільтра FilterBar (варіанти, період, діапазон суми, запис із довідника сервера) і перетворення між значенням у формі та плоскими параметрами API, активні фільтри для чипів (ADR-0017, ADR-0030).",
    status: "beta",
    demo: "data",
    spec: ["§7", "UI03"],
  },
  "lib/record-source": {
    title: "Довідник проекту",
    description:
      "RecordSource: як проект зі своїм сервером шукає записи за текстом, читає їх за id і називає — для вибору запису й фільтра; RecordSearch і RecordById — стан пошуку, спільний із вибором запису на шарі даних кіта. Без React і ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI40", "§17"],
  },
  "lib/request-failure": {
    title: "Причина відмови запиту",
    description:
      "RequestFailure: немає з'єднання, помилка сервера чи свій текст проекту — для запитів проекту зі своїм сервером; describeError — помилка для консолі без тіла запиту (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["§8.2", "§8.3"],
  },
  "lib/record-label": {
    title: "Підпис запису з довідника",
    description:
      "RecordLabel: назва запису довідника сервера за id для колонки, шапки й чипа фільтра; підписи сторінки — одним запитом getMany (GET /<ресурс>?id=a&id=b); стани «Завантаження…», «Запис не знайдено», «Немає доступу» (403), «Не вдалося завантажити запис». recordOptionTexts — підпис і другий рядок варіанта вибору з полів запису (ADR-0030).",
    status: "beta",
    demo: "contacts",
    spec: ["§8.2", "§17", "UI40", "PF09"],
  },
  "lib/format": {
    title: "Форматери Intl",
    description:
      "Числа, відсотки, гроші з мінорних одиниць (₴ після суми, інші валюти кодом), дати явними стилями без «р.», періоди, відносний час, тиждень ISO, useFormat (мітки часу — у поясі користувача з lib/user-timezone).",
    status: "beta",
    demo: "formats",
    spec: ["§11", "§17"],
  },
  "lib/format-core": {
    title: "Форматери Intl без React",
    description:
      "Ті самі чисті функції форматування з локаллю явно (ADR-0093): числа, гроші, currencyDigits, minorToDecimal, decimalToMinor, дати, періоди, відносний час, тиждень ISO; для чистого шару й сервера на TypeScript, lib/format реекспортує й додає useFormat.",
    status: "beta",
    demo: "formats",
    spec: ["§11", "§17"],
  },
  "lib/user-timezone": {
    title: "Пояс користувача",
    description:
      "Часовий пояс із профілю для показу міток часу: setUserTimeZone (викликає useMe), useUserTimeZone, перевірка поясу IANA.",
    status: "beta",
    demo: "formats",
    spec: ["§11"],
  },
  "lib/time-zone": {
    title: "Перевірка часового поясу",
    description:
      "isTimeZone(zone): чи знає Intl пояс IANA, відповідь запам'ятовується. Окремо від lib/dates, щоб lib/user-timezone на кожній сторінці не тягнув увесь модуль дат (UI41, ADR-0104).",
    status: "beta",
    demo: "recurrence",
    spec: ["§11"],
  },
  "lib/dates": {
    title: "Календарні дати й періоди",
    description:
      'Календарні дати "YYYY-MM-DD" без поясу: перевірка, арифметика, «сьогодні» й кінець дня (`endOfDayIn`) у поясі користувача, мить для дати й часу в поясі за RFC 5545 (`instantIn`), дата з року, місяця й дня, днів у місяці, день тижня ISO, пресети періодів (тиждень з понеділка, квартали), введення дат із клавіатури у форматі мови, час 24 години.',
    status: "beta",
    demo: "fields",
    spec: ["UI39", "§11"],
  },
  "lib/recurrence": {
    title: "Правило повтору",
    description:
      "Контракт UI41: значення Recurrence (перше повторення, правило, пояс IANA), правило — підмножина RRULE RFC 5545 (FREQ DAILY|WEEKLY|MONTHLY|YEARLY, INTERVAL, BYDAY без номера, BYMONTHDAY одне число чи -1, BYMONTH щороку, UNTIL або COUNT); parseRecurrenceRule і formatRecurrenceRule туди й назад; найближчі повторення { date, at } за годинником поясу правила (дня, якого в місяці немає, немає й повтору); recurrenceSkip для тексту; recurrenceSchema для запиту (рядок, як його пише formatRecurrenceRule, пояс IANA). Наступні дати рахує сервер (ADR-0104).",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§11"],
  },
  "lib/recurrence-draft": {
    title: "Повтор у формі",
    description:
      "RecurrenceDraft — поля редактора повтору: recurrenceDraft з сервера, recurrenceFromDraft на сервер, recurrenceDraftSchema (помилка біля поля; та сама перевірка, з якої recurrenceRuleOfDraft будує правило), isRecurrenceUntilBeforeStart для superRefine форми; правило поза підмножиною лишається, як було (UI41, ADR-0104).",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§8.3"],
  },
  "lib/recurrence-text": {
    title: "Повтор людською мовою",
    description:
      "useRecurrenceText: «Щомісяця 5-го, 10 разів», «Кожні 2 тижні в понеділок і п'ятницю о 09:00, до 31.03.2027 включно», «по буднях», пояс правила — коли не пояс користувача (псевдонім того самого поясу — той самий); окремим реченням — день, який повтор пропускає (UI41, ADR-0104).",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§11"],
  },
  "lib/calendar-events": {
    title: "Події календаря",
    description:
      "Контракт UI08: CalendarEvent (початок і кінець — мітка ISO 8601 чи дата на весь день, людина, причина, чому не можна перенести, «Редагує …», адреса запису), CalendarPerson, вид календаря; personColor — один із п'яти кольорів графіків за порядком людей; movedEvent і eventStartParts — перенесення з тією самою тривалістю в поясі календаря; CalendarSlot, clickedSlot і periodSlot — день і час для нової події з кліку чи з видимого періоду (ADR-0122); calendarRangeFilter — фільтр списку за видимим періодом (подія перетинає період чи починається в ньому, ADR-0105).",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§8.1"],
  },
  "lib/data-colors": {
    title: "Кольори з даних",
    description:
      "DATA_COLORS — набір кіта з 10 кольорів для даних (колір послуги, пріоритету, мітки): у записі назва кольору, а не код; DataColor, dataColorSchema для схеми запису, isDataColor. Значення кольорів — токени тем, однакові в усіх палітрах і перевірені на контраст у світлій і темній темі (ADR-0118).",
    status: "beta",
    demo: "selection",
    spec: ["§6.8", "§17"],
  },
  "lib/amount-in-words": {
    title: "Сума прописом",
    description:
      "Сума словами для документів (uk, en-GB): гривня, долар США, євро у всіх формах числа, копійки цифрами чи словами, bigint без втрати копійок; інші валюти — словами з параметра. Іншою мовою документа (ru, de) суми прописом немає: amountInWords бере лише uk і en (звуження — isWordsLanguage), hasCurrencyWords — false, аркуш друкує цифри (ADR-0110).",
    status: "beta",
    demo: "formats",
    spec: ["§11"],
  },
  "lib/document-totals": {
    title: "Підсумки документа",
    description:
      "Чиста функція без React: рядки й знижка документа → суми рядків, ставок і документа в мінорних одиницях, точно в BigInt. Математичне округлення до копійки, знижка відсотком або сумою, знижка документа ділиться між рядками й зменшує базу ПДВ (копійки залишку — найдорожчому рядку), ПДВ за рядком, податок зверху чи вже в ціні; null за межею суми контракту, причина — documentTotalsIssue. Джерело правди — сервер, браузер рахує попередньо (ADR-0056, ADR-0059).",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§17"],
  },
  "lib/document-sums": {
    title: "Суми документа з рядками",
    description:
      "documentSumsOf: тіло документа (валюта, рядки, знижка документа) → рядки з сумами, підсумки totals і total із податком, як їх зберігає сервер; null — суми не склались (межа контракту). Беруть фікстури й моки документів продажу й рахунків (ADR-0056, ADR-0070).",
    status: "beta",
    demo: "salesModule",
    spec: ["UI05", "§17"],
  },
  "lib/currency-conversion": {
    title: "Сума документа в базовій валюті",
    description:
      "documentExchangeSchema: блок контракту документа у валюті — базова валюта, курс і його дата з таблиці курсів компанії, підсумок у базовій валюті (null — курсу немає); convertMinorAmount: мінорні одиниці однієї валюти в іншу за курсом до шести знаків, у BigInt, половина від нуля; documentExchangeOf: перерахунок, як його віддає сервер (null — документ у базовій валюті). Сума в базовій валюті — довідка поруч, а не заміна суми документа (ADR-0071).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["PF02", "§11"],
  },
  "lib/document-lines": {
    title: "Контракт рядка документа",
    description:
      "Спільні zod-схеми пропозиції, замовлення й рахунку: кількість і ціна десятковими рядками, вільний текст чи запис ресурсу проекту, знімок одиниці й податку, знижка відсотком або сумою (одне з двох), суми рядка окремим об'єктом totals, підсумки документа, перевірка межі суми й знижки разом за рядками, тіло документа зі знижкою на документ — documentBodySchemaFor; ті самі перевірки сум (lineTotalsCheck, linesTotalsCheck, bodyTotalsCheck) бере схема форми з текстами мовою інтерфейсу; вид рядка kind: товар, заголовок розділу чи нотатка серед рядків, у суми йдуть лише товари (itemLinesOf), збережені рядки тіла — savedDocumentBodyLineSchema; newDocumentLineId — тимчасовий id нового рядка, copiedDocumentLines — рядки іншого документа для нової форми з новими id і без сум сервера (ADR-0056, ADR-0059, ADR-0060, ADR-0067).",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§17"],
  },
  "lib/ua-ids": {
    title: "Ідентифікатори UA",
    description:
      "ЄДРПОУ, РНОКПП, ІПН платника ПДВ, IBAN UA: нормалізація, контрольні суми, групування IBAN, МФО.",
    status: "beta",
    demo: "formats",
    spec: ["LC12"],
  },
  "lib/payment-qr": {
    title: "QR-код оплати НБУ",
    description:
      "nbuPaymentQr: платіжне посилання формату НБУ 003 (BCD, UCT) — отримувач до 140 символів, IBAN UA, ЄДРПОУ чи РНОКПП, сума в гривнях без зайвих нулів, призначення до 420 символів, UTF-8 у base64url за адресою https://bank.gov.ua/qr/; причина, чому коду немає (currency, iban, code, name, purpose, amount) — замість зламаного QR. Малюється erp/qr-code (ADR-0070).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["LC12", "§11"],
  },
  "lib/phone": {
    title: "Телефони",
    description:
      "Номери будь-яких країн на даних Google (google-libphonenumber): E.164, маска під час введення, перевірка, список країн.",
    status: "beta",
    demo: "formats",
    spec: ["LC12"],
  },
  "lib/appearance": {
    title: "Вподобання вигляду",
    description:
      "Палітра, тема, щільність, сайдбар і мова: атрибути <html>, кеш у localStorage, initAppearance, syncLanguage з i18next; палітра проекту, яку обрав адміністратор (setProjectPalette), і палітра компанії чи бренду (setBrandAppearance): браузер пам'ятає останню; «Як у проекті» (resetAppearance), примірка без збереження (previewPalette) — ADR-0121, ADR-0123.",
    status: "beta",
    demo: "appearance",
    spec: ["§6.2", "§11", "PF11"],
  },
  "lib/appearance-core": {
    title: "Значення вигляду",
    description:
      "Палітри, теми, щільність і сайдбар без DOM та i18next (ADR-0093): їх бере схема профілю компанії lib/company, lib/appearance реекспортує; toPalette — назва палітри з сервера, невідома — null.",
    status: "beta",
    demo: "appearance",
    spec: ["§6.2"],
  },
  "lib/icons": {
    title: "Словник іконок",
    description:
      "Поняття → іконка lucide: модулі A1…T1 і LC01…LC12, статуси, дії з документами, оболонка; HryvniaIcon; IconProvider (лінія 2).",
    status: "beta",
    demo: "icons",
    spec: ["§6.5"],
  },
  "lib/language-names": {
    title: "Назви мов",
    description:
      "Назви мов інтерфейсу їхніми ж мовами («Українська», «English», «Русский», «Deutsch») для перемикачів.",
    status: "beta",
    demo: "appearance",
    spec: ["§11"],
  },
  "lib/api": {
    title: "Конвенції API",
    description:
      "HTTP-клієнт і контракт REST (ADR-0002): плоскі параметри списку, { data, total }, суми за фільтром sumOf → sums (ADR-0100), єдиний формат помилок ApiError, version для конфліктів, X-Company-Id, cookie-сесія; межа часу запиту timeoutMs (сервер мовчить — ApiError offline).",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/api-errors": {
    title: "Перелік кодів помилок API",
    description:
      "Коди помилок одним переліком (ADR-0111): API_ERROR_STATUS — код верхнього рівня → HTTP-статус, CLIENT_ERROR_CODES — коди, які ставить клієнт; FIELD_ERROR_CODES — спільні коди полів fieldErrors одним стилем (too_long, too_large…), fieldErrorCode читає попереднє написання (tooLong); zodFieldErrors зводить помилку zod до кодів для сервера на TypeScript і моків.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/list-params": {
    title: "Краї параметрів списку",
    description:
      "Що сервер відхиляє у запиті списку (ADR-0111): perPage понад стелю адреси (500, службові стрічки — FEED_MAX_PER_PAGE) — 422 too_large, фільтр, сортування чи сума за полем, якого ресурс не має, — 422 unknown_field біля ключа. listParamErrors — перевірка для моків і сервера на TypeScript; staleListParams читає таку відповідь на клієнті.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/endpoints": {
    title: "Перелік адрес API",
    description:
      "Запис адреси даними (ADR-0109): метод, шлях, схема тіла, схема відповіді, ADR. callEndpoint викликає клієнт за записом і виводить тип тіла зі схеми; endpointPath і endpointRoute будують шлях.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/resource-endpoints": {
    title: "Адреси ресурсу",
    description:
      "Загальні адреси будь-якого ресурсу (ADR-0109): список, запис, створення, зміна, видалення, пачка, імпорт, закріплення, замок редагування, перехід статусу, потік документів; задачі й налаштування списку.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/api-endpoints": {
    title: "Зведений перелік адрес",
    description:
      "API_ENDPOINTS: усі карти адрес кіта одним об'єктом (ADR-0109) для довідника docs/erp-ui/API.md і сервера на TypeScript; застосунок його не імпортує.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/mock-idempotency": {
    title: "Ключ ідемпотентності в моках",
    description:
      "createRequestPrints: відбитки тіл за ключем requestId (ADR-0111) — повтор із тим самим тілом повертає перший результат, з іншим тілом — 409 request_id_reused; filePrint — файл у відбитку multipart-тіла.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/mock-endpoint": {
    title: "Обробник мока за записом адреси",
    description:
      "mockEndpoint: обробник MSW з методом і шляхом запису переліку (ADR-0109); у тестах і розробці звіряє прийняте тіло зі схемою запису.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/dev-build": {
    title: "Режим розробки",
    description:
      "isDevBuild, isTestRun і devWarnOnce: підказки розробникові в консолі раз на причину; у продакшн-збірці гілка випадає.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/query-client": {
    title: "QueryClient застосунку",
    description:
      "createQueryClient: один тихий повтор читання через 1 с після збою мережі чи 5xx, без повтору 4xx (401 одразу до SessionGuard) і мутацій, свіжість даних 30 с (ADR-0029).",
    status: "beta",
    demo: "data",
    spec: ["§17", "§8.1"],
  },
  "lib/data-provider": {
    title: "dataProvider ra-core",
    description:
      "createDataProvider: getList/getOne/getMany/create/update/delete за конвенціями API; getMany просить добірку частинами по 100 (GET_MANY_CHUNK_SIZE, ADR-0111); суми списку — meta.sumOf у запиті, meta.sums у результаті (listSums, ADR-0100); update надсилає змінені поля + version; масові дії — startBulk, getJob, retryJob (lib/jobs, ADR-0018); закріплення й розмір сторінки — setPinned, getListSettings, saveListSettings (ADR-0024); дія над записом за графом переходів — runTransition (ADR-0057); потік документів — getDocumentFlow (ADR-0061).",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/auth": {
    title: "Вхід і права",
    description:
      "createAuthProvider (ADR-0003): httpOnly cookie + 2FA (TOTP), /me з ролями, правами й компаніями, hasPermission із діями ra-core.",
    status: "beta",
    demo: "data",
    spec: ["PF01", "A2"],
  },
  "lib/auth-core": {
    title: "Схеми й адреси входу",
    description:
      "Схеми способів входу, кроків, сесії й тіл запитів входу та AUTH_ENDPOINTS без клієнта й ra-core (ADR-0093, ADR-0109): lib/auth реекспортує.",
    status: "beta",
    demo: "data",
    spec: ["PF01", "A2"],
  },
  "lib/platform-api": {
    title: "API платформи",
    description:
      "createPlatformApis (ADR-0092): акаунт, безпека, аудит, вебхуки, ролі, запрошення, сповіщення, канал подій, стрічка, компанія для authProvider. Код API, якого оболонка на старті не потребує, вантажиться окремим чанком при першому виклику; методи — власні поля, тож адаптер перевизначає їх як завжди.",
    status: "beta",
    demo: "data",
    spec: ["PF01", "§18.5"],
  },
  "lib/auth-factors": {
    title: "Методи підтвердження",
    description:
      "AUTH_FACTORS і SETUP_FACTORS без залежностей: схема входу бере їх на першому екрані, lib/auth і lib/account реекспортують (ADR-0092).",
    status: "beta",
    demo: "data",
    spec: ["PF01"],
  },
  "lib/localized-text": {
    title: "Текст за мовами",
    description:
      "localizedText і localizedTextSchema без залежностей кіта: рядок однією мовою чи { uk, en } мовою інтерфейсу. Компонент, якому потрібен лише переклад рядка, не тягне lib/auth; той реекспортує ці імена (ADR-0092).",
    status: "beta",
    demo: "data",
    spec: ["§11"],
  },
  "lib/ra-core": {
    title: "Шов ra-core",
    description:
      "Усе, що кіт бере з ra-core, одним файлом (ADR-0090): обгортка застосунку CoreAdminContext; дані — useGetList, useGetOne, useCreate, useUpdate, useDelete, useDataProvider…; вхід і права — useAuthenticated, useCanAccess, useLogout…; навігація — LinkBase, useNavigate, useLocation, useBlocker; типи RaRecord, DataProvider, AuthProvider… Кіт імпортує ra-core лише звідси (ESLint), проект — теж з @/lib/ra-core.",
    status: "beta",
    demo: "data",
    spec: ["§3.1", "§4", "§17"],
  },
  "lib/company-scope": {
    title: "Поточна компанія",
    description:
      "Вибрана компанія для X-Company-Id і ключів кешу: getCompanyId/setCompanyId/subscribeCompany, syncCompany з профілю, companyScope для ключів запитів.",
    status: "beta",
    demo: "company",
    spec: ["PF02"],
  },
  "lib/preferences": {
    title: "Вподобання на сервері",
    description:
      "syncPreferences: після входу застосовує вподобання з /me/preferences і зберігає кожну зміну, яку зробила людина; chosen каже серверу, що обрано, наявний сервер отримує п'ять значень, як раніше (PF11, ADR-0123).",
    status: "beta",
    demo: "data",
    spec: ["PF11", "§6.2"],
  },
  "lib/preferences-core": {
    title: "Схема вподобань",
    description:
      "preferencesSchema і PREFERENCES_ENDPOINTS без сховища й i18next (ADR-0093, ADR-0109): lib/preferences реекспортує.",
    status: "beta",
    demo: "data",
    spec: ["PF11", "§6.2"],
  },
  "lib/ra-i18n": {
    title: "i18nProvider ra-core",
    description:
      "Повідомлення ra-core з рядків кіта мовою інтерфейсу; i18next лишається єдиним джерелом мови.",
    status: "beta",
    demo: "data",
    spec: ["§11"],
  },
  "lib/mock-scenarios": {
    title: "Сценарії моків",
    description:
      "success, error, empty, slow, conflict, forbidden, offline — для всіх ресурсів або окремо; вибір у localStorage.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/mocks": {
    title: "Мок-сервер MSW",
    description:
      "createPlatformHandlers (вхід, /me, вподобання, безпека, аудит, вебхуки, сповіщення) і createResourceHandlers (CRUD, фільтри, сортування, пагінація, права, версії, компанії, позначка заборон deniedActions на спільних записах — ADR-0037, «свої» записи й свій код проекту responsibleField і deniedActions — ADR-0039; зміни — у журнал аудиту й на шину подій) за контрактами API; db.select, db.patch і db.remove — для масових дій (lib/mock-jobs), afterDelete — що ще змінює сервер після видалення (ADR-0066); pins: true — закріплення записів (lib/mock-lists); detailFields — вкладені колекції зберігаються з записом, у список не йдуть, auditValue — їх показ у «було → стало» (ADR-0028). Своя перевірка сервера перед записом із запиту (validateWrite, 422) і дії після нього (afterWrite): закриті періоди PF13 (ADR-0069).",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/mock-records": {
    title: "Записи мок-ресурсу",
    description:
      "Фільтри й сортування списку за ADR-0002, унікальні поля, компанія запису, обгортки доступу до ресурсу (ADR-0037, ADR-0039); чисті функції для createResourceHandlers. Краї списку (ADR-0111): mockListFields — поля ресурсу зі схеми, invalidListParams — 422 на сторінку понад межу й невідоме поле; fieldErrors зводить помилку zod до кодів переліку. mockLinkErrors — поле з id запису іншої компанії: 422 invalid (ADR-0036).",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/mock-resource-audit": {
    title: "Журнал змін мок-ресурсу",
    description:
      "Кожна зміна запису мок-ресурсу — подія журналу аудиту з «було → стало» й подія на шині (вебхуки, реальний час) для createResourceHandlers. Особистий запис (ADR-0114, задача без проекту) — у журналі компанії без назви й змін, на шині — лише id і версія.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "hooks/use-palette-actions": {
    title: "usePaletteActions",
    description:
      "Дії відкритого запису в палітрі команд: картка описує їх даними, палітра показує першою групою, неактивні з причиною (ADR-0044).",
    status: "beta",
    demo: "shortcuts",
    spec: ["§7", "PF06", "UI15"],
  },
  "hooks/use-setup-dismissals": {
    title: "useSetupDismissals",
    description:
      "Вибір «Не потрібно» в чек-листі «Почніть роботу»: окремо для кожної компанії, у цьому браузері (ADR-0044).",
    status: "beta",
    demo: "setup",
    spec: ["PF12"],
  },
  "hooks/use-wizard": {
    title: "useWizard",
    description:
      "Стан майстра UI06: крок, найдальший відкритий, далі з перевіркою чи збереженням кроку, пропуск, помилка з повтором, захист від подвійного запиту (ADR-0043).",
    status: "beta",
    demo: "wizard",
    spec: ["§7", "UI06"],
  },
  "hooks/use-shortcut": {
    title: "useShortcut",
    description:
      "Клавіша на весь застосунок із реєстру lib/shortcuts: слухає вікно, поважає поле вводу й вимикач символьних клавіш.",
    status: "beta",
    demo: "shortcuts",
    spec: ["PF06", "§10"],
  },
  "hooks/use-me": {
    title: "useMe",
    description:
      "Профіль поточного користувача з кешу TanStack Query: null — гість; useHasPermission; useRefreshMe — перечитати профіль із сервера.",
    status: "beta",
    demo: "data",
    spec: ["PF01", "A2"],
  },
  "hooks/use-company": {
    title: "useCompany",
    description:
      "Поточна компанія і перемикання для CompanySwitcher: скасовує запити, скидає дані попередньої компанії, перечитує профіль.",
    status: "beta",
    demo: "company",
    spec: ["PF02"],
  },
  "hooks/use-windowed-list": {
    title: "useWindowedList",
    description:
      "Великий список із сервера вікнами по 100 через dataProvider ra-core: лише видимі вікна плюс запас, ключі як у useGetList (збереження оновлює рядки), компанія в ключі, попередні рядки під час нового фільтра, повтор вікна, що не завантажилось (ADR-0016).",
    status: "beta",
    demo: "data",
    spec: ["§8.1", "§17", "§18.1"],
  },
  "hooks/use-list-state": {
    title: "Стан списку в адресі",
    description:
      "useListState: вкладка, фільтри, сортування й вид в адресі сторінки (роутер дає застосунок), вид за замовчуванням при відкритті без параметрів, «змінено», «Стандартний» (ADR-0017).",
    status: "beta",
    demo: "data",
    spec: ["§7", "UI03", "PF06"],
  },
  "hooks/use-stale-list-params": {
    title: "Старе поле у списку",
    description:
      "useStaleListParams: сервер відповів 422 unknown_field на фільтр чи сортування списку (збережений вид або закладка з полем, якого ресурс уже не має) — поле прибирається зі стану й адреси, список повторює запит, людина бачить сповіщення; поля вкладки й постійного фільтра не чіпає (ADR-0111). Підключено в useListReport.",
    status: "beta",
    demo: "data",
    spec: ["§7", "§17"],
  },
  "hooks/use-debounced-value": {
    title: "Значення після паузи",
    description:
      "useDebouncedValue: рядок, що не змінювався вказаний час, — пошук чекає паузу після останньої літери (ADR-0023).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI40"],
  },
  "hooks/use-request": {
    title: "Запит проекту",
    description:
      "useRequest: запит проекту зі своїм сервером для масової дії чи закріплення — відповідь, текст причини відмови мовою інтерфейсу чи «Скасувати» в повторному підтвердженні; помилку, крім помилок API кіта, видно в консолі. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["§8.2"],
  },
  "hooks/use-record-source": {
    title: "Дані довідника проекту",
    description:
      "useSourceSearch: пошук варіантів у довіднику проекту (RecordSource) — пауза після останньої літери, скасування попереднього запиту, повтор, офлайн; useSourceRecords і useSourceRecordById — записи за id для підписів. Без бібліотеки даних (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI40", "§8.1"],
  },
  "hooks/use-pin-state": {
    title: "Стан закріплення",
    description:
      "usePinState: вибраний стан, поки запит іде, без повторних натискань, оголошення для скрінрідера; запит дає hooks/use-pin чи erp/pin-button. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["§7", "§10"],
  },
  "hooks/use-row-selection": {
    title: "Вибір рядків",
    description:
      "useRowSelection(scope): вибір для DataTable і масових дій — окремі записи чи всі за фільтром; інший фільтр чи компанія скидають вибір, сортування й сторінка — ні (ADR-0018); без react-query (ADR-0120).",
    status: "beta",
    demo: "data",
    spec: ["§8.1"],
  },
  "hooks/use-job": {
    title: "Стан фонової задачі",
    description:
      "useJob(id): опитування GET /jobs/:id раз на секунду, поки задача йде (і у фоновій вкладці); збій опитування (зокрема немає відповіді за 10 с) не зупиняє його, isJobPollFailing — чи показувати «перевіряємо знову»; після завершення перечитує дані ресурсу (ADR-0018).",
    status: "beta",
    demo: "data",
    spec: ["PF15", "§8.1"],
  },
  "hooks/use-list-counts": {
    title: "Лічильники вкладок",
    description:
      "useListCounts: скільки записів у кожній вкладці-статусі з поточними фільтрами; запит getList з одним рядком на вкладку, ключі як у ra-core, тож лічильники оновлюються після збереження (ADR-0017).",
    status: "beta",
    demo: "data",
    spec: ["§7"],
  },
  "hooks/use-saved-views": {
    title: "Збережені види: дані",
    description:
      "useSavedViews: особисті види ресурсу з /me/views і зміни в них; зміна одразу в кеші, далі перечитування; після помилки (409) список перечитується; запит видів без повторів, щоб список не чекав (PF11, ADR-0017).",
    status: "beta",
    demo: "data",
    spec: ["PF11"],
  },
  "hooks/use-list-settings": {
    title: "Розмір сторінки: дані",
    description:
      "useRememberedPerPage: розмір сторінки списку з особистих налаштувань /me/list-settings/<ресурс>; список чекає на них, щоб не просити сторінку двічі; вибір діє одразу й зберігається на сервері, помилка — типовий розмір без повідомлення (ADR-0024). useCollapsedColumns: згорнуті колонки дошки в тих самих налаштуваннях, без збереженого — колонки модуля (ADR-0100).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "PF11"],
  },
  "hooks/use-pin": {
    title: "Закріплення: дані",
    description:
      "usePin: закріпити чи відкріпити запис для себе; поки запит іде — вибраний стан і жодного повтору; далі оголошення для скрінрідера й перечитування ресурсу; межа закріплених і інші помилки — сповіщенням (ADR-0024).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§10"],
  },
  "hooks/use-tab-in-view": {
    title: "Активна вкладка у видимій частині",
    description:
      "useTabInView: на вузькому контейнері смуга вкладок прокручується вбік, щоб вибрана вкладка була видна (вкладки-статуси, вкладки Object Page).",
    status: "beta",
    demo: "organizations",
    spec: ["§9"],
  },
  "hooks/use-record-search": {
    title: "Вибір запису: дані",
    description:
      "useRecordSearch: перша сторінка getList ресурсу з пошуком q на сервері, пауза 300 мс після останньої літери, попередні варіанти видно під час нового запиту; useRecordById: запис значення для підпису поля (щойно вибраний — без запиту, видалений — 404) (UI40, ADR-0023).",
    status: "beta",
    demo: "pickers",
    spec: ["UI40"],
  },
  "hooks/use-record-form": {
    title: "Збереження форми запису",
    description:
      "useRecordForm: форма на react-hook-form з налаштуваннями кіта й схемою zod, створення (POST) і зміна (PATCH лише змінених полів з version); конфлікт 409 — порівняння змінених полів (current розбирає схема запису), «Зберегти мої зміни» чи «Взяти збережене»; 422 fieldErrors — біля полів; «Змін немає»; офлайн — одразу помилка; захист від повторної відправки; списки ресурсу перечитуються; toPayload отримує запис, до якого застосовують зміну (після конфлікту — збережений зараз), fieldOfServerError — поле форми для помилки елемента колекції, serverErrorText — свій текст для коду 422 ресурсу (ADR-0002, ADR-0026, ADR-0028). Код 422 period_locked — «Цей період закрито» біля поля дати (PF13, ADR-0069).",
    status: "beta",
    demo: "contacts",
    spec: ["§8.2", "§8.3", "§17"],
  },
  "hooks/use-virtual-rows": {
    title: "useVirtualRows",
    description:
      "Віртуальні рядки erp/data-table на TanStack Virtual (грід і картки): рядок у фокусі лишається в DOM на своєму місці й на екрані, коли рядки над ним змінюють висоту; видимі рядки → вікна джерела, новий список — з початку; повтор невдалого вікна в першому його рядку (ADR-0016).",
    status: "beta",
    demo: "data",
    spec: ["§10", "§18.1"],
  },
  "hooks/use-window-rows": {
    title: "useWindowRows",
    description:
      "Віртуальні рядки форми у вікні сторінки на TanStack Virtual (useWindowVirtualizer): прокручується сама сторінка, рядки поза екраном, які мають лишитися в DOM (у фокусі, куди піде фокус, перший із помилкою), за порядком; висота невиміряних — середня з виміряних, а на порозі — висоти рядків, які до порога були в DOM, тож рядки на екрані лишаються на місці й прокрутка не стрибає; відступ списку переміряється зі зміною висоти сторінки; у вкладеній прокрутці (діалог, шторка) малюються всі рядки (ADR-0060).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI05", "§10", "§18.1"],
  },
  "hooks/use-field-controller": {
    title: "useFieldController",
    description:
      "Легке з'єднання поля з формою react-hook-form для FormField: значення, onChange, onBlur, ref і стан поля, як у useController, але поле підписане лише на свою помилку, торкання, зміну й перевірку, тож поле, що з'являється, зникає чи змінює ім'я, не копіює весь стан форми (ADR-0063).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI05", "§8.3", "§18.1"],
  },
  "hooks/use-countdown": {
    title: "Відлік секунд",
    description:
      "useCountdown: start(секунди) з цієї миті, secondsLeft щосекунди (повтор коду, «Забагато спроб» за Retry-After); formatMinutesSeconds — «1:42».",
    status: "beta",
    demo: "lightLogin",
    spec: ["PF01"],
  },
  "hooks/use-auth-request": {
    title: "Запит форми входу",
    description:
      "useAuthRequest: один запит за раз, причина відмови (AuthFormFailure від проекту, помилка API кіта чи збій мережі), відлік після «Забагато спроб», holdOnSuccess — форма зайнята, поки проект переходить далі; useSettleAuthRequest — те саме без стану форми; authFailureText — текст причини мовою інтерфейсу. Без ra-core (ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01", "§8.3"],
  },
  "hooks/use-photo-choice": {
    title: "Стан поля фото",
    description:
      "usePhotoChoice: до max фото (типово 4), перевірка типу (JPEG, PNG, WebP) і розміру джерела, файл без розміру (SVG) чи нечитабельний — відмова з причиною, те саме фото вдруге — ні (відбиток вмісту); адреси blob: відкликаються при прибиранні й виході; move() переставляє фото (перше — головне); settled() дочікується фото, що ще читаються (частина UI11, ADR-0101, ADR-0103).",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§10"],
  },
  "hooks/use-photo-drop": {
    title: "Вставка й перетягування фото",
    description:
      "usePagePaste і useDropZone для erp/photo-input: скриншот із буфера бере поле, яке видно (не прихована вкладка, не за модальним вікном), текст у полі вводу не перехоплюється; перетягування підсвічує поле лише для файлів, файл повз поле браузер не відкриває (частина UI11, ADR-0101).",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§10"],
  },
  "hooks/use-element-size": {
    title: "useElementSize",
    description:
      "Ширина чи висота елемента за ResizeObserver і висота області прокрутки «до низу екрана» (100dvh мінус відступ) для erp/data-table.",
    status: "beta",
    demo: "data",
    spec: ["§9"],
  },
  "hooks/use-focus-heading": {
    title: "Фокус на h1 після переходу",
    description:
      "useFocusHeadingOnNavigation(heading, location, ready): після переходу між сторінками фокус на заголовку (WCAG 2.4.3) — один раз на перехід, не на першому екрані й не забираючи фокус у людини, що пішла деінде; адресу дає роутер застосунку. Для шаблонів List Report і Object Page. useFocusHeadingOnMount(heading): заголовок на місці зниклого вмісту (стан замість сторінки, екран входу після повтору чи виходу) бере фокус, коли фокус загубився.",
    status: "beta",
    demo: "data",
    spec: ["§10"],
  },
  "hooks/use-settled-announcement": {
    title: "Оголошення після паузи",
    description:
      "useSettledAnnouncement(key, message): скрінрідер чує текст перегляду, коли людина змінила поле й зробила паузу, а не на кожну цифру; перший показ і зміни не від людини не звучать. Для erp/numbering-preview і erp/recurrence-editor.",
    status: "beta",
    demo: "recurrence",
    spec: ["§10"],
  },
  "hooks/use-tab-counter": {
    title: "Лічильник у вкладці",
    description:
      "useTabCounter(count): «(3) Рахунки» в назві вкладки, повертає лічильник, коли сторінка міняє назву сама (ADR-0046).",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19"],
  },
  "hooks/use-push-sync": {
    title: "Web push у вкладці",
    description:
      "usePushSync(onNavigate): звірка підписки під час запуску, оновлення лічильника з push, перехід за натиснутим сповіщенням (ADR-0046).",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19"],
  },
  "hooks/use-page-heading": {
    title: "h1 сторінки модуля",
    description:
      "usePageHeading(title, ready): фокус на h1 після переходу (useFocusHeadingOnNavigation з адресою React Router) і назва вкладки браузера; зміна мови фокус не чіпає (ADR-0025).",
    status: "beta",
    demo: "contacts",
    spec: ["§10"],
  },
  "hooks/use-card-record": {
    title: "Запис картки модуля",
    description:
      "useCardRecord(resource, id): запис картки (GET /<ресурс>/:id) у компанії користувача — одразу з кешу списку, далі з відповіді; 404 — «не знайдено» сторінки, збій при записі з кешу — помилка секції з повтором, немає мережі — «немає з'єднання» (ADR-0019, ADR-0025).",
    status: "beta",
    demo: "contacts",
    spec: ["§7", "§8.1"],
  },
  "hooks/use-tab-param": {
    title: "Вкладка картки в адресі",
    description:
      "useTabParam(): вибрана вкладка картки модуля в адресі (?tab=) на React Router без нового запису історії; стан переходу лишається для «До списку» (ADR-0024); useSearchParamState(name) — те саме для будь-якого вибору на сторінці, напр. ролі (?role=, ADR-0033).",
    status: "beta",
    demo: "contacts",
    spec: ["§7"],
  },
  "hooks/use-role-draft": {
    title: "Чернетка ролі",
    description:
      "useRoleDraft(role, resources): назва, опис і права ролі, які людина змінює, і збережене на сервері; свіжі дані ролі (після 409 чи збереження) — свої зміни поверх них (rebasePermissions), після «Зберегти» збережене — одразу основа (ADR-0033). Частина erp/role-detail.",
    status: "beta",
    demo: "roles",
    spec: ["A2"],
  },
  "hooks/use-record-transition": {
    title: "Дія за графом переходів",
    description:
      "useRecordTransition({ resource, record, onCreated, lockedReason }): POST /<ресурс>/:id/<дія> з версією й причиною, одна дія за раз; 403 — причина з позначки current на кнопці й текстом (словами модуля, якщо дав lockedReason), 409 — дані для порівняння, повтор із новою версією; новий документ після amend, reverse і дії з creates — onCreated, списки ресурсу creates перечитуються (ADR-0057, ADR-0067).",
    status: "beta",
    demo: "document",
    spec: ["PF03", "§8.2", "§8.4"],
  },
  "hooks/use-period-lock": {
    title: "Закритий період в інтерфейсі",
    description:
      "usePeriodLock: запис period-lock/current компанії, чинний виняток того, хто дивиться (закінчився — перечитування в ту ж мить), isClosed(date); бекенд без закритих періодів (404) — закритих періодів немає; стани завантаження, збою й офлайн. usePostingDate: перший відкритий день (min для DateInput) і підказка під полем дати документа; дату закритого періоду з клавіатури відхиляє сервер 422 period_locked біля поля (PF13, ADR-0069).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§8", "§8.3"],
  },
  "hooks/use-company-today": {
    title: "Сьогодні компанії",
    description:
      "useCompanyToday: сьогоднішній день у часовому поясі компанії (timezone профілю, ADR-0112) для закритих періодів, років компанії й винятків; без поясу в профілі — пояс людини; підказка людині, у якої зараз інший день, ніж у компанії.",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§17"],
  },
  "hooks/use-trash": {
    title: "Кошик в інтерфейсі",
    description:
      "useTrashSettings: строк і ресурси кошика компанії (GET /trash/settings, раз на компанію, перечитує через TRASH_SETTINGS_STALE_MS, без повтору); useKeepsInTrash(resource): чи переносить сервер записи ресурсу в кошик, бекенд без кошика чи збій налаштувань — ні (видалення з підтвердженням); useMovedToTrash: сповіщення «Перенесено в кошик» зі «Скасувати», що не зникає само (SPEC §8.2, рівень 1); useRestoreErrorMessage: запису вже немає (404), його місце зайняв інший (409 restore_conflict); useTrashRefresh — списки ресурсу й кошик (PF16, ADR-0095).",
    status: "beta",
    demo: "trash",
    spec: ["PF16", "§8.2"],
  },
  "hooks/use-trash-restore": {
    title: "Відновлення з кошика",
    description:
      "Частина erp/trash-view: useTrashRestore({ resource, recordHref, afterRestore }) — «Відновити» в рядку кошика: рядок зайнятий, поки йде запит, після — зникає з кешу одразу, сповіщення з «Відкрити» картку чи причиною збою, перечитування. Окремим файлом, щоб картки, які лише видаляють, не вантажили код відновлення. Ставиться разом з erp/trash-view (PF16, ADR-0095).",
    status: "beta",
    demo: "trash",
    spec: ["PF16", "§8"],
  },
  "hooks/use-line-dictionaries": {
    title: "Довідники рядків документа",
    description:
      "useLineDictionaries(enabled): одиниці й ставки податку компанії (units, taxes модуля A6) і типові значення нового рядка (dictionary-defaults) для редактора рядків; без модуля A6 (404) — рядок вільним текстом; вантажиться, лише коли документ можна змінити (ADR-0059, ADR-0070).",
    status: "beta",
    demo: "salesModule",
    spec: ["UI05", "§17"],
  },
  "hooks/use-record-access": {
    title: "Дія над записом",
    description:
      "useRecordAccess({ resource, action, record }): право ролі (useCanAccess) і позначка сервера на записі (deniedActions) разом — canAccess, isPending і причина заборони запису текстом для неактивної дії (SPEC §8.4); useRecordDenialReason — причина для комірок списку; слова модуля для своїх кодів — moduleText чи RecordDenialText (ADR-0037, ADR-0067, ADR-0086).",
    status: "beta",
    demo: "contacts",
    spec: ["§8.4", "§17", "A2"],
  },
  "hooks/use-realtime": {
    title: "Стан і події каналу",
    description:
      "useRealtimeStatus: open означає, що опитувати не треба. useRealtimeEvent: слухати події каналу, поки компонент змонтовано (ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19"],
  },
  "hooks/use-email-composer": {
    title: "Стан листа",
    description:
      "useEmailComposer: перевірка листа, підстановка шаблону, готової відповіді й значень, підпис, надсилання зі сталим requestId, помилки сервера біля полів; частина erp/email-composer (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "§8.2"],
  },
  "hooks/use-message-templates": {
    title: "Шаблони листів компанії",
    description:
      "useMessageTemplates(вид) і useTemplatesFor(вид, ресурс, enabled): шаблони й готові відповіді компанії одним переліком; без права message-templates:read запиту немає (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08"],
  },
  "hooks/use-edit-session": {
    title: "Сеанс редагування на сторінці форми",
    description:
      "useEditSession({ resource, id, access, hasRecord, deniedReason, enabled }): право й позначка сервера разом із блокуванням «Редагує …» на час сторінки форми — хто редагує (для erp/edit-lock-notice), причина й режим лише для читання, поки немає права, запис забороняє зміну, його редагує інша людина чи перше взяття блокування ще не відповіло; блокування береться знову, коли інша людина відпустила запис (SPEC §8.2, ADR-0051, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["PF19", "§8.2", "§8.4"],
  },
  "hooks/use-edit-lock": {
    title: "«Редагує …»",
    description:
      "useEditLock({ resource, id }): хто редагує запис, причина для неактивної «Редагувати», acquire перед формою, подовження, поки людина працює, release після (SPEC §8.2, ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19", "§8"],
  },
  "hooks/use-document-flow": {
    title: "Потік документа з сервера",
    description:
      "useDocumentFlow(resource, id): GET /<ресурс>/:id/flow через getDocumentFlow провайдера, ключ запиту від ресурсу, тож дія над документом і подія каналу про нього перечитують потік; показує його erp/document-flow (UI13, ADR-0061).",
    status: "beta",
    demo: "document",
    spec: ["UI13", "§17"],
  },
  "hooks/use-history-refresh": {
    title: "Свіжа історія картки",
    description:
      "useHistoryRefresh(version): журнал «Історія» картки перечитується, коли змінюється версія запису; перша версія після завантаження — не зміна (ADR-0019).",
    status: "beta",
    demo: "contacts",
    spec: ["§7"],
  },
  "hooks/use-extended-list": {
    title: "Список модуля з розширенням",
    description:
      "useExtendedList(columns, filters, tabs, extension, locked): колонки, фільтри й вкладки списку модуля зі змінами файлу розширення проекту — нові з полів розширення, сховати, перемістити, змінити колонку модуля; locked — колонки, яких розширення не ховає (ADR-0020, ADR-0025).",
    status: "beta",
    demo: "contacts",
    spec: ["§7", "§17"],
  },
  "hooks/use-email-link-token": {
    title: "Токен із листа поза адресою",
    description:
      "useEmailLinkToken(screen): токен посилання з листа (новий пароль, запрошення, вхід за посиланням) — з ?token= адреси, далі геть із рядка адреси й записів історії вкладки (запис замінюється); поки екран змонтовано, живе в sessionStorage вкладки, тож оновлення сторінки форму не губить; перехід із екрана в застосунку його стирає, а clearEmailLinkTokens — вхід і екран входу, куди веде кожен вихід. Ставиться над межею помилок екрана. Роутер — через ra-core.",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§10"],
  },
  "hooks/use-grid-keyboard": {
    title: "useGridKeyboard",
    description:
      "Клавіатура гріда за W3C APG: одна зупинка Tab, стрілки, Home/End, Ctrl+Home/End, PageUp/PageDown, Enter/F2 у клітинку з кількома елементами (Tab між ними) і Esc назад; клітинки фокусуються кліком; рядок у фокусі рендериться одразу. Для erp/data-table.",
    status: "beta",
    demo: "data",
    spec: ["§10"],
  },
  "hooks/use-company-profile": {
    title: "useCompanyProfile",
    description:
      "Профіль поточної компанії (реквізити, зображення, філії, палітра) зі спільного кешу; у корені — палітра компанії типовою.",
    status: "beta",
    demo: "company",
    spec: ["A1", "§6.2"],
  },
  "hooks/use-api-error-message": {
    title: "useApiErrorMessage",
    description:
      "Текст помилки API за кодом мовою інтерфейсу; відповідь зовнішнього сервісу — в дужках.",
    status: "beta",
    demo: "data",
    spec: ["§8.3"],
  },
  "lib/session": {
    title: "Стан сесії",
    description:
      "Термін сесії з заголовка X-Session-Expires-At, активність користувача по всіх вкладках, події входу й виходу між вкладками.",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "lib/auth-failure": {
    title: "Причина відмови входу",
    description:
      "AuthFormFailure — чому сервер не прийняв форму (невірні дані, код не підійшов, забагато спроб із секундами, недійсне посилання, офлайн, помилка сервера, свій текст), AuthFormResult — відповідь запиту форми; isReauthCancelled — людина сама скасувала підтвердження. Без залежностей (ADR-0099, ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01"],
  },
  "lib/account": {
    title: "Контракт безпеки акаунта",
    description:
      "Фактори (застосунок, SMS, email, ключі доступу), резервні коди, сесії, довірені пристрої, журнал входів, листи про новий вхід — provider.account.",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "lib/passkey": {
    title: "Ключі доступу й WebOTP",
    description:
      "Обгортки WebAuthn (passkeys) у JSON-формі й автозаповнення коду з SMS (WebOTP); скасування — PasskeyCancelledError.",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "lib/password": {
    title: "Надійність пароля",
    description:
      "Легка оцінка надійності без словників: довжина, різноманітність, послідовності, збіг з email чи ім'ям.",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "lib/form-control": {
    title: "Пропси поля форми",
    description:
      "FormControlProps: id, aria-invalid, aria-describedby, readOnly, disabled, які FormField дає полю. Окремо від react-hook-form: поле (FormSelect) бере тип без бібліотеки форм (ADR-0099).",
    status: "beta",
    demo: "forms",
    spec: ["§8.3"],
  },
  "lib/brand-icons": {
    title: "Логотипи провайдерів входу",
    description:
      "Google «G» (офіційні кольори) і Apple (CC0, currentColor) — лише для кнопок «Увійти через …».",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§20"],
  },
  "lib/mock-server": {
    title: "Основа мок-сервера",
    description:
      "Відповіді з терміном сесії, сценарії, ковзна сесія, користувачі моків, «надіслані» SMS і листи, маскування адрес, пачка змін (стан у localStorage — раз на партію масової дії).",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "lib/mock-scope": {
    title: "Чиї дані й події в моках",
    description:
      "Компанія запиту бачить свої й спільні записи, події своєї компанії, облікових записів своїх людей і застосунку; підписки й токени — лише свої; спільне в застосунку з компаніями змінює лише адміністратор платформи (ADR-0036); mockDeniedActions і withMockDeniedActions — позначка заборон запису для того, хто питає (ADR-0037); «свої» записи й правила проекту: mockGrantsRecords, mockSeesRecord, mockDeniedAction; mockGrantsService — службове право лише «Усі» (ADR-0038).",
    status: "beta",
    demo: "data",
    spec: ["A2", "§17"],
  },
  "lib/mock-responsible": {
    title: "Відповідальний у моках",
    description:
      "Автор під час створення й перевірка, кому можна передати запис: людина компанії запису, активна, з правом бачити ресурс (ADR-0039).",
    status: "beta",
    demo: "data",
    spec: ["A2", "§17"],
  },
  "lib/mock-catalog-check": {
    title: "Звірка прав моків із каталогом",
    description:
      "Попередження в консолі про право поза каталогом у початкових ролях, MockUser.permissions і ролях із localStorage (ADR-0039).",
    status: "beta",
    demo: "data",
    spec: ["A2", "§17"],
  },
  "lib/mock-auth": {
    title: "Мок входу",
    description:
      "Усі способи входу з контракту lib/auth: коди, без пароля, ключ доступу, SSO, відновлення, запрошення, реєстрація, довірений пристрій, «не бот», GDPR.",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§17"],
  },
  "lib/mock-sign-in-flow": {
    title: "Кроки входу в моках",
    description:
      "Спільне для моків входу: пошук облікового запису, «не бот», коди й посилання з листа, крок коду, другий фактор, довірений пристрій, політика безпеки, заблокований акаунт, повторне підтвердження (частина lib/mock-auth).",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§17"],
  },
  "lib/mock-sign-up": {
    title: "Мок відновлення пароля, запрошень і реєстрації",
    description:
      "Лист зі скиданням пароля, перевірка й прийняття запрошення (токен у тілі, застарілий GET — для сервера без POST), реєстрація з кодом із листа (частина lib/mock-auth).",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§17"],
  },
  "lib/mock-me": {
    title: "Мок профілю /me",
    description:
      "Профіль із правами, ковзна сесія, повторне підтвердження, зміна email і пароля, експорт і видалення даних, вихід, вподобання PF11 (частина lib/mock-auth).",
    status: "beta",
    demo: "login",
    spec: ["PF01", "PF11", "§17"],
  },
  "lib/security-policy": {
    title: "Політики безпеки й відновлення доступу",
    description:
      "Контракт політики організації (другий крок, способи входу, пароль, сесія, адреси), запити на відновлення, скидання факторів; перевірка IP/CIDR — provider.admin.",
    status: "beta",
    demo: "securityPolicy",
    spec: ["PF01"],
  },
  "lib/mock-admin": {
    title: "Мок адміністрування безпеки",
    description:
      "Політика безпеки в localStorage, її дія на вхід, запити «втратив доступ» і скидання факторів користувача.",
    status: "beta",
    demo: "securityPolicy",
    spec: ["PF01", "§17"],
  },
  "lib/value-diff": {
    title: "Різниця значень",
    description:
      "diffText (за словами, з межею на довжину), diffList (за елементами), diffAuditValues — чистий розрахунок для «було → стало» (ADR-0045).",
    status: "beta",
    demo: "audit",
    spec: ["A5", "PF05"],
  },
  "lib/audit": {
    title: "Журнал аудиту",
    description:
      "Контракт журналу (хто, що, коли, звідки; «було → стало»; причина), плоскі фільтри, експорт CSV — provider.audit.",
    status: "beta",
    demo: "audit",
    spec: ["A5", "PF01"],
  },
  "lib/webhooks": {
    title: "Вебхуки",
    description:
      "Контракт підписок на події: адреса https, події, секрет підпису (HMAC), тестова подія, журнал доставок і повтор — provider.webhooks.",
    status: "beta",
    demo: "integrations",
    spec: ["PF11", "PF17"],
  },
  "lib/notification-settings": {
    title: "Налаштування сповіщень",
    description:
      "Контракт: події проекту × канали (у застосунку, email, push, месенджери), обов'язкові сповіщення безпеки, тихі години.",
    status: "beta",
    demo: "notifications",
    spec: ["PF10"],
  },
  "lib/mock-audit": {
    title: "Мок журналу аудиту",
    description:
      "Журнал у localStorage: мок сам записує входи, безпеку, доступ, інтеграції й зміни записів (createResourceHandlers) з «було → стало».",
    status: "beta",
    demo: "audit",
    spec: ["A5", "§17"],
  },
  "lib/mock-webhooks": {
    title: "Мок вебхуків",
    description:
      "Підписки й доставки в localStorage; події записів із шини мок-сервера; результат доставки за адресою (*.invalid, /fail).",
    status: "beta",
    demo: "integrations",
    spec: ["PF17", "§17"],
  },
  "lib/mock-notifications": {
    title: "Мок налаштувань сповіщень",
    description:
      "Події й канали проекту мовами, вибір користувача й тихі години в localStorage, перевірка обов'язкових каналів.",
    status: "beta",
    demo: "notifications",
    spec: ["PF10", "§17"],
  },
  "lib/roles": {
    title: "Ролі й права",
    description:
      "Контракт ролей (назва, опис, вбудована, права <ресурс>:<дія>), каталог прав із сервера, ролі користувача; grants і togglePermission для матриці; «стеля» — canGrant, canChangePermissions, canChangeRoles, impersonationBlock (ADR-0032); «Свої / Усі» — право <ресурс>:<дія>:own, permissionScope, setPermissionScope, canChangeScope, isCatalogPermission (ADR-0038) — provider.roles.",
    status: "beta",
    demo: "roles",
    spec: ["A2", "PF01"],
  },
  "lib/invitations": {
    title: "Запрошення колег",
    description:
      "Контракт: запросити за email із ролями, надіслати ще раз (не частіше ніж раз на хвилину), відкликати; прийняття — AcceptInviteScreen — provider.invitations.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "lib/invite-check": {
    title: "Перевірка запрошення",
    description:
      "inviteChecker: POST /auth/invite/check з токеном у тілі (не в адресі й журналах); сервер без маршруту — застарілий GET /auth/invite?token= до 2.0, спосіб запам'ятовується (ADR-0032).",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "lib/notifications": {
    title: "Центр сповіщень",
    description:
      "Контракт сповіщень у застосунку: список із фільтром непрочитаних, лічильник для дзвіника, позначки прочитаного, «Прочитати все» — provider.inbox; підписка push — provider.inbox.push.",
    status: "beta",
    demo: "inbox",
    spec: ["PF10", "UI02"],
  },
  "lib/web-push": {
    title: "Web push: контракт",
    description:
      "Контракт підписки пристрою: відкритий ключ, збереження й вилучення підписки, перевірочний push, формат push від сервера, повтори (ADR-0046).",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19"],
  },
  "lib/push-device": {
    title: "Web push у браузері",
    description:
      "Дозвіл браузера лише з натискання, фоновий файл у власній області, підписка, звірка під час запуску, скасування під час явного виходу (ADR-0046).",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19"],
  },
  "lib/mock-push": {
    title: "Мок підписки push",
    description:
      "Підписки кожного користувача в localStorage, відкритий ключ, перевірочний push через реєстрацію фонового файла; сценарії ресурсу notifications (ADR-0046).",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19", "§17"],
  },
  "lib/sse": {
    title: "Розбір потоку SSE",
    description:
      "createSseParser і readSseBody: рядки, поля, коментар-серцебиття, обрив посеред рядка чи літери UTF-8 (WHATWG, ADR-0051). Канал читає потік через fetch, а не EventSource.",
    status: "beta",
    demo: "realtime",
    spec: ["PF19"],
  },
  "lib/realtime": {
    title: "Канал реального часу",
    description:
      "Контракт GET /events, createRealtimeChannel (перепідключення з паузою до 30 с, серцебиття, Last-Event-ID), connectRealtime: одна вкладка на людину й компанію (Web Locks, BroadcastChannel), стан і підписка для застосунку (ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19", "§17"],
  },
  "lib/realtime-cache": {
    title: "Кеш за подіями каналу",
    description:
      "syncRealtimeCache: зміна запису на сервері перечитує відкриті списки й картки ресурсу, не частіше ніж раз на секунду; після обриву — усе видиме (ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19"],
  },
  "lib/edit-lock": {
    title: "Блокування на час редагування",
    description:
      "Контракт GET, PUT, DELETE /<ресурс>/<id>/lock і подія <ресурс>.locked: хто редагує запис, термін дії, подовження (SPEC §8.2, ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19", "§8"],
  },
  "lib/mock-realtime": {
    title: "Мок каналу й блокувань",
    description:
      "createRealtimeHandlers: потік SSE із шини мок-сервера, блокування записів; setMockEditLock і dropMockRealtimeStream для колеги й обриву в демо (ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19", "§17"],
  },
  "lib/i18n-uk-realtime": {
    title: "Рядки реального часу українською",
    description:
      "Рядки «Редагує …» (ADR-0051): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "realtime",
    spec: ["PF19", "§11"],
  },
  "lib/i18n-en-realtime": {
    title: "Рядки реального часу англійською",
    description:
      "Ті самі рядки «Редагує …» англійською; парність ключів перевіряє тип.",
    status: "beta",
    demo: "realtime",
    spec: ["PF19", "§11"],
  },
  "lib/i18n-uk-push": {
    title: "Рядки push українською",
    description:
      "Рядки блоку «Push на цьому пристрої» (ADR-0046): окремий файл простору імен erp-ui, вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19", "§11"],
  },
  "lib/i18n-en-push": {
    title: "Рядки push англійською",
    description:
      "Ті самі рядки блоку «Push на цьому пристрої» англійською; паритет ключів перевіряє тест.",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19", "§11"],
  },
  "lib/saved-views": {
    title: "Збережені види: контракт",
    description:
      "Особисті види списків (PF11): CRUD /me/views (ресурс ra-core me/views), схема виду, параметри списку рядком, вид за замовчуванням, унікальна назва (ADR-0017).",
    status: "beta",
    demo: "data",
    spec: ["UI03", "PF06", "PF11", "§17"],
  },
  "lib/document-lifecycle": {
    title: "Життєвий цикл документа",
    description:
      "Контракт PF03 за моделлю ERPNext: docStatus draft → submitted → cancelled, дії submit, cancel, amend (виправлена копія з amendedFrom) і reverse (сторно з reversalOf, перший лишається проведеним), тіло дії { version, reason? }, порядок перевірок сервера (ADR-0057).",
    status: "beta",
    demo: "document",
    spec: ["PF03", "§17"],
  },
  "lib/document-links": {
    title: "Зв'язки документів і потік",
    description:
      "Контракт UI13: GET /<ресурс>/:id/flow — документ і пов'язані з ним у порядку процесу; документ запиту є завжди; access granted, forbidden (лише тип, номер і зв'язки) чи deleted; links basedOn, amendedFrom, reversalOf; не більше DOCUMENT_FLOW_LIMIT із truncated, повтори відкидаються; documentFlowSteps — кроки за типами, ключ запиту від ресурсу, isDocumentFlowQueryKey (ADR-0061).",
    status: "beta",
    demo: "documentFlow",
    spec: ["UI13", "§17"],
  },
  "lib/mock-document-flow": {
    title: "Мок потоку документів",
    description:
      "createDocumentFlowHandlers і documentFlowSource: GET /<ресурс>/:id/flow за зв'язками записів мок-ресурсів в обидва боки, за замовчуванням зв'язки життєвого циклу (documentLifecycleLinks — до них модуль додає свій basedOn); запису немає — deleted, невидимий людині — forbidden з номером, іншої компанії — не потрапляє; одне читання сховища на запит; сценарії моків, 403 і 404 за контрактом (ADR-0061).",
    status: "beta",
    demo: "document",
    spec: ["UI13", "§17"],
  },
  "lib/mock-transitions": {
    title: "Мок дій за графом переходів",
    description:
      "createTransitionHandlers: POST /<ресурс>/:id/<дія> з перевірками контракту, сценаріями моків і зміною колеги для conflict; виправлена копія й сторно через db; documentDeniedActions — позначки життєвого циклу (ADR-0057); bulkTransitionActions — дії графа масово без версії, releaseAmendedFrom — видалена виправлена копія звільняє перший документ (ADR-0066); дія з creates — документ іншого ресурсу на підставі запису (mockCreatedDocument: чернетка, право <ресурс>:create, позначка на першому, 201; ADR-0061, ADR-0067). afterTransition — що ще пише сервер після дії: зміна за винятком закритого періоду в журнал (PF13, ADR-0069).",
    status: "beta",
    demo: "document",
    spec: ["PF03", "§17"],
  },
  "lib/mock-documents": {
    title: "Документ із рядками в моках",
    description:
      "Як «сервер» моків зберігає документ модуля: storedDocumentSchema — шапка за схемою ресурсу, рядки й знижка за знаками валюти, друга дата не раніше дати (before_date), суми рахує сам, новий документ — чернетка без номера, а сторно (reversalOf) — проведений; знак суми сторно в списку (totalSign); withTransitionSamples — статус розширення з mockEvery у засіві; documentLinesText — рядки в журналі; withoutServerFields — що бере копія; LIFECYCLE_LINK_FIELDS — зв'язки виправленої копії й сторно, які клієнт не надсилає, DOCUMENT_SERVER_FIELDS — вони ж, номер, стан і статус; fixtureDocumentLines — рядки засіву з розділами й нотаткою (ADR-0056, ADR-0057, ADR-0070).",
    status: "beta",
    demo: "salesModule",
    spec: ["PF03", "§17"],
  },
  "lib/i18n-uk-documents": {
    title: "Рядки документів українською",
    description:
      "Стани й дії документа, підтвердження з причиною, порівняння в конфлікті (ADR-0057), потік документів (ADR-0061): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "document",
    spec: ["PF03", "§11"],
  },
  "lib/i18n-en-documents": {
    title: "Рядки документів англійською",
    description: "Ті самі рядки документів англійською.",
    status: "beta",
    demo: "document",
    spec: ["PF03", "§11"],
  },
  "lib/numbering": {
    title: "Нумерація документів",
    description:
      "Контракт PF03b: серія номерів на тип документа (ресурс numbering-series, PATCH шаблону й правил із version), лічильники numbering-counters лише для читання; шаблон із мітками {YYYY} {YY} {MM} {BRANCH} {####}, перевірка шаблону з кодами, номер за шаблоном, лічильник на компанію чи філію й рік, перегляд наступного номера. Номер дає проведення, у чернетки його немає (ADR-0058).",
    status: "beta",
    demo: "numbering",
    spec: ["PF03", "§17"],
  },
  "lib/mock-numbering": {
    title: "Мок нумерації",
    description:
      "createNumberingMocks: серії на createResourceHandlers (права, 409, 422 шаблону, сценарії), GET /numbering-counters, forResource для опції numbering моку переходів — атомарна видача номера на проведенні, зайнятий номер пропускається (ADR-0058).",
    status: "beta",
    demo: "numbering",
    spec: ["PF03", "§17"],
  },
  "lib/letter-variables": {
    title: "Змінні листа",
    description:
      "Мітка {customer.name} у темі, тексті листа й готовій відповіді, той самий запис, що в шаблоні .docx: letterTokensIn, letterTokenKeys (що ще порожнє), fillLetterText і fillLetterBody (мітка, розрізана оформленням, замінюється цілою; порожнє й невідоме лишається міткою). Чистий файл для форми й сервера (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§17"],
  },
  "lib/email": {
    title: "Лист: адреси й тіло запиту",
    description:
      "emailInputSchema — тіло «надіслати лист» (requestId, to, cc, bcc, subject одним рядком, body документом, language), межі 50 адрес і 200 символів теми; parseEmailAddresses і withParsedAddresses — адреси з набраного чи вставленого тексту, хибне лишається в полі. Чистий файл для форми й сервера (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§17"],
  },
  "lib/email-colors": {
    title: "Кольори листа",
    description:
      "EMAIL_COLORS: кольори світлої теми кожної палітри в hex, бо пошта не читає CSS-змінних. Генерує design/generate-themes.mjs, руками не правити (PF08, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["PF08", "§6.2"],
  },
  "lib/email-html": {
    title: "HTML листа в бренді компанії",
    description:
      "renderEmailHtml і renderEmailText: логотип чи назва, колір палітри, текст документом кіта, код, кнопка з адресою поруч, підвал із реквізитами; таблиці й стилі в рядку для пошти, все екрановано, небезпечні адреси зникають; emailBrandOf бере вигляд із профілю компанії. Чистий файл: лист будує сервер проекту (PF08, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["PF08", "§6.2", "§17"],
  },
  "lib/email-letters": {
    title: "Службові листи",
    description:
      "systemLetter(лист, мова): вміст дев'яти листів, які система шле сама (вхід, новий пароль, запрошення, підтвердження адреси, зміна email, архів даних, вхід із нового пристрою, відновлення доступу, скинутий другий крок) мовою отримувача для renderEmailHtml і renderEmailText (PF08, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["PF08", "§11", "§17"],
  },
  "lib/email-letter-texts": {
    title: "Тексти службових листів",
    description:
      "Тексти lib/email-letters українською, англійською, російською й німецькою: окремо від рядків інтерфейсу, бо лист будує сервер (PF08, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["PF08", "§11"],
  },
  "lib/message-templates": {
    title: "Шаблони листів: контракт",
    description:
      "Ресурс message-templates: шаблони листів і готові відповіді, спільні для компанії (вид, назва без повторів серед виду, для яких записів, мова, тема, текст документом); адреси ресурсу зі схемами й помилками (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§17"],
  },
  "lib/message-template-scope": {
    title: "Записи й змінні шаблонів",
    description:
      "MessageTemplateScope: для яких записів проект має змінні та які саме (мовою листа, зі значеннями-прикладами); для erp/message-template-settings (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08"],
  },
  "lib/mock-message-templates": {
    title: "Мок шаблонів листів",
    description:
      "createMessageTemplateMocks({ seeds }): ресурс message-templates на createResourceHandlers — права, компанія, версія й 409, 422 теми, тексту й повтору назви, журнал, сценарії (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§17"],
  },
  "lib/i18n-uk-email": {
    title: "Рядки листів українською",
    description:
      "Лист, порожні місця, перегляд листа, шаблони й готові відповіді (ADR-0128): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§11"],
  },
  "lib/i18n-en-email": {
    title: "Рядки листів англійською",
    description: "Ті самі рядки листів англійською.",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§11"],
  },
  "lib/mock-timeline-resend": {
    title: "Мок «Надіслати ще раз»",
    description:
      "Повторне надсилання повідомлення стрічки: failed знову стає в чергу, queued і sent повертаються як є; частина lib/mock-timeline (ADR-0128).",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "UI01", "§17"],
  },
  "lib/mock-period-lock": {
    title: "Мок закритих періодів",
    description:
      "createPeriodLockMocks: GET і PATCH /period-lock/current (право period-lock:update, дата лише в минулому, причина відкриття, 409, журнал), винятки period-lock-exceptions (одній людині компанії до 7 днів, причина, один чинний на людину, прострочені не видно, журнал видачі й відкликання), сценарії обох ресурсів; forResource — правила сервера для документів модуля: позначка period_locked на записі, крім reverse, 422 біля поля дати, зміна за винятком — у журнал (опції validateWrite, afterWrite, afterTransition) (PF13, ADR-0069).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§17"],
  },
  "lib/mock-trash": {
    title: "Мок кошика",
    description:
      "createTrashMocks({ retentionDays }): GET /trash/settings, GET /trash?resource= (право <ресурс>:delete, з :own — свої; новіші першими; строк минув — запису немає), POST /trash/<ресурс>/<id>/restore (нова версія, журнал <ресурс>.restored, подія created; місце зайняте — 409 restore_conflict); опція trash у createResourceHandlers: DELETE переносить запис у кошик, deleted — засів кошика; mockLinkSlot і trashLinks — зв'язки, які видалення звільнило, а відновлення займає знову; сценарії ресурсу trash (PF16, ADR-0095).",
    status: "beta",
    demo: "trash",
    spec: ["PF16", "§17"],
  },
  "lib/i18n-uk-numbering": {
    title: "Рядки нумерації українською",
    description:
      "Налаштування нумерації, мітки шаблону, помилки шаблону, «Без номера» (ADR-0058): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "numbering",
    spec: ["PF03", "§11"],
  },
  "lib/i18n-en-numbering": {
    title: "Рядки нумерації англійською",
    description: "Ті самі рядки нумерації англійською.",
    status: "beta",
    demo: "numbering",
    spec: ["PF03", "§11"],
  },
  "lib/print": {
    title: "Друк сторінки й мова аркуша",
    description:
      "PF08a: printPage — дочекатися шрифтів і зображень аркуша (логотипа, печатки) не довше PRINT_READY_TIMEOUT_MS і відкрити діалог друку, на час друку заголовок сторінки — назва документа (назва файла PDF); usePrintTitle — те саме для Ctrl+P; usePrintLanguage — рядки кіта мовою документа, окремо від інтерфейсу (SPEC §11), інша мова довантажується; usePrintSheet — мова аркуша для блоків; A4 і поля, як у @page tokens/base.css (ADR-0062).",
    status: "beta",
    demo: "print",
    spec: ["PF08", "§11"],
  },
  "lib/i18n-uk-print": {
    title: "Рядки друку українською",
    description:
      "Перегляд друку й текст аркуша (print.sheet: реквізити, сторони, колонки рядків, сума прописом, підписи, позначки чернетки й скасованого) (ADR-0062): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "print",
    spec: ["PF08", "§11"],
  },
  "lib/i18n-en-print": {
    title: "Рядки друку англійською",
    description: "Ті самі рядки друку англійською.",
    status: "beta",
    demo: "print",
    spec: ["PF08", "§11"],
  },
  "lib/i18n-uk-party": {
    title: "Рядки реквізитів сторін українською",
    description:
      "Поля сторони, підписант, «в особі», «діє на підставі», підпис на документах, заповнення порожніх полів, роль нашої компанії (ADR-0068): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "partyDetails",
    spec: ["UI45", "§11"],
  },
  "lib/i18n-en-party": {
    title: "Рядки реквізитів сторін англійською",
    description: "Ті самі рядки реквізитів сторін англійською.",
    status: "beta",
    demo: "partyDetails",
    spec: ["UI45", "§11"],
  },
  "lib/i18n-uk-document-generator": {
    title: "Рядки генератора документів українською",
    description:
      "Документ із шаблону .docx (ADR-0087): вибір шаблону й свого файла, читання, помилки міток біля мітки, групи й підписи міток, перегляд, завантаження: окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "§11"],
  },
  "lib/i18n-en-document-generator": {
    title: "Рядки генератора документів англійською",
    description: "Ті самі рядки генератора документів англійською.",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "§11"],
  },
  "lib/i18n-uk-period-lock": {
    title: "Рядки закритих періодів українською",
    description:
      "Дата закриття, причина відкриття, смуга документа, підказка поля дати, роки компанії, винятки (ADR-0069): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§11"],
  },
  "lib/i18n-en-period-lock": {
    title: "Рядки закритих періодів англійською",
    description: "Ті самі рядки закритих періодів англійською.",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§11"],
  },
  "lib/i18n-uk-trash": {
    title: "Рядки кошика українською",
    description:
      "Кнопка й сторінка кошика, строк зберігання, хто й коли видалив, «Відновити», збої відновлення, «Перенесено в кошик» (ADR-0095): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "trash",
    spec: ["PF16", "§11"],
  },
  "lib/i18n-en-trash": {
    title: "Рядки кошика англійською",
    description: "Ті самі рядки кошика англійською.",
    status: "beta",
    demo: "trash",
    spec: ["PF16", "§11"],
  },
  "lib/i18n-uk-board": {
    title: "Рядки дошки українською",
    description:
      "Колонки з кількістю, згортання, перемикач колонки на телефоні, доріжки, «Показати ще», швидке створення, «Перемістити в…», «Редагує …» (ADR-0100): окремий файл, простір імен erp-ui той самий; вантажиться з дошкою: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§11"],
  },
  "lib/i18n-en-board": {
    title: "Рядки дошки англійською",
    description: "Ті самі рядки дошки англійською.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§11"],
  },
  "lib/i18n-uk-photos": {
    title: "Рядки фото українською",
    description:
      "Поле кількох фото, обрізання, смуга мініатюр, перегляд фото товару, сітка карток (частина UI11, ADR-0101): окремий файл, простір імен erp-ui той самий; вантажиться з компонентами фото: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§11"],
  },
  "lib/i18n-en-photos": {
    title: "Рядки фото англійською",
    description: "Ті самі рядки фото англійською.",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§11"],
  },
  "lib/i18n-uk-recurrence": {
    title: "Рядки повторів українською",
    description:
      "Поля редактора повтору, правило реченням, пропущені дні, найближчі повторення (UI41, ADR-0104): окремий файл, простір імен erp-ui той самий; вантажиться з редактором: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§11"],
  },
  "lib/i18n-uk-data-colors": {
    title: "Назви кольорів даних українською",
    description:
      "Назви 10 кольорів набору кіта для вибору кольору (ADR-0118): окремий файл, простір імен erp-ui той самий; вантажиться з вибором кольору: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "selection",
    spec: ["§6.8", "§11"],
  },
  "lib/i18n-uk-project-palette": {
    title: "Рядки палітри проекту українською",
    description:
      "Розділ «Палітра проекту» (ADR-0121): окремий файл, простір імен erp-ui той самий; вантажиться з розділом: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "lightAppearance",
    spec: ["§6.2", "§11"],
  },
  "lib/i18n-en-project-palette": {
    title: "Рядки палітри проекту англійською",
    description: "Ті самі рядки палітри проекту англійською.",
    status: "beta",
    demo: "lightAppearance",
    spec: ["§6.2", "§11"],
  },
  "lib/i18n-en-recurrence": {
    title: "Рядки повторів англійською",
    description: "Ті самі рядки повторів англійською.",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§11"],
  },
  "lib/i18n-en-data-colors": {
    title: "Назви кольорів даних англійською",
    description: "Ті самі назви кольорів даних англійською.",
    status: "beta",
    demo: "selection",
    spec: ["§6.8", "§11"],
  },
  "lib/i18n-uk-calendar": {
    title: "Рядки календаря українською",
    description:
      "Види, «Сьогодні», попередній і наступний період, «ще N», меню події, «Перенести…» з причинами, вікно перенесення, кількість подій і межа завантаження (UI08, ADR-0105): окремий файл, простір імен erp-ui той самий; вантажиться з календарем: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§11"],
  },
  "lib/i18n-en-calendar": {
    title: "Рядки календаря англійською",
    description: "Ті самі рядки календаря англійською.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§11"],
  },
  "lib/i18n-uk-document-lines": {
    title: "Рядки редактора рядків документа українською",
    description:
      "Поля рядка, підсумки, знижка на документ, помилки біля полів (ADR-0059): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§11"],
  },
  "lib/i18n-en-document-lines": {
    title: "Рядки редактора рядків документа англійською",
    description: "Ті самі рядки редактора рядків документа англійською.",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§11"],
  },
  "lib/record-access": {
    title: "Права на рівні запису: контракт",
    description:
      "Позначка сервера на записі deniedActions { <дія>: <код причини> } у списку, картці, відповідях POST і PATCH і current 409: що з цим записом не можна тому, хто питає; немає поля — діють права ролі. recordDenial(record, action), коди причин зі своїм текстом кіта (shared — спільний запис); сервер однаково перевіряє кожен запит (ADR-0037). Код period_locked — дата документа в закритому періоді (PF13, ADR-0069).",
    status: "beta",
    demo: "contacts",
    spec: ["§8.4", "§17", "A2"],
  },
  "lib/pins": {
    title: "Закріплення записів: контракт",
    description:
      "PUT і DELETE /<ресурс>/:id/pin (ідемпотентні, право на читання), pinned: true у списку й записі, закріплені — першим блоком у порядку закріплення поверх сортування, total не змінюється; межа 50 на ресурс — 422 pin_limit; pinnedFirst для моків і серверів на TypeScript (ADR-0024).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§17"],
  },
  "lib/statuses": {
    title: "Статуси запису модуля",
    description:
      "Статуси з точкою розширення (ADR-0020): модуль має свої, розширення проекту додає нові (mockEvery — для фікстур), змінює підпис, тон чи іконку без заміни (change) чи ховає з вибору; схований лишається дійсним у схемі й на бейджі. statusSchema — ключі для zod, useResolvedStatuses — підписи мовою інтерфейсу для вкладок і бейджа; тон — колір і іконка лише з токенів (ADR-0025). Дозволені переходи (ADR-0057): StatusTransition { id, from, to?, reason?, creates? } (creates — ресурс документа, який дія створює на підставі цього, ADR-0067), розширення додає, ховає чи змінює from, підпис і причину (change); mergeTransitions — граф для моків і сервера, useResolvedTransitions — кнопки мовою інтерфейсу, transitionsFrom і findTransition.",
    status: "beta",
    demo: "contacts",
    spec: ["§6.3", "§17"],
  },
  "lib/statuses-core": {
    title: "Статуси й переходи як дані",
    description:
      "Типи статусів і переходів, назви іконок статусів, statusSchema, mergeTransitions, findTransition, transitionsFrom без React (ADR-0093): для контрактів, моків і сервера на TypeScript, lib/statuses реекспортує й додає хуки з підписами.",
    status: "beta",
    demo: "contacts",
    spec: ["§6.3", "§17"],
  },
  "lib/list-settings": {
    title: "Налаштування списків: контракт",
    description:
      "GET і PATCH /me/list-settings/<ресурс> → { perPage, collapsedColumns } (null чи немає поля — нічого не збережено), розміри сторінки на вибір 10, 20, 50, 100, згорнуті колонки дошки (ADR-0100); особисті, як і збережені види (ADR-0024).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§17", "PF11"],
  },
  "lib/jobs": {
    title: "Масові дії й фонові задачі: контракт",
    description:
      "POST /<ресурс>/bulk/<дія> з вибором і причиною дії, одна на всі (ADR-0066) → 202 { jobId }, GET /jobs/:id (прогрес, невдачі групами за причиною), POST /jobs/:id/retry для невдач, які можна повторити; zod-схеми, опитування раз на секунду з межею часу відповіді 10 с (основа PF15, ADR-0018).",
    status: "beta",
    demo: "data",
    spec: ["PF15", "§8.1", "§17"],
  },
  "lib/spreadsheet": {
    title: "Читання й запис таблиць",
    description:
      "Єдине місце, де кіт торкається hucre (лінивий чанк, SPEC §20 №2, ADR-0049): readSpreadsheet (.xlsx, .csv, UTF-8, UTF-16, windows-1251, приховані аркуші не читаються, межі файла й рядків, SpreadsheetError з кодом), writeSpreadsheet (типи клітинок, захист від формул, заголовок закріплено), saveFile.",
    status: "beta",
    demo: "importExport",
    spec: ["PF07", "UI11"],
  },
  "lib/imports": {
    title: "Імпорт: контракт",
    description:
      "POST /<ресурс>/import/check (перевірка без запису: що станеться з кожним рядком) і POST /<ресурс>/import → 202 { jobId } (фонова задача ADR-0018), requestId для ідемпотентності, межі рядків і колонок, zod-схеми (ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07", "§17"],
  },
  "lib/import-rows": {
    title: "Імпорт: рядки файла",
    description:
      "Чисті функції імпорту: ImportField і ImportTarget, зіставлення колонок за назвами, розбір клітинок за типом (число, дата, так/ні, перелік, свій parse), рядки контракту, об'єднання перевірки браузера й сервера, файл помилок, шаблон (ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07"],
  },
  "lib/exports": {
    title: "Експорт: збір записів",
    description:
      "collectRecords проходить сторінки GET /<ресурс> послідовно до межі EXPORT_MAX_ROWS (ExportLimitError, а не обрізаний файл), exportRows будує рядки за вибраними колонками ExportColumn (ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07"],
  },
  "lib/mock-imports": {
    title: "Мок імпорту",
    description:
      "createImportHandlers: перевірка без запису й застосування фоновою задачею lib/mock-jobs, збіг за полем, ідемпотентність requestId, сценарії ресурсу, права create і update (ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07", "§17"],
  },
  "lib/i18n-uk-import": {
    title: "Рядки імпорту й експорту uk",
    description:
      "Рядки вибору файла, майстра імпорту й діалогу експорту українською (ADR-0049): окремий файл простору імен erp-ui, вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "importExport",
    spec: ["§11", "PF07", "UI11"],
  },
  "lib/i18n-en-import": {
    title: "Рядки імпорту й експорту en",
    description: "Ті самі рядки англійською; паритет ключів перевіряє тест.",
    status: "beta",
    demo: "importExport",
    spec: ["§11", "PF07", "UI11"],
  },
  "hooks/use-import-downloads": {
    title: "useImportDownloads",
    description:
      "Текст помилки рядка імпорту, файл-шаблон і файл помилок, який людина править і завантажує знову.",
    status: "beta",
    demo: "importExport",
    spec: ["PF07"],
  },
  "hooks/use-import-wizard": {
    title: "useImportWizard",
    description:
      "Стан майстра імпорту: читання файла й аркуші, зіставлення колонок, перевірка сервера, запуск задачі, файл помилок і шаблон; useImportErrorText — текст помилки рядка (ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07"],
  },
  "erp/file-drop": {
    title: "Вибір файла",
    description:
      "FileDrop (частина UI11): перетягування або кнопка, перевірка типу й розміру біля поля, один файл, «Прибрати» з поверненням фокуса; matchesAccept (ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["UI11", "§8.3", "§9", "§10"],
  },
  "lib/photo-frame": {
    title: "Рамка й стискання фото",
    description:
      "Рамка обрізання в пікселях фото (протягнути, з клавіатури, зсув і розмір у межах фото), розмір на виході, encodePhotoFrame — JPEG на білому тлі, довша сторона до 1024 px, на canvas без залежностей; blobToDataUrl (частина UI11, ADR-0101).",
    status: "beta",
    demo: "photos",
    spec: ["UI11"],
  },
  "lib/reorder": {
    title: "Порядок елементів",
    description:
      "Чисті функції для переставляння фото й колонок дошки: dropIndex — місце після кидка перед елементом чи за ним, moveItem — список з елементом на новому місці (ADR-0103, ADR-0122).",
    status: "beta",
    demo: "lightBoards",
    spec: ["UI07", "UI11"],
  },
  "lib/photo-choice": {
    title: "Вибрані фото",
    description:
      "Чисті функції вибору фото: додати до межі без повторів, прибрати з розумним наступним показаним, рамка фото, показане фото, нове місце фото (movePhoto, dropIndex з lib/reorder); encodeChosenPhoto — готовий JPEG (частина UI11, ADR-0101, ADR-0103).",
    status: "beta",
    demo: "photos",
    spec: ["UI11"],
  },
  "erp/photo-input": {
    title: "Поле кількох фото",
    description:
      "PhotoInput (частина UI11): вибір кількох файлів, перетягування, вставка скриншота будь-де на сторінці (не з поля вводу тексту, лише коли поле видно), обрізання кожного фото, «Усе фото», смуга мініатюр, порядок фото (перетягування мініатюр, «Раніше» й «Пізніше»; перше — головне), «Прибрати всі», причини відмови біля поля, додане й переставлене фото озвучується; стан — usePhotoChoice (ADR-0101, ADR-0103).",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§8.3", "§9", "§10"],
  },
  "erp/photo-crop": {
    title: "Обрізання фото",
    description:
      "PhotoCrop: рамка мишею чи дотиком, два кути без перетягування (WCAG 2.5.7), стрілки й Shift зі стрілками з клавіатури, Delete — усе фото; розмір і місце рамки чутно. Частина erp/photo-input (ADR-0101).",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§10"],
  },
  "erp/photo-strip": {
    title: "Смуга мініатюр фото",
    description:
      "PhotoStrip: мініатюри з назвою й позначками «головне» й «обрізано», вибір фото для обрізання, «Прибрати» з зоною ≥ --touch-min, подвійний клік прибирає одне, фокус після прибирання на сусідньому фото; перетягування мініатюр на інше місце з рискою (Pragmatic drag and drop) і PhotoOrder — «Раніше» й «Пізніше». Частина erp/photo-input (ADR-0101, ADR-0103).",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§10"],
  },
  "erp/photo-gallery": {
    title: "Перегляд фото товару",
    description:
      "PhotoGallery (частина UI11): головне фото з мініатюрами й перемиканням, велике — посиланням у новій вкладці, запасні джерела по черзі (FallbackImage), lazy і no-referrer, «Без фото» й «Фото не завантажилось», позначка в куті (ADR-0101); біла плитка й у темній темі, рамка 4:3 і мініатюри 56 px — параметрами, data-slot на мініатюрах (ADR-0106).",
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§8.1", "§10"],
  },
  "erp/product-grid": {
    title: "Сітка карток товарів",
    description:
      'ProductGrid: колонки за шириною контейнера, до сотні карток без зайвих перемальовувань, скелетони; ProductCard зі слотами (фото, назва, опис, ціни, позначки, варіанти, дії); ProductVariants — таблиця варіантів розгорткою в картці чи в бічній панелі (display="sheet", ADR-0106), малюється при відкритті, порожні колонки сховано (ADR-0101).',
    status: "beta",
    demo: "photos",
    spec: ["UI11", "§8.1", "§9", "§10"],
  },
  "erp/recurrence-editor": {
    title: "Редактор повтору",
    description:
      "RecurrenceEditor для react-hook-form: щодня, щотижня в обрані дні, щомісяця в число чи останній день, щороку, кожні N, до дати чи N разів; під полями правило реченням, пропущені дні (31-ше, 29 лютого) і найближчі повторення, скрінрідер чує правило після паузи; правило поза підмножиною показано текстом і не губиться; лише читання — реченням. Значення форми — RecurrenceDraft з lib/recurrence-draft; useRecurrenceMessages — тексти помилок для recurrenceDraftSchema (UI41, ADR-0104).",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§8.3", "§9", "§10", "§11"],
  },
  "erp/recurrence-summary": {
    title: "Повтор реченням",
    description:
      "RecurrenceSummary: правило людською мовою, день, який повтор пропускає, перший день поза правилом, найближчі повторення від зараз (з часом — у поясі користувача), підказка, поки поля не заповнено; announceKey — озвучення після паузи. Частина erp/recurrence-editor; окремо — для картки чи списку, де повтор лише показують (UI41, ADR-0104).",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§10", "§11"],
  },
  "erp/recurrence-weekdays": {
    title: "Дні тижня повтору",
    description:
      "Частина erp/recurrence-editor: сім кнопок-перемикачів від понеділка (aria-pressed), назва з видимого скорочення й повного дня («Пн, понеділок»), помилка біля групи. Ставиться разом з erp/recurrence-editor.",
    status: "beta",
    demo: "recurrence",
    spec: ["UI41", "§10"],
  },
  "erp/import-wizard": {
    title: "Майстер імпорту",
    description:
      "ImportWizard на templates/wizard: файл, колонки, перевірка, перегляд, звіт; поля й дії задає ImportTarget (PF07, ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07", "UI06", "§8.2", "§9", "§10"],
  },
  "erp/import-review": {
    title: "Кроки майстра імпорту після перевірки",
    description:
      "ImportCheckStep (лічильники, рядки з помилками, файл помилок), ImportPreviewStep (перші записи), ImportReportStep (прогрес, підсумок, причини невдач, повтор на частинах erp/job-progress) (ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07", "§8.1"],
  },
  "hooks/use-export-run": {
    title: "useExportRun",
    description:
      "Збір файла експорту зі сторінок списку: прогрес, скасування, причина збою, збереження файла.",
    status: "beta",
    demo: "importExport",
    spec: ["PF07"],
  },
  "erp/export-dialog": {
    title: "Діалог експорту",
    description:
      "ExportDialog: вибрані чи всі за фільтром, .xlsx чи .csv, колонки, прогрес збору, скасування, межа рядків із поясненням (PF07, ADR-0049).",
    status: "beta",
    demo: "importExport",
    spec: ["PF07", "§8.2", "§9", "§10"],
  },
  "lib/company": {
    title: "Налаштування компанії",
    description:
      "Контракт реквізитів (юрособа чи ФОП, ЄДРПОУ / РНОКПП, ПДВ, IBAN, контакти, підписанти), логотип і печатка, філії — provider.company.",
    status: "beta",
    demo: "company",
    spec: ["A1", "LC12"],
  },
  "lib/document-parties": {
    title: "Реквізити сторони документа",
    description:
      "Контракт сторони (UI45): PartyDetails — юрособа чи ФОП, повна назва, ЄДРПОУ чи РНОКПП, ІПН, IBAN і банк, адреса, телефон, пошта, підписант, «в особі» (посада й ПІБ у родовому вручну одним полем) і «діє на підставі»; partyDetailsSchema для відповіді сервера (бракує поля — порожнє); ролі «Замовник / Виконавець» (PARTY_ROLES, otherPartyRole, partiesByRole); fillEmptyPartyFields — заповнення лише порожніх полів із джерела, вид разом із кодом, поля юрособи у ФОП не заповнюються; partyFromCompany — сторона з профілю компанії; partyDetailsFrom — повна сторона з часткових реквізитів; signatureName — підпис «Олена КОВАЛЬ» з ПІБ (ADR-0068).",
    status: "beta",
    demo: "partyDetails",
    spec: ["UI45", "§11", "LC12"],
  },
  "lib/document-template": {
    title: "Документ із шаблону: дані й мітки",
    description:
      "TemplateDocument — що генератор .docx бере з документа: номер, дата, валюта, підсумок, рядки й підсумки картки (templateDetailOf), сторони за ролями (PartyDetails і роль мовою документа), інші поля (текст, дата, сума); змінні шаблону групами й цикл рядків (TemplateVariables); templateIssues — невідома мітка (і в циклі рядків), мітка з @ — помилка біля мітки; usedTemplateKeys — мітки шаблону для форми; templateData — дані для заповнення з виправленими значеннями. Легкий файл без бібліотек .docx (UI44, ADR-0087).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "UI45", "§11"],
  },
  "lib/docx-template": {
    title: "Читання й заповнення шаблону .docx",
    description:
      "readDocxTemplate: шаблон Word у браузері (docxtemplater, pizzip під MIT) — мітки шаблону зі вкладеними блоками, відмова: не .docx, розпакований більший за 50 МБ, помилки запису міток з кодом і міткою; fill(data) — новий .docx з тих самих байтів, значення текстом, перенос рядка — розрив рядка, невідома мітка лишається {мітка}. Лише лінивим чанком генератора (UI44, ADR-0087).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44"],
  },
  "lib/period-lock": {
    title: "Закриті періоди",
    description:
      "Контракт закритих періодів (PF13): period-lock/current — дата «закрито по» компанії й чинний виняток того, хто питає; винятки period-lock-exceptions — одній людині до часу не далі ніж за 7 днів, із причиною; код period_locked позначки запису й помилки поля дати; сторно дозволене (PERIOD_LOCK_ALLOWED_ACTIONS); isPeriodLocked, reopensPeriod, isLockDateTooLate, isExceptionActive, exceptionUntilIssue (межа в календарних днях компанії), periodLockToday — «сьогодні» в часовому поясі компанії (ADR-0112); роки компанії fiscalYears з fiscalYearStartMonth профілю (поточний і два попередні, стан щодо закриття), previousMonthEnd (ADR-0069).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§17"],
  },
  "lib/trash": {
    title: "Кошик",
    description:
      "Контракт кошика (PF16): GET /trash/settings — строк зберігання retentionDays і ресурси resources, 404, 405 і 501 — бекенд без кошика (isTrashUnsupported); GET /trash?resource=&page=&perPage= — записи { resource, id, deletedAt, purgeAt, deletedBy, record } новіші першими; POST /trash/<ресурс>/<id>/restore — запис із новою версією, 404 — запису вже немає, 409 restore_conflict — місце зайняв інший; DELETE /<ресурс>/:id без змін; право — <ресурс>:delete; createTrashApi — під-API trash провайдера (lib/platform-api), keepsInTrash, TRASH_PURGE_SOON_DAYS (ADR-0095).",
    status: "beta",
    demo: "trash",
    spec: ["PF16", "§17"],
  },
  "lib/mock-team": {
    title: "Мок ролей і запрошень",
    description:
      "Ролі й призначення в localStorage, ролі — компанії запиту (лічильник людей і 409 — лише її люди), права користувача — сума прав його ролей у компанії, ролями й запрошеннями керують лише в своїй компанії; сценарії ресурсу roles (conflict — перша зміна ролі компанії 409); обробники запрошень — з lib/mock-invitations.",
    status: "beta",
    demo: "roles",
    spec: ["A2", "§17"],
  },
  "lib/mock-invitations": {
    title: "Мок запрошень колег",
    description:
      "Запрошення лише в компанії запиту: список, надсилання з листом-посиланням, повтор від імені того, хто повторив, відкликання; «стеля» повтору й відкликання (403), сценарії ресурсу invitations (conflict — 409 раз на запрошення); частина lib/mock-team (ADR-0035).",
    status: "beta",
    demo: "users",
    spec: ["A2", "§17"],
  },
  "lib/mock-invitation-store": {
    title: "Сховище запрошень у моках",
    description:
      "Запрошення в localStorage, перевірка й прийняття для мока входу — лише поки той, хто запросив, досі може дати ролі запрошення (інакше 410), сповіщення тому, хто запрошував (ADR-0035).",
    status: "beta",
    demo: "users",
    spec: ["A2", "§17"],
  },
  "lib/mock-membership": {
    title: "Вилучення з компанії в моках",
    description:
      "POST /users/:id/remove-from-company зі сценаріями, стелею лише в компанії запиту й паролем ще раз; canRemoveMember для GET /users/:id/access.",
    status: "beta",
    demo: "users",
    spec: ["A2", "§17"],
  },
  "lib/mock-last-owner": {
    title: "Останній власник у моках",
    description:
      "409 last_owner: дія, після якої в компанії не лишилось би незаблокованої людини з усіма правами (ADR-0127), — видалення свого акаунта й права ролі.",
    status: "beta",
    demo: "users",
    spec: ["A2", "§17"],
  },
  "lib/mock-company-roles": {
    title: "Ролі компанії в моках",
    description:
      "Ролі проекту є в кожній компанії, зміна чи видалення — копією лише в своїй, нова роль — компанії, де її створили; ролі людини свої в кожній її компанії, права — за ролями в компанії (mockPermissionsIn); стан у localStorage з перевіркою прочитаного, люди компанії з роллю, конфлікт сценарію conflict раз на роль компанії (ADR-0033).",
    status: "beta",
    demo: "roles",
    spec: ["A2", "§17"],
  },
  "lib/mock-inbox": {
    title: "Мок центру сповіщень",
    description:
      "Сповіщення кожного користувача в localStorage, мовами; pushMockNotification поважає налаштування «У застосунку».",
    status: "beta",
    demo: "inbox",
    spec: ["PF10", "§17"],
  },
  "lib/mock-views": {
    title: "Мок збережених видів",
    description:
      "createSavedViewHandlers: /me/views за контрактом lib/saved-views, види кожного користувача в localStorage, сценарії ресурсу views.",
    status: "beta",
    demo: "data",
    spec: ["PF11", "§17"],
  },
  "lib/mock-lists": {
    title: "Мок закріплення й налаштувань списків",
    description:
      "Закріплення (createResourceHandlers з pins: true) і createListSettingsHandlers за контрактами lib/pins і lib/list-settings; усе — для кожного користувача в localStorage; сценарії ресурсу list-settings (ADR-0024).",
    status: "beta",
    demo: "organizations",
    spec: ["§17"],
  },
  "lib/mock-jobs": {
    title: "Мок масових дій і задач",
    description:
      "createBulkHandlers (дії ресурсу над записами: зміни, видалення чи відмова з кодом, причина з тіла й 422 без обов'язкової, заборона станом документа — невдача з її кодом, повтор — ADR-0066) і createJobHandlers (GET /jobs/:id, повтор): задача обробляє записи з часом, зміни йдуть через db.patch; сценарії ресурсу й jobs (ADR-0018).",
    status: "beta",
    demo: "data",
    spec: ["PF15", "§17"],
  },
  "lib/mock-company": {
    title: "Мок налаштувань компанії",
    description:
      "Профіль кожної компанії в localStorage, перевірка реквізитів контрольними сумами LC12, логотип, печатка й філії.",
    status: "beta",
    demo: "company",
    spec: ["A1", "§17"],
  },
  "lib/mock-account": {
    title: "Мок безпеки акаунта",
    description:
      "Налаштування факторів, резервні коди, сесії, довірені пристрої, журнал входів, «Увійти як…»; стан акаунта в localStorage.",
    status: "beta",
    demo: "security",
    spec: ["PF01", "§17"],
  },
  "lib/mock-account-state": {
    title: "Стан акаунта в моках",
    description:
      "Дані акаунта кожного користувача в localStorage, сесії й журнал входів, лист про новий вхід, перевірка зміни безпеки (частина lib/mock-account).",
    status: "beta",
    demo: "security",
    spec: ["PF01", "§17"],
  },
  "lib/mock-factors": {
    title: "Мок другого кроку акаунта",
    description:
      "/me/security, налаштування застосунку, SMS, email і ключа доступу, перейменування й видалення факторів, резервні коди (частина lib/mock-account).",
    status: "beta",
    demo: "security",
    spec: ["PF01", "§17"],
  },
  "lib/mock-api-token": {
    title: "Запит токеном API в моках",
    description:
      "Authorization: Bearer замість сесії (ADR-0012, ADR-0127): лише записи за правами токена в його компанії, перетин із поточними правами власника, 401 на недійсний токен і 403 на решту адрес.",
    status: "beta",
    demo: "security",
    spec: ["PF17", "§17"],
  },
  "lib/mock-webhook-address": {
    title: "Адреса вебхука в моках",
    description:
      "422 internal на адресу внутрішньої мережі, самого сервера чи метаданих хмари (ADR-0113): перевірка сервера поверх webhookUrlIssue.",
    status: "beta",
    demo: "security",
    spec: ["PF17", "§17"],
  },
  "lib/mock-impersonation": {
    title: "Мок «Увійти як…»",
    description:
      "Початок і завершення роботи від імені людини компанії запиту з причиною, повторним підтвердженням, «стелею» прав і записом у журнали (частина lib/mock-account).",
    status: "beta",
    demo: "security",
    spec: ["PF01", "§17"],
  },
  "hooks/use-appearance": {
    title: "useAppearance",
    description:
      "Поточні вподобання вигляду й функція зміни; перемальовує при будь-якій зміні.",
    status: "beta",
    demo: "appearance",
    spec: ["§6.2"],
  },
  "hooks/use-project-palette": {
    title: "Палітра проекту",
    description:
      "useProjectPalette(палітра зі свого сервера) — застосувати палітру, яку адміністратор обрав для всіх (undefined — ще вантажиться, null — не обирали); usePaletteChoice — палітра проекту, своя палітра людини, «Як у проекті» і чи запам'ятає це сервер вподобань. Без ra-core (ADR-0121).",
    status: "beta",
    demo: "lightAppearance",
    spec: ["§6.2"],
  },
  "hooks/use-breakpoint": {
    title: "useBreakpoint",
    description:
      "Брейкпоінт оболонки: телефон < 768 px, планшет до 1279 px, десктоп ≥ 1280 px.",
    status: "beta",
    demo: "appearance",
    spec: ["§7", "§9"],
  },
  "hooks/use-resolved-theme": {
    title: "useResolvedTheme",
    description:
      "Поточна тема з класу dark на <html> — для компонентів, яким потрібна тема.",
    status: "beta",
    spec: ["§6.2"],
  },
  "erp/app-shell": {
    title: "Оболонка застосунку",
    description:
      "Сайдбар із групами (десктоп), вузька панель з іконками (планшет), нижня панель + «Ще» (телефон; короткий підпис пункту — shortLabel, повна назва лишається доступною), топбар із хлібними крихтами (остання з href — посилання, напр. список над карткою), «Перейти до вмісту»; оболонка не друкується (ADR-0062).",
    status: "beta",
    demo: "appearance",
    spec: ["§7", "§9", "§10"],
  },
  "erp/command-palette": {
    title: "Палітра команд",
    description:
      "Cmd/Ctrl+K: пошук розділів і дій за назвою й ключовими словами; на Base UI Autocomplete. Список вантажиться при першому відкритті (ADR-0009).",
    status: "beta",
    demo: "appearance",
    spec: ["UI15", "PF06"],
  },
  "erp/command-palette-list": {
    title: "Список палітри команд",
    description:
      "Пошук і групи команд на Base UI Autocomplete; окремий файл, щоб палітра вантажила його лише при відкритті. Ставиться разом з erp/command-palette.",
    status: "beta",
    demo: "appearance",
    spec: ["UI15"],
  },
  "erp/shortcut-keys": {
    title: "Клавіші поєднання",
    description:
      "Клавіші запису реєстру: символи на екрані, слова для скрінрідера, ⌘ на Mac і Ctrl деінде.",
    status: "beta",
    demo: "shortcuts",
    spec: ["PF06", "§10"],
  },
  "erp/stepper": {
    title: "Степер",
    description:
      "Кроки сценарію: у ряд на широкому контейнері, «Крок 2 з 4» зі смугою на вузькому; виконаний крок, крок із помилкою, перехід на відкритий крок (ADR-0043).",
    status: "beta",
    demo: "wizard",
    spec: ["UI06", "§9", "§10"],
  },
  "erp/shortcuts-help": {
    title: "Довідка гарячих клавіш",
    description:
      "Діалог за клавішею «?» і командою палітри: усі клавіші з реєстру, клавіші проекту окремою групою, перемикач «?». Список вантажиться при відкритті (ADR-0042).",
    status: "beta",
    demo: "shortcuts",
    spec: ["PF06", "§10"],
  },
  "erp/shortcuts-help-list": {
    title: "Перелік гарячих клавіш",
    description:
      "Групи клавіш і перемикач «?»; одна колонка у вузькому контейнері, дві в широкому. Окремий файл, щоб довідка вантажила його лише при відкритті. Ставиться разом з erp/shortcuts-help.",
    status: "beta",
    demo: "shortcuts",
    spec: ["PF06", "§9", "§10"],
  },
  "erp/user-menu": {
    title: "Меню користувача",
    description:
      "Профіль, тема, палітра, щільність, мова, темний сайдбар, вихід; пункти проекту — дочірніми елементами; палітру й щільність проект може сховати (showPalette, showDensity), «Як у проекті» серед палітр — showProjectPalette (ADR-0121), «Як у компанії» — showCompanyPalette (ADR-0123), обрану мову зберігає у себе (onLanguageChange).",
    status: "beta",
    demo: "appearance",
    spec: ["§6.2", "PF11"],
  },
  "erp/company-switcher": {
    title: "Перемикач компанії",
    description:
      "Компанія чи робочий простір у шапці сайдбара; одна компанія — без меню.",
    status: "beta",
    demo: "appearance",
    spec: ["PF02"],
  },
  "erp/notification-bell": {
    title: "Дзвіник сповіщень",
    description:
      "Кнопка з лічильником у підписі й панель (керована чи ні); підключений до центру сповіщень — InboxBell з erp/notification-inbox.",
    status: "beta",
    demo: "inbox",
    spec: ["UI02", "PF10"],
  },
  "erp/page-header": {
    title: "Шапка сторінки",
    description:
      "PageHeader: h1 сторінки, пояснення під ним і дії списком з ключами; на вузькому контейнері дії під заголовком; ціль фокуса після переходу (headingRef). Одна на всі екрани — список, форма документа, налаштування, ролі; сторінка ставить її над перевіркою сесії, щоб шапка не з'являлась заново (SPEC §7, ADR-0022, ADR-0091).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§9", "§10"],
  },
  "erp/page-state": {
    title: "Стани сторінки",
    description:
      "Порожньо вперше, нічого не знайдено, помилка з повтором, немає доступу, офлайн, не знайдено; рівень заголовка (h1 — стан замість сторінки, h3 — секції); compact — стан секції чи картки рядком, без великого блоку; стан замість сторінки бере фокус на h1, коли фокус загубився (WCAG 2.4.3); PageStateMain — <main> для стану поза оболонкою; PageSkeleton для завантаження; LoadingFallback для лінивих частин (оголошення через постійний live-регіон після 1 с).",
    status: "beta",
    demo: "states",
    spec: ["§8.1", "§8.2"],
  },
  "erp/data-table": {
    title: "Таблиця даних",
    description:
      "DataTable на TanStack Table 9 + Virtual: 10 000 рядків вікнами з сервера (useWindowedList) або сторінка з пагінацією; колонки з пріоритетом і поведінкою на вузькому контейнері, липкі шапка й колонка, грід W3C APG, картки на телефоні, стани SPEC §8.1, рядок стану з live-регіоном і «Оновлено о…» (ADR-0016); вибір рядків «сторінка / усе» з масовими діями (ADR-0018); закріплені рядки позначені, межа після останнього (ADR-0024).",
    status: "beta",
    demo: "data",
    spec: ["§7", "§8.1", "§9", "§10", "§18.1"],
  },
  "erp/data-table-grid": {
    title: "Табличний вигляд",
    description:
      "Частина erp/data-table: грід на рядках CSS Grid, віртуальні рядки у власній області прокрутки, сортування на сервері через TanStack Table, scroll-padding під липкі шапку й колонку. Ставиться разом з erp/data-table.",
    status: "beta",
    demo: "data",
    spec: ["§9", "§10"],
  },
  "erp/data-table-cells": {
    title: "Клітинки таблиці",
    description:
      "Частина erp/data-table: заголовок із сортуванням і aria-sort, перенесені під рядок колонки, рядок вікна, що вантажиться чи не завантажилось (повтор). Ставиться разом з erp/data-table.",
    status: "beta",
    demo: "data",
    spec: ["§8.1", "§10"],
  },
  "erp/data-table-cards": {
    title: "Картки таблиці",
    description:
      "Частина erp/data-table: на вузькому контейнері — картки за W3C APG Feed (PageUp/PageDown, aria-setsize на весь список), назва, позначка, дії й поля з тих самих колонок. Ставиться разом з erp/data-table.",
    status: "beta",
    demo: "data",
    spec: ["§9", "§10"],
  },
  "erp/data-table-pager": {
    title: "Пагінація таблиці",
    description:
      "Частина erp/data-table: сторінки малого списку — «1–50 з 240», попередня й наступна, «Рядків на сторінці»; сторінка за межами списку (записи видалили) — перехід на останню. Ставиться разом з erp/data-table.",
    status: "beta",
    demo: "data",
    spec: ["§7", "§8.1"],
  },
  "erp/record-header": {
    title: "Шапка запису",
    description:
      "RecordHeader: назва запису як заголовок сторінки, статус, ключові поля й дії (на вузькому контейнері дії під назвою, поля у дві колонки); RecordStatusBar — етапи життєвого циклу з поточним (SPEC §7 Object Page, ADR-0019).",
    status: "beta",
    demo: "data",
    spec: ["§7", "§9", "§10"],
  },
  "templates/wizard": {
    title: "Майстер (Wizard)",
    description:
      "Шаблон покрокового сценарію: степер, кроки з перевіркою чи збереженням, фокус на заголовку кроку, помилка з повтором, фінальний огляд лише для читання (WizardReview), кнопка з наслідком (ADR-0043).",
    status: "beta",
    demo: "wizard",
    spec: ["§7", "§8.2", "§8.3", "§9", "§10", "UI06"],
  },
  "templates/object-page": {
    title: "Картка запису (Object Page)",
    description:
      "Шаблон картки: «Назад до списку», шапка (назва, статус, ключові поля й дії), етапи, секції й стрічка запису (UI01) праворуч чи вкладкою за шириною контейнера; скелетон, помилка з повтором, офлайн, немає доступу, не знайдено. Поля, дії й секції — списки з ключами; секції, дії й стрічка розширення — компоненти проекту в слотах (useRecordSlots): запис і ресурс, своя межа помилок, дія з правом; секції одна під одною чи вкладками з вибраною в адресі (templates/object-page-tabs) (SPEC §7, ADR-0019, ADR-0020, ADR-0024, ADR-0054).",
    status: "beta",
    demo: "data",
    spec: ["§7", "§8.1", "§9", "§10", "§18.1"],
  },
  "templates/document-form-page": {
    title: "Сторінка форми документа (Document Form)",
    description:
      "Шаблон сторінки форми документа: «Назад» (список для нового, картка для зміни), заголовок, смуга «Редагує …» і тіло — форма чи стан запиту; useDocumentFormSource — документ із рядками за схемою модуля (зміна чи копія) і стан запиту: не знайдено, помилка з повтором, скелетон, рядки не за контрактом (форма тоді не відкривається). Разом із hooks/use-edit-session (SPEC §7, ADR-0047, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§7", "§8.1", "§8.2"],
  },
  "templates/document-extension": {
    title: "Розширення документа",
    description:
      "Спільний тип розширення документного модуля (ADR-0020, ADR-0086): DocumentPartsExtension — поля, статуси й дії графа, колонки, фільтри й вкладки списку, дії рядка й масові дії, ключові поля, секції й дії картки, форма з групами полів; DocumentExtension — ще «Історія», «Редагує …», стрічка картки й аркуш друку (блоки й поля розширення); DocumentLinesExtension — поля розширення в рядку документа. Типи розширення документів модулів — його псевдоніми з ключами модуля (DocumentIds, DocumentSheetIds).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§14", "PF09"],
  },
  "templates/object-page-tabs": {
    title: "Вкладки картки запису",
    description:
      "Частина templates/object-page: секції вкладками за W3C APG Tabs (вибір Enter чи пробілом), вибрана — ззовні (адреса ?tab=), невідомий ключ — перша; змонтована лише вибрана вкладка, лінивий вміст — скелетон секції; на вузькому контейнері стрічка запису — остання вкладка. Ставиться разом із templates/object-page (ADR-0024).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§9", "§10"],
  },
  "templates/object-page-aside": {
    title: "Стрічка картки, що не зникає",
    description:
      "Частина templates/object-page: вміст з keepMounted монтується, коли його вперше показали, і живе, доки відкрита картка, тож вкладка й поворот екрана не стирають написане. Ставиться разом із templates/object-page (ADR-0054).",
    status: "beta",
    demo: "data",
    spec: ["§7", "§9"],
  },
  "templates/list-report": {
    title: "Список (List Report)",
    description:
      "Шаблон списку: заголовок і дії (erp/page-header), вкладки-статуси з лічильниками, FilterBar із чипами, збережені види, панель масових дій, таблиця з картками на телефоні — прокрутка вікнами по 100 чи сторінки; подання (layouts) — ті самі записи дошкою чи календарем модуля з тими самими вкладками, фільтрами, видами й вибором; стан в адресі (useListReport); закріплені записи першим блоком (isPinned), запам'ятаний розмір сторінки. Колонки, фільтри, вкладки, подання й дії — списки з ключами для розширень модуля (SPEC §7, ADR-0020, ADR-0022, ADR-0024, ADR-0091).",
    status: "beta",
    demo: "data",
    spec: ["§7", "§8.1", "§9", "§10", "§18.1"],
  },
  "templates/list-report-slots": {
    title: "Дії розширення в списку",
    description:
      "Частина templates/list-report: дія рядка й масова дія — компоненти проекту в слотах (useListSlots). Дія рядка — у колонці «Дії» в кінці таблиці (на телефоні — дії картки), масова — у панелі вибраного поруч із діями модуля: додати, сховати чи переставити за ключем; з access — лише з правом, збій компонента прибирає лише його дію; масова дія розширення вмикає вибір рядків (ADR-0020, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§7", "§8.1", "§14"],
  },
  "templates/list-report-layouts": {
    title: "Подання списку",
    description:
      "Частина templates/list-report: перемикач подань біля «Фільтри» (кнопки з aria-pressed, з одним поданням його немає) і вміст подання — компонент модуля замість таблиці (дошка, календар), що отримує той самий фільтр запиту, сортування, вибір і масові дії. Вибране подання — в адресі (?layout=) і у збереженому виді; «Стандартний» вид і «Скинути фільтри» подання не міняють, інше подання скидає вибір. Ставиться разом із templates/list-report (ADR-0091).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§8.1", "§9", "§10"],
  },
  "templates/list-report-tables": {
    title: "Таблиці списку",
    description:
      "Частина templates/list-report: джерела рядків — вікнами по 100 з сервера чи сторінками з «Рядків на сторінці»; новий фільтр, сортування, компанія чи розмір — з першої сторінки, поки вантажиться нова сторінка, видно попередню з її номером і діапазоном. Ставиться разом із templates/list-report.",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§8.1"],
  },
  "templates/trash-page": {
    title: "Сторінка кошика",
    description:
      "TrashPage: кошик ресурсу в модулі — «Назад до списку», заголовок «Кошик: <список>», строк зберігання від сервера й erp/trash-view; модуль дає назву списку, підпис і схему рядка, адресу картки; маршрут <список>/trash перед /:id (SPEC §7, PF16, ADR-0095).",
    status: "beta",
    demo: "contacts",
    spec: ["§7", "PF16"],
  },
  "templates/list-calendar": {
    title: "Календар (Calendar)",
    description:
      "Шаблон календаря: подання List Report (layouts) з тими самими вкладками, пошуком і видами; записи за видимим періодом одним запитом (фільтр поля початку й кінця, до MAX_PER_PAGE, порада уточнити фільтр на межі), колір і ім'я людини з поля запису; перенесення зміною полів з версією чи дією модуля, оптимістичне, 409 і 404 з поясненням; причина без права, з позначкою запису, для повтору серії (переносять у формі) чи коли запис редагує інша людина; створення з порожнього дня чи часу й кнопкою за правом create (onCreate, ADR-0122); стани колекції SPEC §8.1 (SPEC §7, UI08, ADR-0091, ADR-0105).",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§7", "§8.1", "§8.4", "§9", "§10"],
  },
  "templates/list-calendar-actions": {
    title: "Дії календаря",
    description:
      "Частина templates/list-calendar: перенесення події (дія модуля чи зміна полів початку й кінця з версією), подія одразу на новому місці зі спінером, 409, 404 чи збій повертають її з поясненням, оголошення після успіху (ADR-0105). Ставиться разом із шаблоном.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§8.1", "§10"],
  },
  "templates/board": {
    title: "Дошка (Board)",
    description:
      "Шаблон Board: дошка списку сутностей — подання List Report (layouts) з тими самими вкладками, пошуком, видами й вибором; колонки за полем запису, запит на колонку з «Показати ще», сума від сервера (sumOf), згорнуті колонки в особистих налаштуваннях списку, доріжки, швидке створення з правом create, «Перемістити в…» зміною поля з версією чи дією модуля, з опцією prepareMove — питання модуля до перенесення (відповідь іде в запит, null скасовує), з quickCreate.columns — швидке створення лише в названих колонках, з опцією compare — порівняння на 409 одного перенесення (templates/board-conflict), причина без права, з позначкою запису чи коли картку редагує інша людина; перенесення оптимістичне з відкатом, перетягування (вибрану картку — разом з усіма вибраними), з правом update — вибір і «Перемістити в…» на панелі вибраного; стани колекції SPEC §8.1 (SPEC §7, UI07, ADR-0091, ADR-0100, ADR-0103, ADR-0117).",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§7", "§8.1", "§8.4", "§9", "§10"],
  },
  "templates/board-data": {
    title: "Дані дошки",
    description:
      "Частина templates/board: запит на колонку (фільтр списку плюс поле колонки) з ключами useGetList ra-core, «Показати ще» більшою сторінкою до MAX_PER_PAGE, сума від сервера чи завантажених карток, коли завантажено всі; колонки за фільтром вкладки; withPendingMoves накладає перенесені картки, поки сервер не відповів (ADR-0103). Ставиться разом із шаблоном.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§8.1", "§17"],
  },
  "templates/board-actions": {
    title: "Дії дошки",
    description:
      "Частина templates/board: перенесення однієї й кількох карток (дія модуля чи зміна поля з версією), спершу питання модуля (prepareMove: відповідь іде в запит, null чи збій скасовують, ті самі картки вдруге не переносяться, ADR-0117), оптимістичне: картка одразу на новому місці, 409, 404 чи збій повертають її з поясненням; підсумок «Перенесено N з M»; фокус на картку на новому місці й оголошення; швидке створення з помилкою поля під полем (ADR-0103). Ставиться разом із шаблоном.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§8.1", "§10"],
  },
  "templates/board-card": {
    title: "Картка дошки",
    description:
      "Частина templates/board: картка з «Перемістити в…», вибором і перетягуванням (вибрану тягнуть разом з усіма вибраними); ключ стану картки, за яким erp/kanban перемальовує лише змінені картки (ADR-0103). Ставиться разом із шаблоном.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§8.1"],
  },
  "templates/board-status": {
    title: "Рядок стану дошки",
    description:
      "Частина templates/board: кількість карток (live-регіон), «Оновлено о…» з «Оновити», панель вибраного «усі за фільтром» з «Перемістити в…» (лише вибрані картки); збій колонки з повтором; «Показати ще» з «Показано 20 з 87» і порада уточнити фільтр на межі сторінки сервера. Ставиться разом із шаблоном.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§8.1"],
  },
  "templates/board-conflict": {
    title: "Конфлікт перенесення на дошці",
    description:
      "Частина templates/board: з опцією compare 409 одного перенесення відкриває порівняння — що людина хотіла (картка з новою колонкою) і що збережено зараз (current відповіді), рядки словами модуля, з кнопками «Перемістити в «…»» (те саме перенесення з новою версією) і «Залишити як є»; картка тим часом уже повернулась, дошка оновлена, фокус після закриття — на картку на її місці (ADR-0116). Ставиться разом із шаблоном.",
    status: "beta",
    demo: "dealsModule",
    spec: ["UI07", "§8.2", "§10"],
  },
  "erp/status-tabs": {
    title: "Вкладки-статуси",
    description:
      "Вкладки списку з лічильниками (List Report): вкладка — фільтр поверх фільтрів панелі, вибір Enter чи пробілом, прокрутка вбік на вузькому контейнері (ADR-0017).",
    status: "beta",
    demo: "data",
    spec: ["§7", "§9", "§10"],
  },
  "erp/pin-button": {
    title: "Закріпити вгорі: свій сервер",
    description:
      "PinButton: перемикач aria-pressed у рядку списку (іконка з назвою запису) чи в шапці картки (з підписом); запит робить проект, відмова — сповіщення з причиною; фокус іде за записом на нове місце; usePinButtonColumn — колонка таблиці: перша й липка, на телефоні — дія картки. Без ra-core (ADR-0120); на шарі даних кіта — erp/pin-toggle.",
    status: "beta",
    demo: "lightLists",
    spec: ["§7", "§9", "§10"],
  },
  "erp/pin-toggle": {
    title: "Закріпити вгорі",
    description:
      "PinToggle: перемикач aria-pressed у рядку списку (іконка з назвою запису) чи в шапці картки (з підписом); фокус іде за записом на нове місце; usePinColumn — колонка для List Report з ключем pin: перша й липка, на телефоні — дія картки (ADR-0024).",
    status: "beta",
    demo: "organizations",
    spec: ["§7", "§9", "§10"],
  },
  "erp/status-badge": {
    title: "Бейдж статусу",
    description:
      "StatusBadge: статус запису модуля (lib/statuses) — іконка, підпис і колір тону (soft-тло, SPEC §6.3); невідомий ключ від сервера — ключ текстом у нейтральному бейджі.",
    status: "beta",
    demo: "contacts",
    spec: ["§6.3", "§10"],
  },
  "erp/filter-bar": {
    title: "Панель фільтрів",
    description:
      "FilterBar: пошук із паузою, «Фільтри» з лічильником (поповер на широкому контейнері, нижня шторка на телефоні), чипи активних фільтрів із «Прибрати» й «Скинути фільтри» (фільтр за записом — назвою з сервера), місце для меню видів (UI03, ADR-0017, ADR-0030).",
    status: "beta",
    demo: "data",
    spec: ["UI03", "UI38", "§7", "§9", "§10"],
  },
  "erp/list-filters": {
    title: "Панель фільтрів: свій сервер",
    description:
      "ListFilters: пошук із паузою, «Фільтри» з лічильником (поповер, на вузькому контейнері — нижня шторка), чипи з «Прибрати» й «Скинути фільтри»; види фільтрів — варіанти, період, діапазон суми й запис довідника проекту (lookup). Без ra-core (ADR-0120); на шарі даних кіта — erp/filter-bar.",
    status: "beta",
    demo: "lightLists",
    spec: ["UI03", "UI38", "§7", "§9", "§10"],
  },
  "erp/filter-bar-parts": {
    title: "Вигляд панелі фільтрів",
    description:
      "Частина erp/filter-bar і erp/list-filters: пошук із паузою, кнопка «Фільтри» з поповером чи нижньою шторкою; форму панелі й назву запису ресурсу дає той, хто її ставить. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI03", "UI38"],
  },
  "erp/filter-chips": {
    title: "Чипи фільтрів",
    description:
      "Частина erp/filter-bar і erp/list-filters: активні фільтри з «Прибрати» й «Скинути фільтри», фокус після прибирання — на сусідній чип чи «Фільтри». Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI03", "§10"],
  },
  "erp/filter-panel-parts": {
    title: "Поля форми фільтрів",
    description:
      "Частина erp/filter-panel і erp/list-filters: поля за описом фільтрів, чернетка, «Застосувати» одним запитом, помилка діапазону біля поля. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI03", "§8.3"],
  },
  "erp/filter-panel": {
    title: "Форма фільтрів",
    description:
      "Частина erp/filter-bar: поля за описом фільтрів (варіанти, період, діапазон суми, запис із довідника — вибір із пошуком на сервері), «Застосувати» одним запитом, помилка діапазону біля поля. Ставиться разом з erp/filter-bar.",
    status: "beta",
    demo: "data",
    spec: ["UI03", "§8.3"],
  },
  "erp/saved-views-menu": {
    title: "Збережені види",
    description:
      "SavedViewsMenu: особисті види списку (вкладка, фільтри, пошук, сортування), «змінено», зберегти, зберегти як новий, перейменувати, вид за замовчуванням, видалення зі «Скасувати» (UI03, PF11, ADR-0017).",
    status: "beta",
    demo: "data",
    spec: ["UI03", "PF06", "PF11", "§8.2"],
  },
  "erp/saved-view-dialog": {
    title: "Діалог назви виду",
    description:
      "Частина erp/saved-views-menu: новий вид чи перейменування на react-hook-form + zod, «Відкривати за замовчуванням», назва, яка вже є, — помилка біля поля. Ставиться разом з erp/saved-views-menu.",
    status: "beta",
    demo: "data",
    spec: ["UI03", "§8.3"],
  },
  "erp/data-table-selection": {
    title: "Вибір рядків у таблиці",
    description:
      "Частина erp/data-table: липка колонка прапорців (у картках — перед назвою), «вибрати все» — сторінку чи всі за фільтром, панель вибраного в рядку стану з лічильником, «Вибрати всі N», масовими діями й «Зняти вибір» (SPEC §7 BulkActionBar, ADR-0018). Ставиться разом з erp/data-table.",
    status: "beta",
    demo: "data",
    spec: ["§7", "§8.1", "§10"],
  },
  "erp/event-calendar": {
    title: "Календар",
    description:
      "EventCalendar на FullCalendar 7 лінивим чанком: місяць, тиждень, день і список; на вузькому контейнері (до 40rem) лише список і день, список за замовчуванням; колір людини з легендою (п'ять кольорів графіків) і ім'я чи ініціали на події — колір не єдина ознака; подію перетягують мишею цілою, без зміни тривалості, а з клавіатури — меню події «Перенести…» з датою й часом; причина, чому не можна, — у меню (SPEC §8.4); нова подія — кліком по порожньому дню чи часу або кнопкою в панелі, форма за проектом (onCreate, ADR-0122); фокус переживає перемальовування; лише токени тем. Без даних і без ra-core: дані дає templates/list-calendar чи свій сервер проекту (SPEC §7, UI08, ADR-0105).",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§7", "§8.1", "§9", "§10"],
  },
  "erp/calendar-views": {
    title: "Види календаря",
    description:
      "Частина erp/event-calendar (лінивий чанк з FullCalendar і Temporal): панель календаря, сітка місяця, тижня й дня, список, меню й вікно перенесення; назва періоду мовою кіта, перший день — понеділок, тижні ISO, години 24. Ставиться разом з erp/event-calendar.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§9", "§10", "§11"],
  },
  "erp/calendar-create": {
    title: "Створення з календаря",
    description:
      "Частина erp/event-calendar: клік по порожньому дню, рядку «весь день» чи годині дає місце нової події, без миші — кнопка в панелі з датою в назві (сьогодні чи перший видимий день); без права — причина; клік повз відкритий список «ще N» лише закриває його; фокус після форми повертається на кнопку (ADR-0122). Ставиться разом з erp/event-calendar.",
    status: "beta",
    demo: "lightBoards",
    spec: ["UI08", "§8.4", "§10"],
  },
  "erp/calendar-skin": {
    title: "Оформлення календаря",
    description:
      "Частина erp/event-calendar: класи FullCalendar на токенах тем (перебудова shadcn-теми FullCalendar, ADR-0006): тло події з кольору людини й смуга збоку, текст кольору тексту, кільце фокуса, сьогодні — основний колір; без зміни тривалості, фонових подій і номерів тижнів. Ставиться разом з erp/event-calendar.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§6", "§10"],
  },
  "erp/calendar-toolbar": {
    title: "Панель календаря",
    description:
      "Частина erp/event-calendar: «Сьогодні», попередній і наступний період з назвою за видом, назва періоду (h2, aria-live), кнопка створення, кнопки видів з aria-pressed. Ставиться разом з erp/event-calendar.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§10"],
  },
  "erp/calendar-event": {
    title: "Подія календаря",
    description:
      "Частина erp/event-calendar: вміст події (час, назва, ім'я чи ініціали, «Редагує …», спінер перенесення; повна назва для скрінрідера) і меню події біля неї: «Відкрити», «Перенести…» чи причина, чому не можна. Ставиться разом з erp/event-calendar.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§8.4", "§10"],
  },
  "erp/calendar-move-dialog": {
    title: "Вікно перенесення події",
    description:
      "Частина erp/event-calendar: «Перенести…» з клавіатури — дата й час початку в поясі календаря (для події на весь день лише дата), тривалість та сама, помилка біля поля. Ставиться разом з erp/event-calendar.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§10"],
  },
  "erp/calendar-focus": {
    title: "Фокус на події календаря",
    description:
      "Частина erp/event-calendar: подія з фокусом лишається з фокусом, коли FullCalendar малює її заново (перенесення, оновлення з сервера); туди ж повертається фокус після меню й вікна (WCAG 2.4.3). Ставиться разом з erp/event-calendar.",
    status: "beta",
    demo: "calendar",
    spec: ["UI08", "§10"],
  },
  "erp/kanban": {
    title: "Дошка-канбан",
    description:
      "Kanban: колонки з назвою, кількістю й сумою, доріжки (рядки дошки, «Інше» для невідомих), згортання колонки з поверненням фокуса, місце для швидкого створення, скелетон і стан колонки, «Показати ще» під картками; вужче за 42rem контейнера — одна колонка з перемикачем (useKanbanNarrow). Без даних і без ra-core: дані дає templates/board чи свій сервер проекту. Перетягування карток (drag) на широкому контейнері: у клітинку колонки своєї доріжки чи на шапку колонки; «Перемістити в…» картки лишається. Колонки змінює людина (columnsEdit): додати, перейменувати, переставити мишею чи з меню, видалити з вибором, куди перейдуть картки. Стрілки між картками й колонками; на широкому контейнері дошка прокручується сама до низу екрана, шапки колонок і назви доріжок лишаються видимими (SPEC §7 Board, §9, UI07, ADR-0100, ADR-0103, ADR-0122).",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§7", "§8.1", "§9", "§10"],
  },
  "erp/kanban-column": {
    title: "Шапка колонки дошки",
    description:
      "Частина erp/kanban: назва з кількістю (h2), сума, «Згорнути» й згорнута смужка «Розгорнути», швидке створення, скелетон чи стан колонки; перемикач колонки на вузькому контейнері; клітинка колонки в доріжці з картками; шапка й клітинка приймають перетягнуту картку, шапка — ще й меню й місце перетягнутої колонки (ADR-0122). Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§9", "§10"],
  },
  "erp/kanban-card": {
    title: "Картка дошки",
    description:
      "Частина erp/kanban: KanbanCard — прапорець вибору, вміст модуля, меню «Перемістити в…» з колонками (поточна неактивна) чи причиною, чому не можна (SPEC §8.4), позначка «Редагує …», спінер під час перенесення. Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§8.1", "§8.4", "§10"],
  },
  "erp/kanban-drag": {
    title: "Перетягування карток дошки",
    description:
      "Частина erp/kanban: перетягування карток на Pragmatic drag and drop (мишею, на телефоні й планшеті довгим натиском), лише в колонки своєї доріжки чи на шапку колонки, підсвітка атрибутами без рендеру React, автопрокрутка дошки, посилання й зображення картки не тягнуться самі (ADR-0103). Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§9", "§10"],
  },
  "erp/kanban-keyboard": {
    title: "Стрілки на дошці",
    description:
      "Частина erp/kanban: ↑ і ↓ — та сама дія сусідньої картки в колонці, ← і → — картка на тому ж місці в сусідній колонці тієї ж доріжки, порожні й згорнуті колонки пропускаються; клавіші відкритого меню й поля дошка не перехоплює (ADR-0103). Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§10"],
  },
  "erp/kanban-column-edit": {
    title: "Зміна колонок дошки",
    description:
      "Частина erp/kanban: меню «⋯» колонки (перейменувати, ліворуч, праворуч, видалити чи причина, чому не можна), поле нової назви на місці назви, «Додати колонку», вікно видалення з вибором, куди перейдуть картки; останню колонку не видаляють (ADR-0122). Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "lightBoards",
    spec: ["UI07", "§8.2", "§8.4", "§10"],
  },
  "erp/kanban-columns-editor": {
    title: "Стан зміни колонок дошки",
    description:
      "Частина erp/kanban: KanbanColumnsEdit — функції проекту (додати, перейменувати, переставити, видалити) з RequestFailure; новий порядок видно до відповіді сервера, на відмову колонка повертається; оголошення зміни (ADR-0122). Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "lightBoards",
    spec: ["UI07", "§8.2"],
  },
  "erp/kanban-column-drag": {
    title: "Перетягування колонок дошки",
    description:
      "Частина erp/kanban: колонку тягнуть за назву й кидають будь-де на дошці, місце визначає найближча шапка, риска показує бік; без перетягування — пункти меню колонки (ADR-0122, WCAG 2.5.7). Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "lightBoards",
    spec: ["UI07", "§9", "§10"],
  },
  "erp/kanban-name-form": {
    title: "Поле назви на дошці",
    description:
      "Частина erp/kanban і erp/kanban-quick-create: поле назви картки чи колонки — Enter зберігає, Esc скасовує, помилка під полем; кнопка, що стає цим полем і лишає його відкритим для наступної назви (ADR-0100, ADR-0122). Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§8.3", "§10"],
  },
  "erp/kanban-quick-create": {
    title: "Швидке створення на дошці",
    description:
      "Частина erp/kanban: KanbanQuickCreate — «Додати картку» стає полем назви з «Додати» й «Скасувати»; Enter додає, Esc закриває з фокусом на кнопку; після створення поле лишається для наступної картки, помилка — під полем. Ставиться разом з erp/kanban.",
    status: "beta",
    demo: "board",
    spec: ["UI07", "§8.3", "§10"],
  },
  "erp/job-progress": {
    title: "Прогрес масової дії",
    description:
      "showJobProgress: сповіщення з прогрес-баром, що живе поза сторінкою; підсумок, «Подробиці» з причинами невдач групами й «Повторити (N)»; число прогресу не звучить щосекунди (ADR-0018).",
    status: "beta",
    demo: "data",
    spec: ["PF15", "§8.1", "§8.2"],
  },
  "erp/job-failures": {
    title: "Невдачі масової дії",
    description:
      "Частина erp/job-progress і erp/selection-action: підсумок дії й діалог «Подробиці» з причинами невдач групами, кількістю й першими записами та «Повторити (N)»; невдачі повтору й попередніх задач — одна група на причину (ADR-0018). Без ra-core (ADR-0120).",
    status: "beta",
    demo: "data",
    spec: ["PF15", "§8.1"],
  },
  "erp/selection-action": {
    title: "Масова дія: свій сервер",
    description:
      "useSelectionAction: кнопка панелі вибраного (без права — неактивна з причиною), підтвердження з кількістю й кнопкою-наслідком, поле причини, запит проекту й підсумок — «Готово 10 з 12, не вдалося: 2» з «Подробиці» (причини й записи); відмова — сповіщення, вікно лишається; після дії вибір знімається, фокус — на таблицю. Без ra-core (ADR-0120); фоновою задачею сервера кіта — erp/bulk-action.",
    status: "beta",
    demo: "lightLists",
    spec: ["§8.1", "§8.2", "§8.4"],
  },
  "erp/bulk-action-parts": {
    title: "Частини масової дії",
    description:
      "Частина erp/bulk-action і erp/selection-action: кнопка панелі вибраного, знімок вибору, підтвердження з полем причини, повернення фокуса на таблицю. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["§8.1", "§8.2"],
  },
  "erp/reason-field": {
    title: "Причина дії",
    description:
      "TransitionReasonField: поле причини дії над документом чи масової дії — обов'язкова чи ні, межа довжини контракту, помилка під полем. Без ra-core (ADR-0057, ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["§8.3"],
  },
  "erp/bulk-action": {
    title: "Масова дія зі списку",
    description:
      "useBulkAction: кнопка панелі вибраного з правом ролі (без нього неактивна з причиною), підтвердження з кількістю й кнопкою-наслідком, поле причини, одна на всі записи (обов'язкова порожня — задача не починається), запуск POST /<ресурс>/bulk/<дія>, прогрес і звіт про невдалі з причиною кожної групи в erp/job-progress; після запуску вибір знімається, фокус — на таблицю; useBulkActionTexts — тексти дії з рядків модуля під її префіксом (ADR-0018, ADR-0066, ADR-0086).",
    status: "beta",
    demo: "salesModule",
    spec: ["PF15", "§8.1", "§8.2", "§8.4"],
  },
  "erp/editable-cell": {
    title: "Редагування в комірці",
    description:
      "EditableCell: значення-кнопка, Enter/F2/клік — поле в комірці, Enter зберігає, Escape скасовує; помилка під полем; оптимістично через useOptimistic, відкат із поясненням і «Повторити», конфлікт — своїм обробником (SPEC §8.1 стан 16, ADR-0018).",
    status: "beta",
    demo: "data",
    spec: ["§8.1", "§8.2", "§10"],
  },
  "erp/error-boundary": {
    title: "Межа помилок",
    description:
      "Помилка рендеру — стан «Не вдалося завантажити» з «Спробувати ще» замість білого екрана; чанк, що не завантажився, — «Оновити сторінку» з попередженням про незбережені зміни й захистом від повторів (ReloadPageAction, ADR-0055); без мережі — «Немає з'єднання»; власний вигляд для тісних місць; рамка навколо стану помилки (`frame`: діалог лінивої форми); після невдалого повтору фокус — на заголовку нового стану (WCAG 2.4.3).",
    status: "beta",
    demo: "states",
    spec: ["§8.1", "§18.5"],
  },
  "erp/conflict-dialog": {
    title: "Діалог конфлікту",
    description:
      "«Запис змінив інший користувач»: порівняння ваших і збережених значень, «Зберегти мої зміни» або «Взяти збережене»; labels — свої тексти для дії над записом (ADR-0057).",
    status: "beta",
    demo: "data",
    spec: ["§8.2", "§17"],
  },
  "erp/dev-panel": {
    title: "Панель розробника",
    description:
      "Перемикач сценаріїв моків для всіх ресурсів чи окремо; кнопка для топбара з позначкою нестандартного сценарію.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
  },
  "erp/auth-layout": {
    title: "Основа екранів входу",
    description:
      "AuthLayout — картка erp/auth-card із брендом (логотип, палітра, бічна панель, документи); useAuthMethods, AUTH_PATHS, перехід після входу, тексти помилок полів.",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "erp/auth-card": {
    title: "Картка екрана входу",
    description:
      "AuthCard: картка по центру сторінки з h1, фокус на заголовку при зміні кроку, логотип над карткою, підвал, бічна панель на широкому контейнері. Без провайдера входу й ra-core — для свого входу проекту (ADR-0099).",
    status: "beta",
    demo: "lightLogin",
    spec: ["PF01", "§10"],
  },
  "erp/auth-failure-alert": {
    title: "Причина відмови над формою",
    description:
      "AuthFailureAlert: текст причини банером із role=alert над полями форми входу, коду чи підтвердження; без тексту — нічого (ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01", "§8.3"],
  },
  "erp/code-field": {
    title: "Поле коду",
    description:
      "CodeField: підпис, клітинки коду з цифр (6 чи інша довжина), помилка під полем, onComplete після останньої цифри; одне справжнє поле для скрінрідера, вставки й автозаповнення. Без ra-core (ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01", "§10"],
  },
  "erp/login-form": {
    title: "Вхід для свого сервера",
    description:
      "LoginForm (логін чи email і пароль) і SetPasswordForm (новий пароль за посиланням запрошення чи скидання, мінімум довжини проекту, підказка надійності) без ra-core: запит робить проект в onSubmit і повертає причину відмови — невірні дані, «Забагато спроб» із відліком за Retry-After, недійсне посилання, офлайн, помилка сервера, свій текст (ADR-0099).",
    status: "beta",
    demo: "lightLogin",
    spec: ["PF01", "§8.3", "§10"],
  },
  "erp/login-screen": {
    title: "Екран входу",
    description:
      "Способи з конфігу сервера: пароль, код на email чи в SMS, ключ доступу, Google/Apple/OIDC; далі — код підтвердження або новий пароль замість тимчасового; «не бот».",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "erp/challenge-form": {
    title: "Код підтвердження",
    description:
      "Застосунок, резервний код, SMS/Viber, email, ключ доступу; клітинки коду, повтор із відліком, інший спосіб, «Запам'ятати пристрій». Запити — ззовні: провайдер входу кіта чи свій сервер проекту, без ra-core (ADR-0119).",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "erp/account-recovery": {
    title: "Відновлення доступу",
    description:
      "«Забули пароль?», новий пароль за посиланням, прийняття запрошення (адреса з обліковим записом — erp/invite-account, ADR-0040), вхід за посиланням із листа, повернення з SSO.",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "erp/sign-up-screen": {
    title: "Реєстрація",
    description:
      "Самостійна реєстрація SaaS: людина, email, пароль, компанія (ЄДРПОУ чи РНОКПП) і підтвердження email кодом.",
    status: "beta",
    demo: "login",
    spec: ["PF01", "PF18"],
  },
  "erp/password-input": {
    title: "Поле пароля",
    description:
      "Для екранів входу кіта: PasswordInput і PasswordStrength з мінімумом довжини з політики організації (ADR-0012). Поле й смужка — erp/password-field.",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§10"],
  },
  "erp/password-field": {
    title: "Поле пароля без входу кіта",
    description:
      "PasswordInput — кнопка «Показати пароль» замість повторного введення (WCAG 3.3.7); PasswordStrengthMeter — підказка надійності смужкою й текстом з мінімумом довжини проекту. Без провайдера входу й ra-core (ADR-0099).",
    status: "beta",
    demo: "lightLogin",
    spec: ["PF01", "§10"],
  },
  "erp/sso-buttons": {
    title: "Кнопки SSO",
    description:
      "«Увійти через Google», «Увійти з Apple» за правилами брендів і нейтральна кнопка для будь-якого OIDC.",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "erp/captcha": {
    title: "Перевірка «не бот»",
    description:
      "Cloudflare Turnstile у режимі interaction-only лише після кількох невдалих спроб; можна замінити своїм віджетом.",
    status: "beta",
    demo: "login",
    spec: ["PF01", "§10"],
  },
  "erp/realtime-sync": {
    title: "Канал подій застосунку",
    description:
      "RealtimeSync: вмикає канал подій для людини, що увійшла, оновлює кеш за подіями, перемикається разом із компанією; нічого не показує (ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19"],
  },
  "erp/edit-lock-notice": {
    title: "Смуга «Редагує …»",
    description:
      "EditLockNotice: смуга на картці, поки запис редагує інша людина; живий текст для скрінрідера (SPEC §8.2, ADR-0051).",
    status: "beta",
    demo: "realtime",
    spec: ["PF19", "§8"],
  },
  "lib/rich-text": {
    title: "Оформлений текст: формат",
    description:
      "Документ JSON замість HTML (UI12, ADR-0052): toRichText для чужих даних (рядок стає абзацами, невідомий вузол лишає текст, межі глибини й вузлів), safeLinkHref, richTextSchema, richTextToPlain, richTextMentions, isRichTextEmpty. Без редактора й без React.",
    status: "beta",
    demo: "richText",
    spec: ["UI12", "PF05"],
  },
  "lib/i18n-uk-rich-text": {
    title: "Рядки поля тексту українською",
    description:
      "Рядки кнопок, посилання й згадок (ADR-0052): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "richText",
    spec: ["UI12", "§11"],
  },
  "lib/i18n-en-rich-text": {
    title: "Рядки поля тексту англійською",
    description:
      "Ті самі рядки поля тексту англійською; парність ключів перевіряє тип.",
    status: "beta",
    demo: "richText",
    spec: ["UI12", "§11"],
  },
  "lib/mention-menu": {
    title: "Список згадок: стан",
    description:
      "Контролер списку під курсором поза React (ADR-0052): запит із паузою й скасуванням, індикатор після 1 с, помилка з повтором, клавіші. Tiptap не потрібен.",
    status: "beta",
    demo: "richText",
    spec: ["UI12"],
  },
  "hooks/use-mention-search": {
    title: "Пошук колег для згадки",
    description:
      "useMentionSearch: довідник users, який бачить кожен у компанії (ADR-0030, ADR-0052); заблокованих прибирає браузер.",
    status: "beta",
    demo: "richText",
    spec: ["UI12"],
  },
  "erp/rich-text-view": {
    title: "Показ оформленого тексту",
    description:
      "RichTextView: збережений текст без редактора й без HTML, лише елементи з дозволених вузлів; простий рядок, порожнє значення, renderMention (UI12, ADR-0052).",
    status: "beta",
    demo: "richText",
    spec: ["UI12", "§8", "§10"],
  },
  "erp/rich-text-styles": {
    title: "Вигляд оформленого тексту",
    description:
      "Спільні класи показу й редактора: текст, згадка, рамка, стани (ADR-0052). Без React і Tiptap.",
    status: "beta",
    demo: "richText",
    spec: ["UI12"],
  },
  "erp/rich-text-mentions": {
    title: "Список згадок під курсором",
    description:
      "RichTextMentions: спливний список Base UI, фокус лишається в тексті, aria-activedescendant, стани пошуку (ADR-0052). Частина лінивого чанка.",
    status: "beta",
    demo: "richText",
    spec: ["UI12", "§10"],
  },
  "erp/rich-text-toolbar": {
    title: "Кнопки оформлення тексту",
    description:
      "RichTextToolbar: Base UI Toolbar, форматування, посилання у спливному вікні, кнопка згадки (ADR-0052). Частина лінивого чанка.",
    status: "beta",
    demo: "richText",
    spec: ["UI12", "§10"],
  },
  "erp/rich-text-editor": {
    title: "Редактор тексту",
    description:
      "RichTextEditor на Tiptap 3: лінивий чанк, напряму його не підключають, лише через erp/rich-text-field (ADR-0052).",
    status: "beta",
    demo: "richText",
    spec: ["UI12"],
  },
  "erp/rich-text-field": {
    title: "Поле оформленого тексту",
    description:
      "RichTextField: лінивий чанк Tiptap 3, кнопки оформлення, посилання, згадки колег, лише читання й вимкнено без редактора, завантаження, збій чанка з повтором, preloadRichTextEditor (UI12, ADR-0052).",
    status: "beta",
    demo: "richText",
    spec: ["UI12", "§8", "§9", "§10"],
  },
  "lib/timeline": {
    title: "Стрічка запису: контракт",
    description:
      "Контракт GET, POST, PATCH, DELETE /<ресурс>/<id>/timeline, файли, підписники, заплановані дії, подія <ресурс>.timeline, createTimelineApi, requestId замість подвійного надсилання, запис невідомого виду не ламає стрічку (PF05, ADR-0053).",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "UI01", "§17"],
  },
  "lib/mock-timeline": {
    title: "Мок стрічки запису",
    description:
      "createTimelineHandlers: усі адреси контракту стрічки зі сценаріями success, error, empty, slow, conflict, forbidden, offline; права як на сервері, зміни полів із журналу аудиту (ADR-0053).",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "§17"],
  },
  "lib/mock-timeline-activities": {
    title: "Мок запланованих дій",
    description:
      "Створення й зміна дій стрічки; закрита дія лишає запис у стрічці (ADR-0053). Частина lib/mock-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "§17"],
  },
  "lib/mock-timeline-store": {
    title: "Стан моку стрічки",
    description:
      "Стан у localStorage, timelineTargetMock для ресурсів проекту, addMockTimelineEntry для колеги в демо, відповіді моку (ADR-0053).",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "§17"],
  },
  "lib/i18n-uk-timeline": {
    title: "Рядки стрічки запису українською",
    description:
      "Рядки стрічки, поля нової нотатки, підписників і дій (ADR-0053): окремий файл, простір імен erp-ui той самий; вантажиться з функцією: useErpUiT(частина), ADR-0094.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "§11"],
  },
  "lib/i18n-en-timeline": {
    title: "Рядки стрічки запису англійською",
    description:
      "Ті самі рядки стрічки англійською; парність ключів перевіряє тип.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "§11"],
  },
  "hooks/use-timeline": {
    title: "Дані стрічки запису",
    description:
      "useTimelineFeed, useTimelineFollowers, useTimelineActivities, useTimelineActions, useTimelineRealtime: записи сторінками, оновлення за подіями каналу, опитування без каналу (ADR-0053).",
    status: "beta",
    demo: "timeline",
    spec: ["PF05"],
  },
  "erp/record-timeline": {
    title: "Стрічка запису",
    description:
      "RecordTimeline: нотатки й повідомлення, зміни полів, файли, підписники, заплановані дії на картці запису; усі стани колекції, @container, режим перегляду; messages={false} для проекту без пошти (UI01, PF05, ADR-0053).",
    status: "beta",
    demo: "timeline",
    spec: ["UI01", "PF05", "§8", "§9", "§10"],
  },
  "erp/timeline-feed": {
    title: "Список записів стрічки",
    description:
      "Записи, «Показати ще», стани SPEC §8.1, підтвердження видалення (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["UI01", "§8"],
  },
  "erp/timeline-entry": {
    title: "Запис стрічки",
    description:
      "Один запис: нотатка й повідомлення мають різний вигляд, зміни полів, файл, закрита дія, подія проекту; меню дій із причиною заборони (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["UI01", "§10"],
  },
  "erp/timeline-note-editor": {
    title: "Зміна нотатки",
    description:
      "Поле нотатки в стрічці, версія на момент відкриття, порівняння при чужій версії (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["UI01", "§8"],
  },
  "erp/timeline-composer": {
    title: "Поле нового запису",
    description:
      "Нотатка чи повідомлення: вид видно кольором, значком, підказкою й назвою кнопки; текст лишається до відповіді сервера, requestId проти подвійного надсилання (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "UI01", "§8"],
  },
  "erp/timeline-file-button": {
    title: "Файл у стрічку",
    description:
      "Кнопка вибору файла, завантаження, збій із повтором тим самим ключем (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "UI11"],
  },
  "erp/timeline-activities": {
    title: "Заплановані дії запису",
    description:
      "Список відкритих дій, прострочені словом, виконати, змінити, скасувати; окремий збій блоку (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "§8"],
  },
  "erp/timeline-activity-dialog": {
    title: "Форма запланованої дії",
    description:
      "Вид, назва, термін, виконавець; порівняння при чужій версії (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "§8"],
  },
  "erp/timeline-followers": {
    title: "Підписники запису",
    description:
      "«Стежити», список підписників у діалозі, додати чи прибрати колегу (ADR-0053). Частина erp/record-timeline.",
    status: "beta",
    demo: "timeline",
    spec: ["PF05"],
  },
  "erp/session-guard": {
    title: "Охорона сесії",
    description:
      "Попередження з відліком перед кінцем сесії чи автовиходом через бездіяльність (політика сервера з GET /auth/methods), «Продовжити роботу», вихід у всіх вкладках.",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "erp/session-timeout": {
    title: "Автовихід",
    description:
      "SessionTimeout: попередження з відліком перед кінцем сесії (expiresAt) чи виходом через бездіяльність (idleMinutes, по всіх вкладках), «Продовжити роботу», «Вийти», на нулі — onExpire один раз. Запити робить проект, без ra-core (ADR-0119); з провайдером входу кіта — erp/session-guard.",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01"],
  },
  "erp/app-gate": {
    title: "Брама сесії",
    description:
      "SessionGate — частина застосунку лише для тих, хто увійшов: гість — на вхід із поверненням, спінер, поки сесія перевіряється, помилка профілю з повтором (h1), далі вміст і SessionGuard; useSignOut — вихід із повідомленням «Ви вийшли» чи помилкою (ADR-0029).",
    status: "beta",
    demo: "states",
    spec: ["PF01", "§8.1"],
  },
  "erp/auth-routes": {
    title: "Маршрути екранів входу",
    description:
      "createAuthRoutes — маршрути React Router для входу, відновлення пароля, нового пароля, запрошення, входу за посиланням, реєстрації й повернення з SSO; екрани лінивими чанками, preload за адресою (ADR-0029).",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
  },
  "erp/reauth-dialog": {
    title: "Повторне підтвердження",
    description:
      "useReauth: перед чутливою дією — пароль або код застосунку, після підтвердження дія повторюється сама.",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "erp/reauth-prompt": {
    title: "Повторне підтвердження для свого сервера",
    description:
      "ReauthPrompt — діалог «Підтвердьте, що це ви» паролем чи кодом застосунку; useReauthPrompt — guard(дія) показує його, коли сервер просить підтвердження, і повторює дію один раз. Запит робить проект і повертає причину відмови. Без ra-core (ADR-0119); з провайдером входу кіта — erp/reauth-dialog.",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01", "§8.3"],
  },
  "erp/account-security": {
    title: "Безпека акаунта",
    description:
      "Зміна пароля, зміна email із кодом на нову адресу, експорт даних і видалення акаунта з введенням слова (GDPR).",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "erp/account-factors": {
    title: "Способи підтвердження входу",
    description:
      "Список факторів, налаштування застосунку з QR, телефону, email і ключа доступу, перейменування й вимкнення, резервні коди (показ один раз, копіювання, файл).",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "erp/account-devices": {
    title: "Сесії й пристрої",
    description:
      "Де користувач увійшов і вихід на інших пристроях, довірені пристрої, журнал входів із довантаженням, лист про вхід з нового пристрою.",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "erp/session-device": {
    title: "Пристрій сесії",
    description:
      "DeviceIcon і deviceLabel: значок пристрою (комп'ютер, телефон, планшет) і підпис «Chrome, Windows»; без подробиць — тип пристрою. Для списку сесій, журналу входів і журналу аудиту, без ra-core (ADR-0011, ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01"],
  },
  "erp/session-list": {
    title: "Де виконано вхід",
    description:
      "SessionList: пристрій, місце, IP, остання активність, «Вийти» на кожному, крім цього, і на всіх інших із підтвердженням; owner=other — той самий список для адміністратора («Завершити», причина, чому не можна). Завантаження, помилка з повтором, порожньо; фокус після зникнення рядка. Сесії й запити дає проект, без ra-core (ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01", "A2", "§8.4"],
  },
  "erp/impersonation": {
    title: "«Увійти як…»",
    description:
      "Адміністратор працює від імені користувача: діалог із причиною для аудиту, повторне підтвердження, смуга з поверненням до свого акаунта.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2", "A5"],
  },
  "erp/factor-setup": {
    title: "Налаштування факторів",
    description:
      "Діалоги застосунку з QR, SMS, email і ключа доступу, резервні коди, useFactorSetup; FactorSetupStep — крок входу, коли політика вимагає другий крок.",
    status: "beta",
    demo: "security",
    spec: ["PF01"],
  },
  "erp/totp-setup": {
    title: "Вікна застосунку кодів",
    description:
      "TotpSetupDialog — QR, ключ для введення вручну з копіюванням і поле коду; BackupCodesDialog — резервні коди один раз: копіювати, завантажити файлом, «Я зберіг коди». Запити й кнопки «Увімкнути», «Вимкнути» — проекту. Без ra-core (ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["PF01"],
  },
  "erp/profile-form": {
    title: "Профіль користувача",
    description:
      "ProfilePhoto (фото з обрізанням) і ProfileForm: ім'я, посада, контактний телефон, часовий пояс, підпис для листів.",
    status: "beta",
    demo: "profile",
    spec: ["PF01", "§11"],
  },
  "erp/avatar-editor": {
    title: "Редактор фото",
    description:
      "Вибір і перевірка файла, обрізання квадрата (перетягування, масштаб, клавіатура), стиснення 256×256 WebP на клієнті; аватар чи логотип.",
    status: "beta",
    demo: "profile",
    spec: ["PF01"],
  },
  "erp/currency-select": {
    title: "Вибір валюти",
    description:
      "Пошук валюти ISO 4217 за кодом і назвою мовою інтерфейсу; перелік з браузера, зайняті коди можна прибрати (ADR-0043).",
    status: "beta",
    demo: "companyModule",
    spec: ["PF02", "§11"],
  },
  "erp/timezone-select": {
    title: "Часовий пояс",
    description:
      "Пошук поясу IANA зі зсувом UTC на сьогодні; застарілі назви (Europe/Kiev) — сучасними.",
    status: "beta",
    demo: "profile",
    spec: ["§11"],
  },
  "erp/api-tokens": {
    title: "Токени API",
    description:
      "Персональні токени для інтеграцій: права не ширші за користувача, термін дії, показ один раз, відкликання.",
    status: "beta",
    demo: "security",
    spec: ["PF01", "PF17"],
  },
  "erp/security-policy-form": {
    title: "Політики безпеки",
    description:
      "Форма адміністратора: обов'язковий другий крок (усі чи ролі), дозволені способи, пароль, сесія й автовихід, дозволені адреси без ризику відрізати себе.",
    status: "beta",
    demo: "securityPolicy",
    spec: ["PF01"],
  },
  "erp/reset-factors": {
    title: "Відновлення доступу",
    description:
      "Запити «немає доступу до другого кроку» й useResetFactors: адміністратор скидає фактори з причиною для аудиту.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2", "A5"],
  },
  "erp/audit-log": {
    title: "Журнал аудиту",
    description:
      "AuditLog: пошук, розділ, період, подробиці («було → стало», причина, пристрій), експорт CSV; filter — історія одного запису; expanded, onAllHistory, onRecordHistory — для шухляди історії (ADR-0045).",
    status: "beta",
    demo: "audit",
    spec: ["A5", "PF01"],
  },
  "erp/audit-changes": {
    title: "Що змінилося",
    description:
      "AuditChanges: рядки «Було» і «Стало» одне під одним, змінені слова виділено (ADR-0045).",
    status: "beta",
    demo: "audit",
    spec: ["A5", "PF05"],
  },
  "erp/record-history": {
    title: "Шухляда історії запису",
    description:
      "RecordHistory: блок «Історія» на картці з кнопкою «Уся історія»; useRecordHistorySheet: шухляда з усіма змінами запису й різницею значень, своя кнопка чи рядок журналу (ADR-0045).",
    status: "beta",
    demo: "organizations",
    spec: ["A5", "PF05"],
  },
  "erp/webhooks-section": {
    title: "Вебхуки",
    description:
      "WebhooksSection: підписки, увімкнення, тестова подія, новий секрет (показ один раз), журнал доставок із повтором.",
    status: "beta",
    demo: "integrations",
    spec: ["PF11", "PF17"],
  },
  "erp/notification-settings-form": {
    title: "Налаштування сповіщень",
    description:
      "NotificationSettingsForm: матриця подій і каналів (на телефоні — картки), обов'язкові сповіщення безпеки, тихі години, push на цьому пристрої.",
    status: "beta",
    demo: "notifications",
    spec: ["PF10"],
  },
  "erp/push-device-section": {
    title: "Push на цьому пристрої",
    description:
      "PushDeviceSection: увімкнути й вимкнути push на пристрої, надіслати перевірку; браузер без push чи із забороною пояснює, що робити, бекенд без адрес push блоку не має; разом іде фоновий файл public/erp-ui-push-sw.js (ADR-0046).",
    status: "beta",
    demo: "notificationsModule",
    spec: ["PF19"],
    // Лише в public/ проекту, інакше браузер його не зареєструє.
    files: [
      {
        path: "registry/public/erp-ui-push-sw.js",
        target: "~/public/erp-ui-push-sw.js",
      },
    ],
  },
  "erp/permission-gate": {
    title: "Перевірка права",
    description:
      "PermissionGate: вміст лише з правом <ресурс>:<дія> (ADR-0003) і коли запис не забороняє дію (record — позначка сервера deniedActions, ADR-0037); fallback і стан, поки профіль вантажиться. DeniedAction (erp/denied-action) — дія без права неактивна з причиною (SPEC §8.4).",
    status: "beta",
    demo: "roles",
    spec: ["A2", "PF01"],
  },
  "erp/denied-action": {
    title: "Дія без права",
    description:
      "DeniedAction: дія видима й у фокусі, але неактивна, причина — у підказці й для скрінрідера (SPEC §8.4). Права перевіряє той, хто її показує; без ra-core (ADR-0119).",
    status: "beta",
    demo: "lightAccess",
    spec: ["§8.4"],
  },
  "erp/roles-editor": {
    title: "Ролі й матриця прав",
    description:
      "RolesEditor: ролі, матриця прав за розділами (усе / окремі дії, частково — «−»), нова роль і копія, видалення, незбережені зміни (питання й перед новою роллю чи копією), порожній список; вибрана роль ззовні (адреса сторінки: selectedId, onSelect) — з «Роль не знайдено», фокусом на заголовку ролі після вибору й охороною переходу (ADR-0033); список і діалог нової ролі — erp/role-list; RolePicker і useRoles — тут же для сумісності (живуть в erp/role-picker).",
    status: "beta",
    demo: "roles",
    spec: ["A2", "PF01"],
  },
  "erp/role-detail": {
    title: "Права ролі",
    description:
      "RoleDetail: назва, опис, підсумок і матриця прав ролі, «Зберегти», «Скасувати зміни», «Копіювати», «Видалити» з підтвердженням; роль понад «стелю» — лише перегляд (ADR-0032); роль щойно змінив інший (409) — свіжі дані без втрати незбережених галочок (ADR-0033).",
    status: "beta",
    demo: "roles",
    spec: ["A2", "PF01"],
  },
  "erp/role-matrix": {
    title: "Матриця прав",
    description:
      "RoleMatrix: ресурси каталогу прав за розділами, «Усе» для ресурсу (частково — «−») і окремі дії; усі дії ресурсу стискаються до <ресурс>:*; галочки, яких не змінити, — лише для перегляду в порядку Tab з причиною (ADR-0033); перемикач «Свої | Усі» поруч з увімкненою дією, яку каталог позначає own (ADR-0038).",
    status: "beta",
    demo: "roles",
    spec: ["A2", "PF01"],
  },
  "erp/role-list": {
    title: "Список ролей",
    description:
      "RoleList: ролі компанії з кількістю людей, вбудована — із замком, вибрана — aria-current; shownRole — яку роль показати (вибрана, перша чи «не знайдено» для вибору з адреси); CreateRoleDialog — нова роль чи копія. Частина erp/roles-editor (ADR-0033).",
    status: "beta",
    demo: "roles",
    spec: ["A2", "PF01"],
  },
  "erp/role-picker": {
    title: "Вибір ролей",
    description:
      "RolePicker: позначки ролей з описами для запрошення й ролей людини; ролі, яких не змінити, — лише для перегляду в порядку Tab з причиною (readOnly, readOnlyReason, «стеля»; ADR-0033); useRoles — ролі компанії й каталог прав (право roles:read), rolesQueryKey — ключ їх кешу.",
    status: "beta",
    demo: "users",
    spec: ["A2", "PF01"],
  },
  "erp/invitations-section": {
    title: "Запрошення",
    description:
      "InvitationsSection: хто чекає, «Запросити колегу» з ролями й повідомленням, надіслати ще раз, відкликати; запрошення з ролями понад свої права — дії неактивні з причиною, щойно змінене чи зникле (409, 404) — свіжий список (ADR-0035).",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/invite-dialog": {
    title: "Діалог запрошення",
    description:
      "InviteDialog: адреса, ім'я, ролі й кілька слів у лист; надсилання — із паролем ще раз (ADR-0040), помилки біля полів. Частина erp/invitations-section.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/invite-account": {
    title: "Запрошення наявним обліковим записом",
    description:
      "InviteAccountScreen: адреса вже має обліковий запис, тож вхід прямо на екрані запрошення й прийняття, одна кнопка для того, хто вже ввійшов, вихід для того, хто ввійшов іншим записом (ADR-0040). Частина AcceptInviteScreen.",
    status: "beta",
    demo: "login",
    spec: ["PF01", "A2"],
  },
  "erp/invitation-actions": {
    title: "Дії запрошення",
    description:
      "InvitationActions: «Надіслати ще раз» і «Відкликати» одного запрошення; понад «стелю» — неактивні з причиною, поки «стеля» невідома — неактивні без причини; useInvitationCeiling — «стеля» повтору й відкликання за каталогом ролей. Частина erp/invitations-section (ADR-0035).",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/notification-inbox": {
    title: "Центр сповіщень",
    description:
      "InboxBell (лічильник у дзвінику й у назві вкладки, останні сповіщення, реакція на web push), NotificationInbox (усі / непрочитані, позначки, «Прочитати все», ще), useUnreadNotifications.",
    status: "beta",
    demo: "inbox",
    spec: ["PF10", "UI02"],
  },
  "erp/company-settings": {
    title: "Налаштування компанії",
    description:
      "CompanyProfileForm (реквізити з перевіркою LC12; без права — лише перегляд), CompanyImages (логотип і печатка), CompanyBranchesSection (філії).",
    status: "beta",
    demo: "company",
    spec: ["A1", "LC12"],
  },
  "erp/company-profile-form": {
    title: "Реквізити компанії",
    description:
      "CompanyProfileForm: основне, банк, контакти, підписанти й палітра з перевіркою LC12; без права — лише перегляд.",
    status: "beta",
    demo: "company",
    spec: ["A1", "LC12"],
  },
  "erp/company-profile-values": {
    title: "Значення реквізитів компанії",
    description:
      "Значення форми реквізитів: fieldsOf, перевірка поля checkField і зміни для PATCH /company (patchOf).",
    status: "beta",
    demo: "company",
    spec: ["A1", "LC12"],
  },
  "erp/palette-picker": {
    title: "Вибір палітри",
    description:
      "PalettePicker: п'ять палітр кіта плитками радіогрупою, у кожній зразок основного кольору й назва; вимкнено, лише читання, помилка; нічого не застосовує сам — для своєї форми чи майстра. Без ra-core (ADR-0121).",
    status: "beta",
    demo: "lightAppearance",
    spec: ["§6.1", "§6.2", "§10"],
  },
  "erp/project-palette": {
    title: "Палітра проекту: розділ налаштувань",
    description:
      "ProjectPalette: адміністратор обирає палітру для всіх — примірка лише в нього, «Зберегти для всіх», «Скасувати»; підказка, коли в нього своя палітра, з «Показувати мені палітру проекту»; вантажиться, не завантажилось, без права, відмова з причиною. Запит робить проект. Без ra-core (ADR-0121).",
    status: "beta",
    demo: "lightAppearance",
    spec: ["§6.2", "§8", "§10"],
  },
  "erp/company-selects": {
    title: "Вибір типу й палітри компанії",
    description:
      "CompanyKindSelect, CompanyPaletteSelect і OwnPaletteNote (підказка адміністраторові, що обрав собі свою палітру, з «Показувати мені палітру компанії», ADR-0124): спільні для форми реквізитів і майстра першого запуску.",
    status: "beta",
    demo: "company",
    spec: ["A1"],
  },
  "erp/setup-checklist": {
    title: "Чек-лист «Почніть роботу»",
    description:
      "SetupChecklist: що лишилось налаштувати, прогрес, «Не потрібно» для необов'язкових пунктів, завантаження й помилка всередині картки (ADR-0044).",
    status: "beta",
    demo: "setup",
    spec: ["PF12", "§8", "§9", "§10"],
  },
  "erp/company-profile-state": {
    title: "Стан профілю компанії",
    description:
      "ProfileState (скелетон, помилка з повтором, немає доступу) і useRefreshCompany для частин налаштувань компанії.",
    status: "beta",
    demo: "company",
    spec: ["A1"],
  },
  "erp/company-images": {
    title: "Логотип і печатка",
    description:
      "CompanyImages: завантажити, замінити й видалити логотип і печатку компанії (без обрізання).",
    status: "beta",
    demo: "company",
    spec: ["A1"],
  },
  "erp/company-branches": {
    title: "Філії компанії",
    description:
      "CompanyBranchesSection: перелік філій, додати, змінити й видалити з підтвердженням.",
    status: "beta",
    demo: "company",
    spec: ["A1"],
  },
  "erp/user-access": {
    title: "Доступ користувачів",
    description:
      "Панель доступу (стан, ролі, двоетапна перевірка, сесії, вийти всюди, скинути другий крок, блокування з причиною) і активні сесії компанії.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/user-access-data": {
    title: "Дані доступу користувача",
    description:
      "useUserAccess (GET /users/:id/access) і оновлення панелі, сесій і бейджів після змін; тип AccessTarget; «стеля» за каталогом ролей — useRolesCeiling (для списку) і useAccessCeiling (для людини, ADR-0034).",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/user-access-actions": {
    title: "Дії над доступом користувача",
    description:
      "useUserAccessActions і UserAccessButtons: вийти на всіх пристроях, скинути другий крок, заблокувати з причиною, розблокувати й вилучити з компанії з підтвердженням і повторним підтвердженням.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/remove-member-dialog": {
    title: "Вилучити людину з компанії",
    description:
      "RemoveMemberDialog: підтвердження з назвою компанії й повторним підтвердженням; людина лишається в інших своїх компаніях.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/user-roles-section": {
    title: "Ролі користувача",
    description:
      "UserRolesSection: ролі людини з «Зберегти ролі» й повторним підтвердженням; свої ролі — лише перегляд, хоча б одна роль.",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/user-sessions": {
    title: "Сесії користувачів",
    description:
      "UserSessionsList — сесії однієї людини з «Завершити»; ActiveSessionsSection — активні сесії компанії з пошуком і «Показати ще».",
    status: "beta",
    demo: "users",
    spec: ["PF01", "A2"],
  },
  "erp/record-link": {
    title: "Посилання між сторінками модуля",
    description:
      "RecordLink — зі списку на картку з адресою списку в стані переходу й прогрівом чанка картки при наведенні чи фокусі; BackToList — «До списку» з тими самими вкладкою, фільтрами й видом (React Router, ADR-0019, ADR-0025).",
    status: "beta",
    demo: "contacts",
    spec: ["§7", "§10"],
  },
  "erp/copy-button": {
    title: "Кнопка «Копіювати»",
    description:
      "Копіює значення в буфер, показує галочку й повідомляє скрінрідеру «Скопійовано».",
    status: "beta",
    demo: "security",
    spec: ["UI43"],
  },
  "erp/segmented-control": {
    title: "Сегментований перемикач",
    description:
      "SegmentedControl — ряд кнопок, вибрана одна («Таблиця | Дошка», «Усі | Мої»): радіогрупа Base UI з однією зупинкою Tab і стрілками, значення у форму за name; вимкнено вся група чи варіант, лише читання з пунктирною рамкою, помилка; висота з токена щільності, на дотику зона ≥ --touch-min; у вузькому контейнері сегменти переносяться, fullWidth ділить ширину порівну (ADR-0118).",
    status: "beta",
    demo: "selection",
    spec: ["§8.3", "§9", "§10"],
  },
  "erp/data-color": {
    title: "Колір із даних",
    description:
      "DataColorDot — кружечок кольору з набору кіта поруч із назвою запису (прикраса, ≥ 3:1 з фоном); DataColorBadge — мітка з м'яким фоном і текстом того ж кольору (≥ 4.5:1), довгий підпис трикрапкою; невідома назва — сірий (ADR-0118).",
    status: "beta",
    demo: "selection",
    spec: ["§6.8", "§10"],
  },
  "erp/data-color-picker": {
    title: "Вибір кольору",
    description:
      "DataColorPicker — 10 кольорів набору кіта радіогрупою: кожен названий для скрінрідера, вибраний — галочка, кільце й назва поруч; значення — назва кольору у форму за name; вимкнено, лише читання, помилка; на дотику кружечки більші з проміжком (ADR-0118).",
    status: "beta",
    demo: "selection",
    spec: ["§6.8", "§8.3", "§9", "§10"],
  },
  "erp/copyable-value": {
    title: "Значення з «Копіювати»",
    description:
      "Реквізит у картці з кнопкою «Копіювати»: ЄДРПОУ, РНОКПП, IBAN групами по 4 (у буфер — без пробілів), телефон і email посиланнями, посилання http(s); порожнє — «—» без кнопки; довге переноситься (UI43, ADR-0023).",
    status: "beta",
    demo: "pickers",
    spec: ["UI43", "LC12"],
  },
  "erp/record-picker": {
    title: "Вибір запису",
    description:
      "Поле вибору запису ресурсу з пошуком на сервері: список під полем, на телефоні — нижня шторка; «Показано 20 з N. Уточніть пошук.», «Створити…» з текстом пошуку (без права — неактивне з причиною), очищення; стани поля й списку — завантаження, нічого не знайдено, помилка з повтором, офлайн, немає доступу, запис видалили, лише читання (UI40, UI38, ADR-0023).",
    status: "beta",
    demo: "pickers",
    spec: ["UI40", "UI38", "§8.1", "§8.3", "§9", "§10"],
  },
  "erp/record-lookup": {
    title: "Вибір запису: свій сервер",
    description:
      "RecordLookup: те саме поле, що erp/record-picker, для проекту зі своїм сервером — пошук, записи за id і назву дає RecordSource проекту; «Створити…» з текстом пошуку (без права — неактивне з причиною), запис значення можна передати готовим. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI40", "UI38", "§8.1", "§8.3", "§9", "§10"],
  },
  "erp/record-picker-field": {
    title: "Поле вибору запису",
    description:
      "Частина erp/record-picker і erp/record-lookup: кнопка з підписом, список із пошуком під полем, на телефоні — нижня шторка, «Очистити», лише читання. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI40", "UI38", "§9"],
  },
  "erp/record-source-labels": {
    title: "Назви записів довідника",
    description:
      "Частина erp/list-filters: назви вибраних записів довідника проекту в чипі фільтра одним запитом; «Завантаження…», «Запис не знайдено», «Не вдалося завантажити запис». Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI03", "UI40"],
  },
  "erp/record-choice": {
    title: "Вибір запису без джерела даних",
    description:
      "Частина erp/record-picker і erp/record-lookup: стан поля (список, пошук, значення), клавіші (літера на закритому полі відкриває пошук, Enter на застарілих варіантах нічого не вибирає), варіанти й «Створити…», рядок стану для скрінрідера, підпис значення. Без ra-core (ADR-0120).",
    status: "beta",
    demo: "lightLists",
    spec: ["UI40", "§8.1", "§10"],
  },
  "erp/record-picker-parts": {
    title: "Частини вибору запису",
    description:
      "Частина erp/record-picker: пошук, запис значення й право на «Створити…» із шару даних кіта; стан поля, клавіші й варіанти — erp/record-choice.",
    status: "beta",
    demo: "pickers",
    spec: ["UI40", "§8.1", "§10"],
  },
  "erp/multi-select": {
    title: "Мультивибір із довідника",
    description:
      "MultiSelect: кілька значень із короткого довідника в пам'яті (сегменти, теги, ролі) — мітки в полі, список із пошуком за підписом, що не закривається після вибору, на телефоні — нижня шторка з «Готово»; «Очистити»; значення, якого вже немає в довіднику, можна зняти; стани — довідник вантажиться, порожній, нічого не знайдено, не завантажився з повтором, помилка поля, лише читання, вимкнено (UI40, UI38, ADR-0027).",
    status: "beta",
    demo: "pickers",
    spec: ["UI40", "UI38", "§8.1", "§8.3", "§9", "§10"],
  },
  "erp/multi-select-parts": {
    title: "Частини мультивибору",
    description:
      "Частина erp/multi-select: варіанти з довідника й вибрані значення, яких у ньому немає, пошук у пам'яті, рядок стану для очей і скрінрідера, мітки в полі. Ставиться разом з erp/multi-select.",
    status: "beta",
    demo: "pickers",
    spec: ["UI40", "§8.1", "§10"],
  },
  "erp/picker-field": {
    title: "Спільне полів вибору",
    description:
      "Спільне erp/record-picker і erp/multi-select: клас кнопки поля, літера на закритому полі відкриває пошук із неї, ref кнопки поля разом із ref ззовні (фокус після «Очистити»). Ставиться разом із ними.",
    status: "beta",
    demo: "pickers",
    spec: ["UI40", "§10"],
  },
  "erp/qr-code": {
    title: "QR-код",
    description:
      "QR у SVG (lean-qr): завжди темний на світлому (токени scan), тиха зона, підпис для скрінрідера.",
    status: "beta",
    demo: "security",
    spec: ["UI32", "PF01"],
  },
  "erp/date-input": {
    title: "Поле дати й часу",
    description:
      "DateInput: дата з клавіатури («13.10.2026», роздільники самі) і календар поруч, min/max, read-only; TimeInput: час 24 години. Значення — календарна дата або неповне введення як є для перевірки форми.",
    status: "beta",
    demo: "fields",
    spec: ["UI39", "§8.3", "§11"],
  },
  "erp/date-range-input": {
    title: "Період",
    description:
      "DateRangeInput: пресети («Цей місяць», «Минулий квартал»…), календар діапазону й поля «Від/До» з клавіатури; пресет застосовується одразу, решта — «Готово»; read-only.",
    status: "beta",
    demo: "fields",
    spec: ["UI39", "§11"],
  },
  "erp/number-group": {
    title: "Група поля числа",
    description:
      "Частина erp/number-input: група поля й захист поля без дробу (кома й дріб не вводяться, не зливають цифри); підказка «Лише ціле число» спливає під полем, не зсуваючи розкладку, і озвучується.",
    status: "beta",
    demo: "fields",
    spec: ["UI21", "§10", "§11"],
  },
  "erp/number-input": {
    title: "Поля числа й суми",
    description:
      "MoneyInput (Money у мінорних одиницях, знаки після коми за валютою, «₴» чи код), NumberInput (відсоток, число з одиницею) і DecimalInput (кількість і ціна рядка документа десятковим рядком без похибок float, межа цілих розрядів maxIntegerDigits); розряди й кома — за мовою інтерфейсу; у полі без дробу кома не вводиться, спливає підказка «Лише ціле число».",
    status: "beta",
    demo: "fields",
    spec: ["UI21", "§11", "§17"],
  },
  "erp/document-action-bar": {
    title: "Панель дій документа",
    description:
      "DocumentActionBar: дії графа переходів зі статусу запису, основна першою; без права чи з забороною сервера — неактивна з причиною, на вузькому контейнері ще й видимим рядком; підтвердження з причиною; відмова сервера на кнопці, конфлікт версій — порівняння (PF03, ADR-0057); причини заборон записом словами модуля — lockedReason; дія з creates (замовлення з пропозиції) веде до нового документа через onCreated (ADR-0067).",
    status: "beta",
    demo: "document",
    spec: ["PF03", "§8.2", "§8.4", "§9", "§10"],
  },
  "erp/document-action-dialogs": {
    title: "Діалоги панелі дій документа",
    description:
      "TransitionDialog: підтвердження дії з кнопкою-наслідком і полем причини, кожне відкриття з порожнього поля; TransitionConflict: порівняння того, що людина бачила, з тим, що зараз, і повтор дії з новою версією; TransitionReasonField — поле причини, спільне з erp/bulk-action. Частина erp/document-action-bar (PF03, ADR-0057, ADR-0066).",
    status: "beta",
    demo: "document",
    spec: ["PF03", "§8.2", "§10"],
  },
  "erp/access-link": {
    title: "Перехід на форму з правом",
    description:
      "AccessLink: посилання-кнопка на сторінку форми з правом <ресурс>:<дія> («Створити», «Змінити», «Копіювати»); без права, з позначкою сервера на записі (словами модуля через moduleText) чи поки запис редагує інша людина — неактивна з причиною (SPEC §8.4); поки права невідомі — нічого; чанк форми прогрівається при наведенні чи фокусі (ADR-0014, ADR-0037, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§8.4", "§10", "A2"],
  },
  "erp/access-button": {
    title: "Кнопка дії з правом",
    description:
      "AccessButton: кнопка, що відкриває форму в діалозі, з правом <ресурс>:<дія> («Створити задачу», «Змінити»); без права чи з позначкою сервера на записі (словами модуля через moduleText) — неактивна з причиною (SPEC §8.4); поки запис редагує інша людина — та сама кнопка неактивна з причиною, тож фокус не губиться; поки права невідомі — нічого (ADR-0014, ADR-0037, ADR-0051).",
    status: "beta",
    demo: "tasksModule",
    spec: ["§8.4", "§10", "A2"],
  },
  "erp/lazy-form-dialog": {
    title: "Форма модуля окремим чанком",
    description:
      "LazyFormDialog: рамка діалогу з назвою форми, поки лінивий чанк форми вантажиться (спінер) чи не завантажився (стан помилки з «Оновити сторінку» й «Спробувати ще»); Esc і «Закрити» її закривають, фокус не стрибає на кнопку під діалогом, коли форму замінює справжній діалог. usePreloadForm: чанк форми вантажиться, коли браузер вільний і людина має право <ресурс>:<дія>. Форми модулів B1, B2 і I1 (ADR-0026, ADR-0116).",
    status: "beta",
    demo: "dealsModule",
    spec: ["§7", "§8.1", "§10"],
  },
  "erp/document-delete-action": {
    title: "«Видалити чернетку»",
    description:
      "DocumentDeleteAction: кнопка шапки картки запису (чернетка документа без номера, організація, контакт) з правом <ресурс>:delete; проведений і скасований документ — неактивна з причиною словами модуля, закритий період — причиною кіта, поки запис редагує інша людина — причиною блокування; сервер переносить записи в кошик — без підтвердження, сповіщення зі «Скасувати», що не зникає само (ADR-0095), без кошика — підтвердження з наслідком; після видалення — список; відмова сервера — сповіщення, картка перечитується (ADR-0066, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§8.2", "§8.4", "PF03"],
  },
  "erp/document-lines-section": {
    title: "Рядки документа на картці й у формі",
    description:
      "useDocumentDetail — рядки й підсумки з відповіді картки за схемою модуля (зіпсовані — помилка даних у консоль); DocumentSavedLines — рядки збереженого документа лише для читання з сумами сервера, скелетон, помилка запиту й помилка даних з повтором; DocumentFormLines — редактор рядків у формі з довідниками одиниць і податків компанії, поки вони йдуть — скелетон (UI05, ADR-0059, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["UI05", "§8.1", "§8.3"],
  },
  "erp/document-form-items": {
    title: "Поля шапки форми документа",
    description:
      "documentClientItem — поле «Клієнт»: вибір із ресурсу клієнтів проекту з пошуком на сервері, назва в порівнянні конфлікту, модуль вирішує, що змінити з вибором (знімок назви, реквізити, рахунки клієнта); dateFormItem — поле дати з першим відкритим днем закритого періоду й підказкою (PF13); DocumentClients, clientLabelOf, recordText (ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§8.3", "§10", "PF13"],
  },
  "erp/document-columns": {
    title: "Колонки списку документів",
    description:
      "documentDateColumn — колонка «Дата» документа: дата без часу, перше сортування спершу новіші, на вузькому — четвертою; модуль дає назву своїми словами (ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§7", "§9"],
  },
  "erp/document-flow": {
    title: "Потік документів",
    description:
      "DocumentFlow: ланцюг пов'язаних документів на картці за типами в порядку процесу, статус кожного (статуси модуля чи стан кіта), дата й сума, звідки документ (на підставі, виправлена копія, сторно), перехід на картку посиланням; поточний позначено; без права читати й видалений — позначка без посилання; з контейнера 56rem кроки рядком, вужче вертикально; стани завантаження, порожньо, помилка, офлайн (зокрема запит на паузі без мережі), немає права, не вдалося оновити, обрізаний потік; «Спробувати ще» лишає фокус у потоці. DocumentFlowView — те саме з даними модуля, запит — hooks/use-document-flow (UI13, ADR-0061).",
    status: "beta",
    demo: "documentFlow",
    spec: ["UI13", "§8.1", "§9", "§10", "§11"],
  },
  "erp/document-flow-item": {
    title: "Документ у потоці",
    description:
      "DocumentFlowItem: номер посиланням на картку, бейдж статусу, дата й сума, підписи зв'язків; позначки «Немає доступу» й «Видалено» без посилання, «Цей документ» без посилання. Частина erp/document-flow, окремо не ставиться (UI13, ADR-0061).",
    status: "beta",
    demo: "documentFlow",
    spec: ["UI13", "§10"],
  },
  "erp/document-lines-editor": {
    title: "Рядки документа",
    description:
      "DocumentLinesEditor на erp/repeating-rows: назва чи вибір запису ресурсу проекту (підставляє назву, ціну, одиницю й податок), кількість, одиниця й податок знімком довідника, ціна, знижка відсотком або сумою, сума рядка; розділи з сумою своїх рядків і нотатки серед рядків; дії рядка одним меню: підняти, опустити, вставити рядок, розділ чи нотатку нижче, вилучити; знижка на документ і підсумки за ставками з lib/document-totals нижчим пріоритетом; таблиця з 56rem із підписами колонок над рядками, картки на вужчому без горизонтальної прокрутки; рядок підписаний на свої значення, від 12 рядків (virtualizeFrom) у DOM лише видимі, 500 рядків у межах INP; додати, змінити й вилучити рядок лише з клавіатури; лише для читання з сумами рядків і підсумками сервера; великий документ з клавіатури: Ctrl+End з рядків — на знижку документа, від virtualizeFrom над рядками пошук у рядках (erp/document-lines-search) і «До підсумків», ⌘F/Ctrl+F у рядках — у пошук, меню розділу переносить розділ разом із рядками (UI05, ADR-0059, ADR-0060, ADR-0064).",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§8", "§9", "§10", "§11"],
  },
  "erp/document-line-row": {
    title: "Рядок документа будь-якого виду",
    description:
      "DocumentLineRow: підписка лише на свій рядок (useWatch зі знімком і порівнянням), товар чи послуга — DocumentLineFields із сумою з самого рядка, розділ — назва на ширину рядка й сума його рядків, нотатка — текст на всю ширину. Частина erp/document-lines-editor на формі DocumentLinesValues, окремо не ставиться (UI05, ADR-0060).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI05", "§8.3", "§10"],
  },
  "erp/document-lines-preview": {
    title: "Попередній розрахунок рядків документа",
    description:
      "DocumentLinesPreview: одна підписка на всі рядки на весь редактор, підсумки й суми розділів нижчим пріоритетом (useDeferredValue), lineTotalsOf — суми рядка з самого рядка, sectionSums — сума колонки «Сума» рядків розділу, DocumentLinesPreviewTotals. Частина erp/document-lines-editor, окремо не ставиться (UI05, ADR-0060).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI05", "§18.1"],
  },
  "erp/document-line-fields": {
    title: "Поля рядка документа",
    description:
      "DocumentLineFields: поля одного рядка в порядку колонок, значення довідника, якого вже немає, лишається під своєю назвою; вибір запису підставляє лише назву, ціну, одиницю й податок; LineSum — сума рядка чи розділу без поля. Частина erp/document-lines-editor на формі DocumentLinesValues, окремо не ставиться (UI05, ADR-0059).",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§8.3", "§10"],
  },
  "erp/document-discount-field": {
    title: "Знижка рядка чи документа",
    description:
      "DiscountField: знижка відсотком або сумою з перемикачем «%» / «₴», що обнуляє друге значення; вид — за значенням, стерта знижка лишає поле під фокусом; сума в мінорних одиницях без виходу за безпечне ціле. Частина erp/document-lines-editor на формі DocumentLinesValues, окремо не ставиться (UI05, ADR-0059).",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§8.3", "§10"],
  },
  "erp/document-lines-totals": {
    title: "Підсумки рядків документа",
    description:
      "DocumentLinesTotals: знижка на документ, сума до знижок, знижки рядків і документа, без податку, податок за кожною ставкою (у ціні — «У т. ч.»), разом; рядки, які ще не порахувати, і зайва знижка документа не враховуються з поясненням, яке озвучує скрінрідер; сума за межею — повідомлення. previewTotals — попередній розрахунок форми. Частина erp/document-lines-editor на формі DocumentLinesValues, окремо не ставиться (UI05, ADR-0059).",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§8", "§10"],
  },
  "erp/document-lines-search": {
    title: "Пошук у рядках документа",
    description:
      "DocumentLinesSearch: пошук у назвах товарів, назвах розділів і тексті нотаток без урахування регістру й діакритики, число — ще й номер рядка першим; список знайдених рядків із номером і розділом (до 50, решта — точнішим запитом), вибір ставить фокус у поле зі збігом, і рядок поза екраном з'являється; Enter без вибору не відправляє форму. findDocumentLines — чиста функція пошуку. Частина erp/document-lines-editor, окремо не ставиться (UI05d, ADR-0064).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI05", "§10", "§11"],
  },
  "erp/document-lines-schema": {
    title: "Схема форми рядків документа",
    description:
      "useDocumentLinesSchema(currency): схема форми рядків і знижки документа з текстами помилок мовою інтерфейсу біля поля; кількість, ціна й знижки — схемами контракту, суми — перевірками контракту: знижка понад суму рядка видна в кожному рядку одразу, помилка поля шапки перевірки сум не вимикає; шапку модуль додає safeExtend. Частина erp/document-lines-editor (UI05, ADR-0059).",
    status: "beta",
    demo: "documentLines",
    spec: ["UI05", "§8.3", "§11"],
  },
  "erp/document-line-extension": {
    title: "Поля розширення рядка документа",
    description:
      "useDocumentLineFields(lineFields): поля розширення рядка товару у формі документа — схеми для другого аргументу useDocumentLinesSchema, значення рядків для форми й для запиту (порожнє — null), поля для редактора; обов'язкове — «Заповніть це поле» біля поля рядка. Поле вводу в рядку вантажиться окремим чанком, лише в документі з полями рядка (UI05, ADR-0009, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["UI05", "§11", "§14"],
  },
  "erp/numbering-settings": {
    title: "Налаштування нумерації",
    description:
      "NumberingSettings: типи документів компанії зі своїми серіями, вибрана — в адресі; широкий контейнер — список і форма поруч, вузький — одне під одним; без права на зміну — лише перегляд, без права на читання — «Немає доступу»; стани завантаження, помилки, офлайн і порожньо (PF03b, ADR-0058).",
    status: "beta",
    demo: "numbering",
    spec: ["PF03", "§8", "§9", "§10"],
  },
  "erp/numbering-series-form": {
    title: "Форма серії нумерації",
    description:
      "NumberingSeriesForm: шаблон із кнопками міток на місці курсора, «Щороку з 1», «Окремо для кожної філії», перевірка шаблону біля поля (і для коду 422 сервера той самий текст), перегляд наступного номера (erp/numbering-preview); збереження з липкою панеллю й порівнянням у конфлікті. Частина erp/numbering-settings (PF03b, ADR-0058).",
    status: "beta",
    demo: "numbering",
    spec: ["PF03", "§8.2", "§8.3", "§10"],
  },
  "erp/email-composer": {
    title: "Композер листа",
    description:
      "EmailComposer: отримувачі з копіями, тема, текст, шаблон, готові відповіді, змінні документа, підпис і перегляд у бренді компанії. Порожнє місце видно до відправки, і лист із ним не йде; заміна написаного шаблоном — з підтвердженням; відмова сервера лишає все введене, повтор іде з тим самим requestId. Адресу надсилання дає проект через onSend (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§8", "§9", "§10"],
  },
  "erp/email-composer-fields": {
    title: "Поля листа",
    description:
      "Кому, «Копія» й «Прихована копія» за кнопками, тема, порожні місця, текст і підпис; частина erp/email-composer (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "§8.2", "§10"],
  },
  "erp/email-recipients": {
    title: "Отримувачі листа",
    description:
      "EmailRecipients: адреси мітками з підказкою з контактів; кома, пробіл після адреси, Enter чи вставлення списку додає, хибне лишається в полі; Escape і вихід із поля отримувачів не стирають (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "§9", "§10"],
  },
  "erp/email-preview": {
    title: "Перегляд листа",
    description:
      "EmailPreview: той самий HTML, що піде отримувачу, в ізольованому кадрі без скриптів, на ширині комп'ютера чи телефона (PF08, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["PF08", "§9", "§10"],
  },
  "erp/insert-menu": {
    title: "Меню «вставити в текст»",
    description:
      "InsertMenu: кнопка зі списком і пошуком, що нічого не запам'ятовує; фокус іде туди, куди вставили. Для змінних, шаблонів і готових відповідей (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "§10"],
  },
  "erp/letter-variable-menu": {
    title: "Змінні листа в формі",
    description:
      "LetterVariableMenu — вибір змінної зі значенням поруч; MissingVariables — порожні місця листа з полем для кожного; частина erp/email-composer і erp/message-template-settings (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "§8", "§10"],
  },
  "erp/message-template-menu": {
    title: "Вибір шаблону чи готової відповіді",
    description:
      "MessageTemplateMenu: шаблони компанії для цього ресурсу й «для будь-яких», пошук за назвою, стани завантаження, помилки й порожньо; без права message-templates:read кнопки немає (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "§8"],
  },
  "erp/message-template-settings": {
    title: "Шаблони листів і готові відповіді",
    description:
      "MessageTemplateSettings: перелік шаблонів компанії за видом, створення, зміна й видалення за правами message-templates, без права на зміну — лише перегляд, усі стани (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§8", "§9", "§10"],
  },
  "erp/message-template-form": {
    title: "Форма шаблону",
    description:
      "MessageTemplateForm: назва, для яких записів, мова, тема й текст зі змінними; змінна, якої для цих записів немає, — помилка біля поля; чуже збереження — порівняння (409); частина erp/message-template-settings (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "§8.2", "§8.3"],
  },
  "erp/message-template-fields": {
    title: "Поля шаблону",
    description:
      "Тема й текст зі змінними та «Приклад листа» у бренді компанії; частина erp/message-template-form (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12", "PF08", "§8.2"],
  },
  "erp/rich-text-tokens": {
    title: "Мітки в полі тексту",
    description:
      "Підсвічування міток {name} у редакторі без зміни документа; вигляд дає проп tokenLook поля erp/rich-text-field (UI12, ADR-0128).",
    status: "beta",
    demo: "email",
    spec: ["UI12"],
  },
  "erp/timeline-resend": {
    title: "«Надіслати ще раз» у стрічці",
    description:
      "Кнопка біля повідомлення зі станом «Не надіслано»; після успіху фокус переходить на запис; частина erp/timeline-entry (ADR-0128).",
    status: "beta",
    demo: "timeline",
    spec: ["PF05", "UI01", "§8", "§10"],
  },
  "erp/print-preview": {
    title: "Перегляд друку",
    description:
      "PrintPreview: аркуш A4 так, як його надрукує браузер, кнопка «Друкувати» й дії сторінки; на сторінці з аркушем друкується лише він (data-print-root): поля дає @page, рядок таблиці не розривається між сторінками, шапка таблиці повторюється, номер сторінки внизу; аркуш світлий і в темній темі, мова аркуша — мова документа (language), а не інтерфейсу; на вузькому контейнері аркуш зменшено за шириною, «Справжній розмір» — з прокруткою в межах перегляду й з клавіатури; стани завантаження (скелет аркуша, кнопка недоступна з поясненням), помилка й офлайн із повтором, немає права, не знайдено; printPreviewState — стан аркуша з запитів сторінки (PF08, ADR-0062).",
    status: "beta",
    demo: "print",
    spec: ["PF08", "§8", "§9", "§10", "§11"],
  },
  "erp/print-button": {
    title: "Кнопка друку",
    description:
      "PrintButton: діалог друку браузера (там же «Зберегти як PDF») після шрифтів і зображень аркуша; title — назва файла PDF; deniedReason — недоступна з поясненням (SPEC §8.4); зайнята, поки готується друк. Без аркуша друкує сторінку без оболонки (PF08, ADR-0062).",
    status: "beta",
    demo: "print",
    spec: ["PF08", "§8.4", "§10"],
  },
  "erp/party-details": {
    title: "Реквізити сторін документа",
    description:
      "PartyDetailsFields: сторона в формі документа на react-hook-form — вид (юрособа чи ФОП), повна назва, ЄДРПОУ чи РНОКПП за видом, ІПН, IBAN і банк, адреса, телефон, пошта; підписант: посада (лише юрособа), ПІБ з підписом «Олена КОВАЛЬ» під полем, «в особі» в родовому вручну (лише юрособа), «діє на підставі»; кнопка «Заповнити з …» (профіль компанії, картка контрагента) заповнює лише порожні поля й одразу їх перевіряє, підсумок озвучує щоразу (lib/announce) і показує, поки сторону не змінили; без даних джерела та сама кнопка неактивна з причиною поруч, тож фокус не губиться, коли дані приходять; лише для читання без кнопки; з контейнера 32rem поля в дві колонки. PartyRoleField — «Наша компанія в документі: Замовник / Виконавець» (UI45, ADR-0068).",
    status: "beta",
    demo: "partyDetails",
    spec: ["UI45", "§8.3", "§8.4", "§9", "§10", "§11"],
  },
  "erp/party-details-schema": {
    title: "Схема сторони документа для форми",
    description:
      "usePartyDetailsSchema / partyDetailsFormSchema(t): перевірки сторони з текстами мовою інтерфейсу — назва обов'язкова, ЄДРПОУ чи РНОКПП за видом, ІПН і IBAN з контрольною цифрою, пошта; у знімок ФОП не йдуть посада й «в особі», навіть введені до зміни виду; partyCodeKind — вид коду за видом сторони. Частина erp/party-details (UI45, ADR-0068).",
    status: "beta",
    demo: "partyDetails",
    spec: ["UI45", "§8.3", "§11", "LC12"],
  },
  "erp/period-lock-banner": {
    title: "Смуга закритого періоду",
    description:
      "PeriodLockBanner({ date, hint }): дата документа в закритому періоді — «Період закрито по …» і що з документом не можна; чинний виняток того, хто дивиться, — до коли й причина; у відкритому періоді, під час завантаження й без підтримки бекенду смуги немає; збій і офлайн — смуга з «Спробувати ще»; не оголошується при появі; вузький контейнер — кнопка під текстом. PeriodLockNotice — та сама смуга з явними даними (PF13, ADR-0069).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§8", "§9", "§10", "§11"],
  },
  "erp/trash-view": {
    title: "Кошик ресурсу",
    description:
      "TrashView({ resource, schema, rowLabel, rowDescription, recordHref }): видалені записи ресурсу новіші першими, хто й коли видалив, коли сервер видалить назавжди (за TRASH_PURGE_SOON_DAYS до того — попередження словами), «Відновити» в рядку; після відновлення — сповіщення з «Відкрити», фокус на сусідній рядок; запису вже немає чи місце зайняте — причина; стани завантаження, офлайн, помилки, немає права, бекенд без кошика, порожньо, «Показати ще», збій перечитування під списком із повтором; headingLevel — кошик усередині розділу (PF16, ADR-0095).",
    status: "beta",
    demo: "trash",
    spec: ["PF16", "§8", "§9", "§10", "§11"],
  },
  "erp/trash-link": {
    title: "Кнопка «Кошик»",
    description:
      "TrashLink({ resource, to, preload }): кнопка «Кошик» у шапці списку, лише коли сервер переносить записи ресурсу в кошик і людина має <ресурс>:delete; поки це невідомо, кнопки немає (PF16, ADR-0095).",
    status: "beta",
    demo: "contacts",
    spec: ["PF16", "§10"],
  },
  "erp/period-lock-settings": {
    title: "Налаштування закритих періодів",
    description:
      "PeriodLockSettings: стан «Закрито по …», поле дати (лише минулий день, календар до вчора, та сама перевірка, що в сервера), «Закрити жовтень 2026» ставить кінець минулого місяця, причина з'являється, лише коли період відкривають знову; збереження з липкою панеллю й порівнянням у конфлікті; без period-lock:update — лише перегляд; роки компанії erp/fiscal-year-list; стани завантаження, помилки, офлайн і бекенд без закритих періодів (PF13, ADR-0069).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§8", "§8.3", "§9", "§10"],
  },
  "erp/fiscal-year-list": {
    title: "Роки компанії",
    description:
      "FiscalYearList: поточний фінансовий рік і два попередні з місяця початку профілю компанії, межі й стан текстом (закрито, закрито по …, відкрито, поточний); «Закрити рік» для року, що скінчився, — після підтвердження з наслідком; без права — без кнопок; конфлікт — повідомлення й перечитаний запис. Частина erp/period-lock-settings (PF13, ADR-0069, ADR-0043).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "A1", "§8.2", "§9", "§10"],
  },
  "erp/period-lock-exceptions": {
    title: "Винятки закритого періоду",
    description:
      "PeriodLockExceptions: чинні винятки — кому, до коли, причина, хто й коли дав; «Дати виняток» і «Відкликати» (одразу, фокус на «Дати виняток»); без права читати — «Немає доступу», без права дати чи відкликати — кнопка неактивна з причиною; після змін перечитується й запис закритого періоду; стани завантаження, порожньо, помилка й офлайн (PF13, ADR-0069).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§8", "§8.4", "§9", "§10"],
  },
  "erp/period-lock-exception-dialog": {
    title: "Діалог винятку закритого періоду",
    description:
      "PeriodLockExceptionDialog: кому (людина компанії), на скільки (година, до кінця дня, до кінця вибраного дня не далі ніж за тиждень), причина обов'язкова; час рахується в мить відправки; помилки 422 сервера біля поля (уже має виняток, не в компанії, час минув чи задалеко). Частина erp/period-lock-exceptions (PF13, ADR-0069).",
    status: "beta",
    demo: "periodLock",
    spec: ["PF13", "§8.3", "§10", "§11"],
  },
  "erp/document-generator": {
    title: "Документ із шаблону",
    description:
      "DocumentGeneratorButton — «Документ із шаблону» з діалогом, DocumentGenerator — те саме без діалогу: шаблон проекту (load) чи свій файл .docx до 10 МБ, мітки шаблону зі значеннями документа групами (документ, сторони, інші поля) і рядками, виправлення лише для цього файла, перегляд самого файла, «Завантажити .docx» — той самий файл, що в перегляді; невідома мітка й помилка запису мітки — біля мітки, завантаження неактивне з причиною; перелік міток для автора шаблону; шаблон не завантажився — «Спробувати ще». Бібліотеки .docx і перегляд — лінивим чанком (наведення на кнопку вантажить заздалегідь); на картку модуля ставиться дією розширення проекту (UI44, ADR-0087, ADR-0086).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "UI45", "§8", "§8.4", "§9", "§10", "§11"],
  },
  "erp/document-generator-panel": {
    title: "Панель генератора документа",
    description:
      "DocumentGeneratorPanel: вибір шаблону (шаблони проекту, що прийшли пізніше, теж), свій файл, стан і «Спробувати ще», форма міток, перегляд з липкою колонкою на широкому контейнері, «Завантажити .docx» з причиною, чому неактивна. Стан — erp/document-generator-source. Лінивий чанк erp/document-generator, напряму не підключають (UI44, ADR-0087).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "§8", "§9"],
  },
  "erp/document-generator-source": {
    title: "Стан генератора документа",
    description:
      "Читання шаблону (проекту раз за відкритий генератор, свій файл раз за вибір, без мережі й без перечитування при поверненні у вкладку), помилки міток, стан шаблону, виправлені значення (скидаються, коли змінились дані документа), файл перегляду за паузою в наборі й той самий Blob для завантаження. Частина лінивого чанка erp/document-generator (UI44, ADR-0087).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "§8"],
  },
  "erp/document-template-fields": {
    title: "Мітки шаблону у формі",
    description:
      "DocumentTemplateFields: помилки шаблону біля мітки першими, значення міток шаблону групами зі значенням документа в полі (довгі — на кілька рядків) і міткою під підписом, цикл рядків — числом рядків; з контейнера 32rem поля в дві колонки; DocumentTemplateReference — усі мітки, які можна вставити, з підписами. Частина erp/document-generator (UI44, ADR-0087).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "§8.3", "§9", "§10"],
  },
  "erp/document-template-variables": {
    title: "Змінні шаблону з документа",
    description:
      "documentTemplateVariables: значення мовою документа, підписи мовою інтерфейсу — номер (чернетка «без номера»), дата цифрами й словами, валюта, суми без податку, податок, усього й прописом (є слова валюти); сторони customer і contractor — поля PartyDetails, clause (partyClause з роллю) і signature («Олена КОВАЛЬ»); цикл lines — №, назва, кількість, одиниця, ціна, знижка, податок, суми; інші поля проекту без перекриття ключів кіта (UI44, UI45, ADR-0087).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "UI45", "§11"],
  },
  "erp/docx-preview": {
    title: "Перегляд .docx",
    description:
      "DocxPreview: сам файл .docx (docx-preview, Apache-2.0) в iframe з sandbox без скриптів і CSP без мережі — вбудований HTML не малюється, посилання без адреси; аркуш стискається під ширину; новий файл під час малювання — у черзі, на аркуші лише останній; тло — тло застосунку в обох темах; стани idle, rendering, ready, failed. Лише лінивим чанком (UI44, ADR-0087).",
    status: "beta",
    demo: "documentGenerator",
    spec: ["UI44", "§9", "§10"],
  },
  "erp/print-requisites": {
    title: "Реквізити, логотип і печатка на аркуші",
    description:
      "PrintCompanyHeader — логотип і реквізити компанії; PrintRequisites — повна назва, ЄДРПОУ чи РНОКПП, ІПН платника ПДВ, IBAN групами й банк, адреса, телефон, пошта, сайт, «Платник ПДВ» чи «Не є платником ПДВ», порожній реквізит не друкується; PrintParties — сторони документа; PrintSignatures — посада й підпис директора, головний бухгалтер («Олена КОВАЛЬ» з ПІБ), печатка поверх підпису (stamp={false} — без неї). Сторони з lib/document-parties (UI45, ADR-0068): partyRequisiteLines — реквізити сторони рядками без порожніх, partyClause — «…, в особі …, що діє на підставі … (надалі «Замовник»)», ФОП без «в особі»; PrintPartyDetails — реквізити й підписи сторін колонками. Дані — профіль компанії lib/company, текст — мовою аркуша (PF08, ADR-0062).",
    status: "beta",
    demo: "print",
    spec: ["PF08", "UI45", "§11"],
  },
  "erp/print-document": {
    title: "Документ на аркуші",
    description:
      "PrintDocumentTitle — вид, номер і дата, «Сплатити до», у чернетки «(без номера)»; PrintWatermark — позначка навскіс «Чернетка» чи «Скасовано» на кожній сторінці (рішення власника 04.11.2026); PrintDocumentLines — №, назва, кількість, одиниця, ціна, знижка (є в рядках), податок (ставок більше однієї), сума; розділ із сумою своїх рядків (sectionSums), нотатка, «У документі немає рядків»; PrintDocumentTotals — підсумки сервера чи правила редактора (previewTotals, totalsRowsOf) за ставками, разом і «Всього на суму» прописом мовою аркуша, якщо є слова валюти (hasCurrencyWords) (PF08, ADR-0062).",
    status: "beta",
    demo: "print",
    spec: ["PF08", "UI05", "§11"],
  },
  "erp/print-sheet-blocks": {
    title: "Блоки аркуша",
    description:
      "Аркуш документа списком блоків із ключами (useSheetBlocks, PrintSheetBlocks): розширення додає свій блок — компонент проекту в слоті, ховає чи переставляє блок модуля; поля розширення на аркуші рядками «Підпис: значення» (PrintExtensionFields) і під назвою рядка (useSheetLineDetails) мовою документа, порожні не друкуються (PF08, ADR-0062, ADR-0086).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["PF08", "§11", "§14"],
  },
  "erp/numbering-preview": {
    title: "Перегляд наступного номера",
    description:
      "NumberingPreview: наступний номер для шаблону у формі, зокрема ще не збереженого, з лічильників сервера; вибір філії, коли номер має її код; скрінрідер чує номер після паузи в наборі; useNumberingIssueText — текст помилки шаблону для поля, перегляду й коду 422. Частина erp/numbering-series-form (PF03b, ADR-0058).",
    status: "beta",
    demo: "numbering",
    spec: ["PF03", "§8", "§10"],
  },
  "erp/confirm-dialog": {
    title: "Діалог підтвердження",
    description:
      "Три рівні видалення (SPEC §8.2): useUndoToast для зворотних дій, ConfirmDialog з кнопкою-наслідком, confirmWord для критичних дій; body — поле між описом і кнопками (причина дії); кнопка зайнята, поки триває дія.",
    status: "beta",
    demo: "forms",
    spec: ["§8.2"],
  },
  "erp/form": {
    title: "Форми",
    description:
      "Форми на react-hook-form + zod (ADR-0015): усе з erp/form-field і UnsavedChangesGuard (діалог у застосунку через роутер ra-core + beforeunload).",
    status: "beta",
    demo: "forms",
    spec: ["§8.2", "§8.3"],
  },
  "erp/form-field": {
    title: "Поле форми",
    description:
      "FormField на react-hook-form (підпис, підказка, помилка біля поля, aria, read-only), FormErrorSummary для довгих форм з переходом до поля, keepFieldFocus для кнопок. Без ra-core (ADR-0099); захист незбережених змін — erp/form.",
    status: "beta",
    demo: "forms",
    spec: ["§8.2", "§8.3"],
  },
  "erp/form-select": {
    title: "Вибір у формі",
    description:
      "FormSelect: одне значення з короткого списку для FormField чи без форми (тип, статус, варіант поля розширення); значення — рядок чи число (id з бази); «покинуто» — коли список закрили, ref — на кнопку поля; вибране значення, що зникло зі списку, лишається з поміткою «немає в списку» (missingLabel — його назва із запису, ADR-0124). Окремо від erp/form, щоб список не їхав у кожну сторінку з формою (ADR-0026); не тягне ні react-hook-form, ні ra-core (ADR-0099).",
    status: "beta",
    demo: "contacts",
    spec: ["§8.2", "§8.3"],
  },
  "erp/record-form": {
    title: "Форма запису в діалозі",
    description:
      "RecordFormDialog: створення й зміна запису модуля — поля списком із ключами (поля модуля й розширення), сітка на @container, зведення помилок, помилка сервера й полів поза формою над полями з фокусом, «Закрити без збереження?», захист незбережених змін (один на вкладені форми), порівняння при конфлікті з текстом полів, вкладені діалоги, фокус на кнопку, що відкрила (ADR-0026).",
    status: "beta",
    demo: "contacts",
    spec: ["§7", "§8.2", "§8.3", "§9", "§10"],
  },
  "erp/record-form-page": {
    title: "Форма запису на сторінці",
    description:
      "RecordFormPage: той самий useRecordForm і ті самі поля, що в RecordFormDialog, на сторінці з липкою панеллю збереження: зведення помилок, помилка над формою, порівняння при конфлікті, захист незбережених змін, режим лише для читання; RecordFormFrame — та сама рамка з полями й своїми блоками дітьми (рядки документа) і смугою причини режиму читання (PF11, ADR-0047, ADR-0086).",
    status: "beta",
    demo: "dictionariesModule",
    spec: ["PF11", "§8.2", "§8.3", "§10"],
  },
  "erp/save-bar": {
    title: "Липка панель збереження",
    description:
      "SaveBar: стан форми живим регіоном, «Скасувати зміни» з підтвердженням, «Зберегти», який ніколи не вимикається; липне до низу екрана, на телефоні над нижньою панеллю, не перекриває елемент у фокусі (PF11, ADR-0047).",
    status: "beta",
    demo: "forms",
    spec: ["PF11", "§8.3", "§9", "§10"],
  },
  "erp/repeating-row-actions": {
    title: "Кнопки повторюваного рядка",
    description:
      "RepeatingRowActions: підняти, опустити й вилучити рядок erp/repeating-rows; неактивні лишаються у фокусі, утримана клавіша не вилучає наступні рядки. RepeatingRowMenu — ті самі дії й «Вставити… нижче» для кожного виду рядка одним меню, у голови групи — перенесення групи цілком вище й нижче, дія після закриття меню, фокус веде список (ADR-0060, ADR-0064).",
    status: "beta",
    demo: "forms",
    spec: ["UI42", "§8.2", "§10"],
  },
  "erp/repeating-rows-list": {
    title: "Список повторюваних рядків",
    description:
      "RepeatingRowsList: підписи колонок над таблицею й рядки erp/repeating-rows — усі або віртуальний список, який передає форма (erp/repeating-rows-virtual) і який сам малює всі рядки до virtualRows.from, тож решта форм не завантажує TanStack Virtual; перший рядок із помилкою й рядок, куди йде фокус далеко від екрана, лишаються в DOM. RepeatingRowItem — рядок, що перемальовується лише зі своїми пропсами, useRowHandlers — стабільні дії рядків (ADR-0060, ADR-0064).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI42", "UI05", "§9", "§10", "§18.1"],
  },
  "erp/repeating-rows-virtual": {
    title: "Віртуальні повторювані рядки",
    description:
      "VirtualRowsList: у DOM лише рядки erp/repeating-rows на екрані й поруч, прокручується сторінка (hooks/use-window-rows); рядок каже скрінрідеру своє місце й кількість рядків; до порога й у вкладеній прокрутці малюються всі рядки, а на порозі рядки на екрані не перемонтовуються. Підключається опцією RepeatingRows.virtualRows (ADR-0060).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI42", "UI05", "§9", "§10", "§18.5"],
  },
  "erp/repeating-rows-groups": {
    title: "Групи повторюваних рядків",
    description:
      "groupHeadsOf, rowGroupFlags, rowGroupMove: рядок-голова відкриває групу до наступної голови, група міняється місцями із сусідньою переносами рядків по одному (кожен зберігає ключ і стан, переноситься менша група); рядки до першої голови з місця не рушають. Частина erp/repeating-rows (UI05d, ADR-0064).",
    status: "beta",
    demo: "documentForm",
    spec: ["UI42", "UI05"],
  },
  "erp/repeating-rows": {
    title: "Повторювані рядки",
    description:
      "RepeatingRows: група полів форми на useFieldArray: додати, вилучити з «Повернути», змінити порядок кнопками, межі рядків, помилка всієї групи, фокус після кожної дії, оголошення для скрінрідера, таблиця на широкому контейнері (з 32rem чи для багатьох полів з 56rem, tableFrom) і картки на вузькому, лише для читання; дії рядка кнопками чи одним меню з вставкою нижче (rowActions), інші види рядків (extraKinds), підписи колонок над таблицею (columnHeader), рядок перемальовується лише зі своїми пропсами, віртуальні рядки опцією virtualRows з erp/repeating-rows-virtual; групи рядків (groups): меню голови переносить групу цілком, фокус іде за нею; handleRef.focusRow — фокус у рядок поза екраном; toolbar під назвою групи (UI42, ADR-0047, ADR-0060, ADR-0064).",
    status: "beta",
    demo: "forms",
    spec: ["UI42", "§8.2", "§8.3", "§9", "§10"],
  },
  "erp/key-value-field": {
    title: "Поле «ключ–значення»",
    description:
      "KeyValueField на erp/repeating-rows: пари ключ і значення, підписи колонок, порожній стан, межа рядків, лише для читання; перевірка й перетворення на об'єкт запиту — lib/key-value (UI42, ADR-0047).",
    status: "beta",
    demo: "forms",
    spec: ["UI42", "§8.3", "§9", "§10"],
  },
  "erp/extension-field-input": {
    title: "Поле розширення у формі",
    description:
      "Поле вводу кіта за типом поля розширення (текст, число, дата, список, так/ні прапорцем, запис із довідника — erp/record-picker) і useExtensionForm — поля розширення як елементи форми модуля, підписи й підказки мовою інтерфейсу, зміна поля модуля без заміни (ADR-0020, ADR-0026).",
    status: "beta",
    demo: "contacts",
    spec: ["§8.3", "§11", "§17", "PF09"],
  },
  "erp/ua-id-input": {
    title: "Поле ідентифікатора UA",
    description:
      "ЄДРПОУ, РНОКПП, ІПН ПДВ, IBAN з маскою (react-number-format); значення без пробілів; тексти помилок — uaIdIssueKey.",
    status: "beta",
    demo: "formats",
    spec: ["LC12", "§8.3"],
  },
  "erp/phone-input": {
    title: "Поле телефону",
    description:
      "Вибір країни (без РФ і РБ за замовчуванням) + маска; значення в E.164; номер без «+» — український.",
    status: "beta",
    demo: "formats",
    spec: ["LC12", "§8.3"],
  },
  "ui/alert-dialog": {
    title: "Діалог-попередження",
    description:
      "Base UI AlertDialog: не закривається кліком поза ним; основа ConfirmDialog. Довгий вміст прокручується.",
    status: "beta",
    demo: "forms",
  },
  "ui/alert": {
    title: "Повідомлення",
    description:
      "Банер у потоці сторінки; варіанти статусів — soft-тло + *-foreground.",
    status: "beta",
    demo: "states",
    spec: ["§6.3"],
  },
  "ui/avatar": {
    title: "Аватар",
    description: "Фото або ініціали; групи аватарів.",
    status: "beta",
    demo: "appearance",
  },
  "ui/badge": {
    title: "Бейдж",
    description:
      "Мітки й статуси: soft-тло + *-foreground (success, warning, info, destructive).",
    status: "beta",
    demo: "primitives",
    spec: ["§6.3"],
  },
  "ui/breadcrumb": {
    title: "Хлібні крихти",
    description: "Шлях до сторінки; підписи для скрінрідера мовою інтерфейсу.",
    status: "beta",
    demo: "appearance",
    spec: ["§7"],
  },
  "ui/button": {
    title: "Кнопка",
    description:
      "Усі варіанти; висота з токенів щільності; зона натиску ≥ 44 px; «недоступно з поясненням».",
    status: "beta",
    demo: "primitives",
    spec: ["§6.5", "§8.4"],
  },
  "ui/calendar": {
    title: "Календар",
    description:
      "react-day-picker 10 на токенах erp-ui: локаль за мовою інтерфейсу, тиждень з понеділка й номери ISO, один день чи діапазон, вибір у forced-colors.",
    status: "beta",
    demo: "fields",
    spec: ["UI39", "§11"],
  },
  "ui/card": {
    title: "Картка",
    description: "Контейнер секції з заголовком, описом, діями й підвалом.",
    status: "beta",
    demo: "primitives",
  },
  "ui/checkbox": {
    title: "Прапорець",
    description:
      "Checkbox на Base UI зі зоною натиску ≥ 24 px; неактивна приглушена, лише для перегляду (readOnly) — у порядку Tab, рамка пунктиром, позначена сіра (ADR-0033).",
    status: "beta",
    demo: "primitives",
  },
  "ui/dialog": {
    title: "Діалог",
    description: "Модальне вікно; кнопки називають наслідок (SPEC §8.2).",
    status: "beta",
    demo: "primitives",
    spec: ["§8.2"],
  },
  "ui/dropdown-menu": {
    title: "Меню",
    description:
      "Випадне меню на Base UI: пункти, перемикачі, прапорці, підменю.",
    status: "beta",
    demo: "appearance",
  },
  "ui/context-menu": {
    title: "Контекстне меню",
    description:
      "Base UI ContextMenu: меню правим кліком, на дотику — довгим натиском; пункти, перемикачі, прапорці, підменю, як у ui/dropdown-menu. Лише повторює дії видимої кнопки «⋯»: скрінрідер про нього не скаже (ADR-0118).",
    status: "beta",
    demo: "selection",
    spec: ["§10"],
  },
  "ui/empty": {
    title: "Порожній блок",
    description: "Основа станів сторінки: іконка, заголовок, опис, дії.",
    status: "beta",
    demo: "states",
    spec: ["§8.1"],
  },
  "ui/field": {
    title: "Поле форми",
    description: "Підпис, опис і помилка поля; групи й набори полів.",
    status: "beta",
    demo: "primitives",
    spec: ["§8.3"],
  },
  "ui/input": {
    title: "Поле вводу",
    description:
      "Висота з токена щільності; read-only відрізняється від disabled.",
    status: "beta",
    demo: "primitives",
    spec: ["§8.3"],
  },
  "ui/combobox": {
    title: "Комбобокс",
    description:
      "Поле з пошуком по списку (Base UI Combobox): довідники, часові пояси; чипи для кількох значень.",
    status: "beta",
    demo: "profile",
  },
  "ui/slider": {
    title: "Повзунок",
    description:
      "Base UI Slider: доріжка з контрастом 3:1, доступна назва й текст значення для скрінрідера.",
    status: "beta",
    demo: "profile",
  },
  "ui/progress": {
    title: "Прогрес",
    description:
      "Base UI Progress: доріжка й індикатор із плавною шириною (токени руху), невизначений стан (value=null), текст значення для скрінрідера.",
    status: "beta",
    demo: "data",
    spec: ["§8.2"],
  },
  "ui/input-otp": {
    title: "Поле коду",
    description:
      "Клітинки одноразового коду на input-otp: одне справжнє поле, автозаповнення з SMS, вставка, висота з токена щільності.",
    status: "beta",
    demo: "login",
  },
  "ui/input-group": {
    title: "Група поля",
    description:
      "Поле з адонами: іконка, спінер перевірки, замок «редагує інший».",
    status: "beta",
    demo: "primitives",
    spec: ["§8.3"],
  },
  "ui/kbd": {
    title: "Клавіша",
    description: "Позначення клавіш і поєднань (Ctrl K).",
    status: "beta",
    demo: "appearance",
  },
  "ui/label": {
    title: "Підпис",
    description: "Підпис поля над контролом.",
    status: "beta",
    demo: "primitives",
  },
  "ui/popover": {
    title: "Спливна панель",
    description: "Popover на Base UI з заголовком і описом.",
    status: "beta",
    demo: "appearance",
  },
  "ui/select": {
    title: "Список вибору",
    description:
      "Select на Base UI; висота з токена щільності; значення міняє лише людина: зниклий зі списку пункт його не змінює (ADR-0124).",
    status: "beta",
    demo: "primitives",
  },
  "ui/separator": {
    title: "Розділювач",
    description: "Горизонтальна чи вертикальна лінія.",
    status: "beta",
    demo: "primitives",
  },
  "ui/sheet": {
    title: "Шторка",
    description: "Бічна чи нижня панель (фільтри, редактори на телефоні).",
    status: "beta",
    demo: "primitives",
    spec: ["§9", "UI38"],
  },
  "ui/sidebar": {
    title: "Сайдбар",
    description:
      "Основа оболонки: розгорнутий, вузька панель з іконками, шторка на телефоні; пункти з токенів щільності, Ctrl+B поза полями вводу.",
    status: "beta",
    demo: "appearance",
    spec: ["§7", "§9"],
  },
  "ui/skeleton": {
    title: "Скелетон",
    description:
      "Заглушка контенту під час першого завантаження (лише в контейнерах).",
    status: "beta",
    demo: "primitives",
    spec: ["§8.1", "§8.2"],
  },
  "ui/sonner": {
    title: "Тости",
    description:
      "Сповіщення sonner; тема з <html>; 8 с і кнопка закриття; тостам із «Скасувати» задавайте duration: Infinity, щоб не зникали самі.",
    status: "beta",
    demo: "primitives",
    spec: ["§8.2", "PF10"],
  },
  "ui/spinner": {
    title: "Спінер",
    description: "Індикатор очікування з підписом для скрінрідера.",
    status: "beta",
    demo: "primitives",
    spec: ["§8.2"],
  },
  "ui/switch": {
    title: "Перемикач",
    description: "Switch на Base UI зі зоною натиску ≥ 24 px.",
    status: "beta",
    demo: "primitives",
  },
  "ui/table": {
    title: "Таблиця",
    description:
      "Проста таблиця; рядки з токена щільності; прокрутка доступна з клавіатури.",
    status: "beta",
    demo: "primitives",
    spec: ["§9", "§10"],
  },
  "ui/tabs": {
    title: "Вкладки",
    description: "Вкладки на Base UI (вкладки-статуси списків).",
    status: "beta",
    demo: "primitives",
  },
  "ui/textarea": {
    title: "Багаторядкове поле",
    description: "Textarea з автовисотою.",
    status: "beta",
    demo: "primitives",
  },
  "ui/tooltip": {
    title: "Підказка",
    description: "Tooltip; пояснює недоступні дії (SPEC §8.4).",
    status: "beta",
    demo: "primitives",
    spec: ["§8.4"],
  },
}

/** Файли шару токенів у проекті. */
const TOKEN_FILES = [
  { path: "registry/tokens/app.css", target: "~/src/index.css" },
  { path: "design/themes.css", target: "~/src/styles/erp-ui/themes.css" },
  { path: "registry/tokens/base.css", target: "~/src/styles/erp-ui/base.css" },
  {
    path: "registry/tokens/no-default-colors.css",
    target: "~/src/styles/erp-ui/no-default-colors.css",
  },
]

/** Довідки скіла за темами (ADR-0089): ядро `SKILL.md` називає кожну, `pnpm check:docs` звіряє з текою. */
const SKILL_REFERENCES = [
  "app",
  "basics",
  "data",
  "documents",
  "documents-money",
  "documents-print",
  "forms",
  "kit",
  "lists",
  "module-notes",
  "modules",
  "record",
  "rights",
]

const CLAUDE_FILES = [
  {
    path: "registry/claude/skills/erp-ui/SKILL.md",
    target: "~/.claude/skills/erp-ui/SKILL.md",
  },
  ...SKILL_REFERENCES.map((name) => ({
    path: `registry/claude/skills/erp-ui/references/${name}.md`,
    target: `~/.claude/skills/erp-ui/references/${name}.md`,
  })),
  {
    path: "registry/claude/CLAUDE.project.md",
    target: "~/docs/erp-ui/CLAUDE.project.md",
  },
  { path: "docs/SPEC.md", target: "~/docs/erp-ui/SPEC.md" },
  { path: "docs/CATALOG.md", target: "~/docs/erp-ui/CATALOG.md" },
  // У `registry/`, а не в `docs/`: команда кіта старших версій бере з локальної копії лише свій перелік шляхів.
  { path: "registry/docs/API.md", target: "~/docs/erp-ui/API.md" },
  {
    path: "registry/docs/norm/rights.md",
    target: "~/docs/erp-ui/norm/rights.md",
  },
]

/** Команда кіта в проекті (ADR-0029): оновлення однією командою й перевірка файлів кіта. */
const KIT_TOOL_FILES = [
  {
    path: "registry/tools/erp-ui-kit.mjs",
    target: "~/scripts/erp-ui-kit.mjs",
  },
  {
    path: "registry/tools/erp-ui-kit-lib.mjs",
    target: "~/scripts/erp-ui-kit-lib.mjs",
  },
  {
    path: "registry/tools/erp-ui-kit-deps.mjs",
    target: "~/scripts/erp-ui-kit-deps.mjs",
  },
  {
    path: "registry/tools/erp-ui-kit-manifest.mjs",
    target: "~/scripts/erp-ui-kit-manifest.mjs",
  },
  {
    path: "registry/tools/erp-ui-kit-changelog.mjs",
    target: "~/scripts/erp-ui-kit-changelog.mjs",
  },
]

/** «Лише токени» в коді проекту (ADR-0089): той самий файл перевіряє й кіт у `pnpm lint`. */
const CHECK_TOKENS_FILES = [
  {
    path: "registry/tools/erp-ui-check-tokens.mjs",
    target: "~/scripts/erp-ui-check-tokens.mjs",
  },
]

/** Перевірка бекенду (ADR-0126): файли копіюються як є, спільні файли кіта — з їхніх імпортів. */
const CONFORMANCE_FILES = [
  "conformance",
  "conformance-access",
  "conformance-admin",
  "conformance-bulk",
  "conformance-ceiling",
  "conformance-company",
  "conformance-concurrent",
  "conformance-cookies",
  "conformance-creates",
  "conformance-credits",
  "conformance-documents",
  "conformance-driver",
  "conformance-exchange",
  "conformance-graph",
  "conformance-groups",
  "conformance-http",
  "conformance-impersonation",
  "conformance-integrations",
  "conformance-invitations",
  "conformance-joining",
  "conformance-journal",
  "conformance-lines",
  "conformance-links",
  "conformance-lists",
  "conformance-locked-documents",
  "conformance-messages",
  "conformance-numbering",
  "conformance-owner",
  "conformance-people",
  "conformance-periods",
  "conformance-pins",
  "conformance-platform",
  "conformance-profile",
  "conformance-program",
  "conformance-closed",
  "conformance-rates",
  "conformance-records",
  "conformance-rights",
  "conformance-roles",
  "conformance-scenario",
  "conformance-seed",
  "conformance-session",
  "conformance-settlements",
  "conformance-team",
  "conformance-tokens",
  "conformance-totals",
].map((name) => ({
  path: `registry/tools/conformance/${name}.ts`,
  target: `~/src/conformance/erp-ui/${name}.ts`,
}))

/**
 * Модулі (шар 5, ADR-0025): ключ — `modules/<ID>-<назва>`, файли — уся тека
 * `registry/modules/<ID>-<назва>/` (у проекті — `src/modules/…`), спільні елементи — з імпортів.
 */
export const MODULE_ITEMS = {
  "modules/A1-company": {
    title: "Компанія й валюти (A1)",
    description:
      "Модуль: картка компанії на Object Page з вкладками «Реквізити», «Логотип і печатка», «Філії», «Локалізація» (базова валюта, мова, часовий пояс, початок фінансового року) й історією; валюти компанії й таблиця курсів на List Report (фільтри за валютою, датою й джерелом, форми в діалозі, один курс на дату, курс із зовнішнього джерела лише для перегляду); контракт, моки зі сценаріями й курсом на дату для моків документів у валюті (rateOn, ADR-0071), фікстури, рядки uk/en; фабрика createCompanyModule з маршрутами, навігацією й правами, тип розширення CompanyExtension (ADR-0020, ADR-0025, ADR-0043).",
    status: "beta",
    demo: "companyModule",
    spec: ["§7", "§14", "§17", "A1", "PF02"],
    docs: [
      "Модуль A1 встановлено в src/modules/A1-company. Файли модуля не правте: зміни під клієнта — у src/extensions/A1-company.ts (тип CompanyExtension).",
      "1) createCompanyModule({ basePath, extension }) з @/modules/A1-company: routes — у роутер, nav — у навігацію (пункт з access — лише тому, хто має це право).",
      "2) Моки: createCompanyMocks({ extension, companies }) з @/modules/A1-company/mocks — handlers у setupWorker після createPlatformHandlers.",
      "3) Права ролей: company (update), currencies (read, create, update), exchange-rates (read, create, update, delete). Докладно — src/modules/A1-company/README.md.",
    ].join("\n"),
  },
  "modules/N5-notifications": {
    title: "Сповіщення (N5)",
    description:
      "Модуль: сторінка «Сповіщення» (усі й непрочитані, позначки, «Прочитати все», «Показати ще») і «Налаштування сповіщень» (події й канали, тихі години, push на цьому пристрої); контракт lib/notifications, lib/notification-settings і підписки lib/web-push, фоновий файл public/erp-ui-push-sw.js, моки платформи зі сценаріями ресурсу notifications, фікстури, рядки uk/en; фабрика createNotificationsModule з маршрутами й навігацією, тип розширення NotificationsExtension (ADR-0013, ADR-0014, ADR-0020, ADR-0025, ADR-0046).",
    status: "beta",
    demo: "notificationsModule",
    spec: ["§7", "§14", "§17", "N5", "PF10", "PF19", "UI02"],
    docs: [
      "Модуль N5 встановлено в src/modules/N5-notifications, фоновий файл web push — у public/erp-ui-push-sw.js. Файли модуля не правте: зміни під клієнта — у src/extensions/N5-notifications.ts (тип NotificationsExtension).",
      "1) createNotificationsModule({ basePath, extension }) з @/modules/N5-notifications: routes — у роутер, nav — у навігацію.",
      "2) У топбарі — <InboxBell onNavigate onShowAll /> з @/components/erp/notification-inbox: дзвіник, лічильник у вкладці, реакція на push.",
      "3) Моки: createNotificationsMocks({ users }) з @/modules/N5-notifications/mocks — seeds в inboxSeeds createPlatformHandlers. Докладно — src/modules/N5-notifications/README.md.",
    ].join("\n"),
  },
  "modules/N1-timeline": {
    title: "Стрічка запису (N1)",
    description:
      "Модуль: сторінка «Мої справи» (заплановані дії людини через усі записи, вкладки за терміном, виконати, змінити, скасувати в рядку, «Показати ще») і стрічка на картках через слот aside; контракт lib/timeline і адреса GET /me/activities, моки зі сценаріями ресурсу timeline, фікстури, рядки uk/en; фабрика createTimelineModule з маршрутом, навігацією, компонентом Timeline і слотом aside, тип розширення TimelineExtension: вимкнути повідомлення, файли, підписників, дії, сторінку (ADR-0020, ADR-0025, ADR-0053, ADR-0054).",
    status: "beta",
    demo: "timelineModule",
    spec: ["§7", "§14", "§17", "N1", "PF05", "UI01"],
    docs: [
      "Модуль N1 встановлено в src/modules/N1-timeline. Файли модуля не правте: зміни під клієнта — у src/extensions/N1-timeline.ts (тип TimelineExtension).",
      "1) createTimelineModule({ basePath, extension }) з @/modules/N1-timeline: routes — у роутер, nav — у навігацію.",
      "2) На картку стрічку ставить проект: aside: timelineModule.aside у розширенні модуля картки чи <timelineModule.Timeline resource id /> на своїй. Без цього картка не робить запитів стрічки.",
      "3) Проект без пошти: card: { messages: false }. Бекенд без GET /me/activities: myActivities: false.",
      "4) Моки: createTimelineMocks({ targets, seeds }) з @/modules/N1-timeline/mocks — handlers у setupWorker після createPlatformHandlers. Докладно — src/modules/N1-timeline/README.md.",
    ].join("\n"),
  },
  "modules/A6-dictionaries": {
    title: "Довідники (A6)",
    description:
      "Модуль: п'ять довідників на List Report (податки, одиниці виміру, умови оплати з частинами оплати, теги, причини з видами), форми в діалозі, вимкнення в рядку з «Скасувати», зовнішні коди значення; сторінка «Типові значення» з липкою панеллю збереження; контракт, моки зі сценаріями, фікстури, рядки uk/en; фабрика createDictionariesModule з маршрутами, навігацією й правами, тип розширення DictionariesExtension (ADR-0020, ADR-0025, ADR-0047).",
    status: "beta",
    demo: "dictionariesModule",
    spec: ["§7", "§14", "§17", "A6", "PF11", "UI42"],
    docs: [
      "Модуль A6 встановлено в src/modules/A6-dictionaries. Файли модуля не правте: зміни під клієнта — у src/extensions/A6-dictionaries.ts (тип DictionariesExtension).",
      "1) createDictionariesModule({ basePath, extension }) з @/modules/A6-dictionaries: routes — у роутер, nav — у навігацію (пункт з access — лише тому, хто має це право).",
      "2) Моки: createDictionariesMocks({ extension, companies }) з @/modules/A6-dictionaries/mocks — handlers у setupWorker після createPlatformHandlers.",
      "3) Права ролей: taxes, units, payment-terms, tags, reasons (read, create, update), dictionary-defaults (read, update). Докладно — src/modules/A6-dictionaries/README.md.",
    ].join("\n"),
  },
  "modules/A4-import-export": {
    title: "Імпорт і експорт (A4)",
    description:
      "Модуль: цілі імпорту й експорту (контакти й організації B1, довідники A6, свої цілі проекту) з діями за правами, майстер імпорту на адресі цілі, експорт у файл із тими самими назвами колонок, історія запусків на List Report (фільтри цілі й стану, подробиці з причинами невдач); контракт import-runs, моки зі сценаріями, фікстури, рядки uk/en; фабрика createImportExportModule з маршрутами, навігацією й правами, тип розширення ImportExportExtension (ADR-0020, ADR-0025, ADR-0049, ADR-0050).",
    status: "beta",
    demo: "importExportModule",
    spec: ["§7", "§14", "§17", "A4", "PF07", "UI11"],
    docs: [
      "Модуль A4 встановлено в src/modules/A4-import-export. Файли модуля не правте: зміни під клієнта — у src/extensions/A4-import-export.ts (тип ImportExportExtension).",
      "1) createImportExportModule({ basePath, extension }) з @/modules/A4-import-export: routes — у роутер, nav — у навігацію (пункт з access — лише тому, хто має це право).",
      "2) Цілі без модуля в проекті сховайте: extension.targets.hide. Свої цілі: extension.targets.add.",
      "3) Моки: createImportExportMocks({ companies, targets }) з @/modules/A4-import-export/mocks, ціль — importTargetMock({ resource, db }): handlers у setupWorker після createPlatformHandlers.",
      "4) Права ролей: import-runs (read, read:own). Імпорт цілі — <ресурс>:create і для оновлення <ресурс>:update, експорт — <ресурс>:read. Докладно — src/modules/A4-import-export/README.md.",
    ].join("\n"),
  },
  "modules/A5-audit": {
    title: "Аудит та історія (A5)",
    description:
      "Модуль: журнал аудиту компанії (пошук, розділ, період, подробиці з різницею значень, експорт CSV) і перехід із рядка події до шухляди історії запису; контракт журналу lib/audit, моки платформи зі сценаріями ресурсу audit, фікстури, рядки uk/en; фабрика createAuditModule з маршрутом, навігацією й правом, тип розширення AuditExtension (ADR-0013, ADR-0020, ADR-0025, ADR-0045).",
    status: "beta",
    demo: "auditModule",
    spec: ["§7", "§14", "§17", "A5"],
    docs: [
      "Модуль A5 встановлено в src/modules/A5-audit. Файли модуля не правте: зміни під клієнта — у src/extensions/A5-audit.ts (тип AuditExtension).",
      "1) createAuditModule({ basePath, extension }) з @/modules/A5-audit: routes — у роутер, nav — у навігацію (пункт із access — лише тому, хто має це право).",
      "2) Моки: createAuditMocks({ companies }) з @/modules/A5-audit/mocks — seeds в auditSeeds createPlatformHandlers.",
      "3) Право ролей: audit (read). Докладно — src/modules/A5-audit/README.md.",
    ].join("\n"),
  },
  "modules/A2-users": {
    title: "Користувачі й ролі (A2)",
    description:
      "Модуль: люди компанії на List Report (вкладки за статусом з лічильниками, фільтри «Роль» і «Другий крок», пошук за ім'ям чи email, розмір сторінки) і картка на Object Page з вкладками «Доступ» (стан, другий крок, вийти всюди, скинути другий крок, заблокувати й розблокувати), «Ролі», «Сесії» й «Історія»; «Увійти як…» у шапці; «Ролі й права» — список ролей і права вибраної поруч, роль в адресі (?role=), нова, копія, видалення зі «стелею», пункт навігації з правом roles:read (ADR-0033); контракт users з довідником для полів-записів інших модулів (ім'я та email для кожного в компанії), моки поверх користувачів мок-сервера входу, фікстури колег uk/en, рядки uk/en; фабрика createUsersModule з маршрутами, навігацією й правами, тип розширення UsersExtension (ADR-0020, ADR-0025, ADR-0031, ADR-0033).",
    status: "beta",
    demo: "usersModule",
    spec: ["§7", "§14", "§17", "A2", "PF01"],
    docs: [
      "Модуль A2 встановлено в src/modules/A2-users. Файли модуля не правте: зміни під клієнта — у src/extensions/A2-users.ts (тип UsersExtension).",
      "1) createUsersModule({ basePath, extension, homePath }) з @/modules/A2-users: routes — у роутер, nav — у навігацію (пункт з access — лише тому, хто має це право).",
      "2) Моки: createUsersMocks({ extension }) з @/modules/A2-users/mocks — handlers у setupWorker після createPlatformHandlers; колеги для демо — createUsersFixtures({ company, roles }) з @/modules/A2-users/fixtures у users і accountSeeds createPlatformHandlers.",
      "3) Права ролей: users (read, create, update, impersonate), roles (read, update). Докладно — src/modules/A2-users/README.md.",
    ].join("\n"),
  },
  "modules/I1-tasks": {
    title: "Проекти й задачі (I1)",
    description:
      "Модуль: проекти й задачі. Список задач на List Report з поданнями «Дошка» (етапи колонками, перенесення, швидке створення, «Скасовано» згорнута), «Таблиця» і «Календар» (задача на дні строку, перенесення змінює строк), вкладки «Відкриті», «Мої», «Особисті», «Усі», фільтри «Проект», «Відповідальний» і «Віха»; картки задачі й проекту на Object Page зі стрічкою зі слота aside; віхи й задачі проекту в його картці; форми в діалозі з полями розширення, повтором і конфліктом 409; кошик задач і проектів. Особиста задача — без проекту: її бачить і змінює лише відповідальний, і сервер нікому іншому її не віддає; прострочення — за днем компанії. Повтор задачі: наступну задачу створює сервер, коли поточну закрили, лише раз. Контракт, моки зі сценаріями, фікстури uk/en, рядки uk, en, ru, de; фабрика createTasksModule, тип розширення TasksExtension (ADR-0020, ADR-0039, ADR-0095, ADR-0114, ADR-0115).",
    status: "beta",
    demo: "tasksModule",
    spec: ["§7", "§14", "§17", "I1", "N6", "UI07", "UI08", "UI41"],
    docs: [
      "Модуль I1 встановлено в src/modules/I1-tasks. Файли модуля не правте: зміни під клієнта — у src/extensions/I1-tasks.ts (тип TasksExtension).",
      "1) createTasksModule({ basePath, extension }) з @/modules/I1-tasks: routes — у роутер, nav — у навігацію.",
      "2) Моки: createTasksMocks({ extension, trash }) з @/modules/I1-tasks/mocks — handlers у setupWorker; trash: { bin } — кошик застосунку (createTrashMocks з @/lib/mock-trash).",
      "3) Права ролей: tasks, projects (read, create, update, delete; :own — лише свої). Особисту задачу (без проекту) сервер віддає лише відповідальному. Наступну задачу повтору створює сервер, коли задачу закрили (nextTaskId). Докладно — src/modules/I1-tasks/README.md.",
    ].join("\n"),
  },
  "modules/B2-deals": {
    title: "Ліди й угоди (B2)",
    description:
      "Модуль: ліди й угоди. Список угод на List Report з поданнями «Дошка» (воронка: стадії «Нова», «Переговори», «Пропозиція», «Виграно», «Програно» колонками, закриті згорнуті, сума колонки у валюті компанії від сервера, перенесення зі зміною стадії й версією, 409 — порівняння з «Перемістити в «…»» і «Залишити як є», швидке створення, у «Програно» — лише з причиною з довідника A6), «Таблиця» і «Прогноз» (відкриті угоди за місяцем закриття: кількість, сума й зважена сума за ймовірністю стадії), вкладки «Відкриті», «Мої», «Виграні», «Програні», «Усі», фільтри «Клієнт» і «Відповідальний»; список лідів (вкладки «Відкриті», «Мої», «Кваліфіковані», «Відхилені», «Усі», фільтри «Джерело» й «Відповідальний», пошук за іменем чи компанією); картки угоди й ліда на Object Page зі стрічкою зі слота aside; конвертація ліда в контакт, компанію й угоду одним запитом без дубліката при повторі; пропозиція з угоди; форми окремими чанками в діалозі з полями розширення й конфліктом 409; кошик угод і лідів. Одна воронка, сума угоди в мінорних одиницях базової валюти компанії; клієнт угоди — ресурс клієнтів проекту (organizations модуля B1 за замовчуванням); прострочене закриття — за днем компанії. Контракт, моки зі сценаріями, фікстури uk/en, рядки uk, en, ru, de; фабрика createDealsModule, тип розширення DealsExtension (ADR-0020, ADR-0039, ADR-0095, ADR-0116, ADR-0117).",
    status: "beta",
    demo: "dealsModule",
    spec: ["§7", "§14", "§17", "B2", "UI07"],
    docs: [
      "Модуль B2 встановлено в src/modules/B2-deals. Файли модуля не правте: зміни під клієнта — у src/extensions/B2-deals.ts (тип DealsExtension).",
      "1) createDealsModule({ basePath, extension, clients, contacts, quotes }) з @/modules/B2-deals: routes — у роутер, nav — у навігацію; clients — ресурс клієнтів угоди й адреса їхньої картки (за замовчуванням organizations без посилання); contacts — ресурс контактів для конвертації ліда (за замовчуванням contacts); quotes: { href } — адреса картки пропозиції, без неї кнопки «Створити пропозицію» немає; lostReasonKind — вид причин програшу A6 (за замовчуванням reject).",
      "2) Моки: createDealsMocks({ extension, trash, reasons, conversion, quotes }) з @/modules/B2-deals/mocks — handlers у setupWorker; trash: { bin } — кошик застосунку (createTrashMocks з @/lib/mock-trash); reasons — довідник причин A6, conversion — цілі конвертації (leadConversionTarget для контактів і клієнтів), quotes — mockCreatedDocument зі сховищем пропозицій.",
      "3) Права ролей: deals (read, create, update, delete, quote), leads (read, create, update, delete, convert); :own — лише свої. Конвертація — POST /leads/conversions з requestId, пропозиція — POST /deals/:id/quote, прогноз — GET /deals/forecast. Сума угоди — мінорні одиниці базової валюти компанії; стадію змінює PATCH з version. Докладно — src/modules/B2-deals/README.md.",
    ].join("\n"),
  },
  "modules/B1-contacts": {
    title: "Контакти й компанії (B1)",
    description:
      "Модуль: організації (юрособа, ФОП) з реквізитами, адресами й рахунками, контакти — представники й приватні особи, сегменти. Списки на List Report (вкладки, фільтри, закріплення, розмір сторінки), картки на Object Page (вкладки в адресі, історія), вибір організації контакту з пошуком на сервері; форми створення й зміни організації й контакту в діалозі з полями розширення, «Створити…» організацію з форми контакту, конфлікт 409 з порівнянням; сегменти мультивибором у формах і довідник сегментів (назва не повторюється); адреси й банківські рахунки в картці організації (додати, змінити, зробити основним, видалити; PATCH колекції з version, IBAN з контрольними цифрами); контракт, моки зі сценаріями, фікстури uk/en, рядки uk/en; фабрика createContactsModule з маршрутами, навігацією й правами, тип розширення ContactsExtension (зокрема сховати рядки «Подробиць» і журнал картки для бекенду без них) (ADR-0020, ADR-0025, ADR-0027, ADR-0028).",
    status: "beta",
    demo: "contacts",
    spec: ["§7", "§14", "§17"],
    docs: [
      "Модуль B1 встановлено в src/modules/B1-contacts. Файли модуля не правте: зміни під клієнта — у src/extensions/B1-contacts.ts (тип ContactsExtension).",
      "1) createContactsModule({ basePath, extension }) з @/modules/B1-contacts: routes — у роутер, nav — у навігацію.",
      "2) Моки: createContactsMocks({ extension, trash }) з @/modules/B1-contacts/mocks — handlers у setupWorker; trash: { bin } — кошик застосунку (createTrashMocks з @/lib/mock-trash, його handlers теж у setupWorker).",
      "3) Права ролей: contacts, organizations, segments (read, create, update, delete). Докладно — src/modules/B1-contacts/README.md.",
    ].join("\n"),
  },
  "modules/B3-sales": {
    title: "Пропозиції й замовлення (B3)",
    description:
      "Модуль, розділи «Пропозиції» й «Замовлення» на спільних сторінках документа продажу: список на List Report (вкладки за статусом, фільтри «Клієнт» і «Дата», пошук за номером чи клієнтом, позначка минулої другої дати — «Термін минув» у надісланої пропозиції, «Прострочено» в підтвердженого замовлення; масові дії графа й «Видалити» чернетки зі звітом про невдалі), картка на Object Page (номер, етапи, панель дій графа: пропозиція — «Надіслати», «Клієнт прийняв», «Клієнт відхилив», замовлення — «Підтвердити», «Позначити виконаним»; «Скасувати» з причиною, «Виправити»; «Видалити чернетку»; «Створити замовлення» з прийнятої пропозиції — чернетка з клієнтом і рядками, зв'язок «на підставі», повторно — неактивне з причиною й посиланням на замовлення, пропозицію із замовленням не скасувати; «Копіювати» — заповнена форма, документ лише після збереження; «Виставити рахунок» із замовлення, коли проект підключив модуль K2 (invoices), один рахунок на замовлення; рядки лише для читання з підсумками сервера; потік документів; історія чи стрічка зі слота), форма на сторінці (клієнт із ресурсу проекту, дата, «Дійсна до» чи «Виконати до», редактор рядків із розділами й нотатками, знижка документа, конфлікт 409, «Редагує …»), друк на аркуші A4 мовою документа; контракт, моки зі сценаріями, засівом серій нумерації quotes і orders та масовими діями, фікстури uk/en, рядки uk/en; фабрика createSalesModule, тип розширення SalesExtension (quotes і orders): поля, статуси, переходи, колонки, фільтри, вкладки, шапка, секції, дії, стрічка, форма (ADR-0020, ADR-0025, ADR-0057, ADR-0058, ADR-0062, ADR-0065, ADR-0066, ADR-0067, ADR-0070).",
    status: "beta",
    demo: "salesModule",
    spec: ["§7", "§14", "§17"],
    docs: [
      "Модуль B3 встановлено в src/modules/B3-sales. Файли модуля не правте: зміни під клієнта — у src/extensions/B3-sales.ts (тип SalesExtension, ключі quotes і orders).",
      "1) createSalesModule({ basePath, extension, clients, lineItem }) з @/modules/B3-sales: routes — у роутер, nav — у навігацію (пункти «Пропозиції» й «Замовлення» з access — лише тому, хто має право).",
      "2) Моки: salesNumberingSeeds(…) — у засів createNumberingMocks (серії quotes і orders), далі createSalesMocks({ numbering, extension, trash }) з @/modules/B3-sales/mocks — handlers у setupWorker, trash: { bin } — кошик застосунку (createTrashMocks з @/lib/mock-trash); flowSources — у createDocumentFlowHandlers застосунку (@/lib/mock-document-flow, потік документів на картках).",
      "3) Права ролей: quotes (read, create, update, delete, submit, accept, decline, order — «Створити замовлення», ще й orders:create, cancel, amend), orders (read, create, update, delete, submit, complete, invoice — «Виставити рахунок» модуля K2, ще й sales-invoices:create, cancel, amend) і дії розширення; масові дії — ті самі права, хід задачі — createJobHandlers застосунку (@/lib/mock-jobs). Докладно — src/modules/B3-sales/README.md.",
    ].join("\n"),
  },
  "modules/K2-invoices": {
    title: "Рахунки клієнтам (K2)",
    description:
      "Модуль, розділи «Рахунки клієнтам» і «Кредит-ноти»: обліковий документ — список на List Report (вкладки за статусом, фільтри «Клієнт» і «Дата», пошук, позначка «Прострочено» виставленого з минулою «Сплатити до», сума сторно з мінусом, масові «Виставити», «Скасувати» з причиною й «Видалити» чернетки), картка на Object Page (номер, етапи, смуга закритого періоду, панель дій графа: «Виставити» з номером серії, «Скасувати» з причиною, «Виправити», «Сторнувати» — проведений рахунок «Сторно» з датою сьогодні; рядки з підсумками сервера, сторони, потік документів, історія чи стрічка зі слота), форма на сторінці (клієнт із реквізитами покупця з його картки, дата з першим відкритим днем, «Сплатити до», сторони з профілю компанії й картки клієнта, редактор рядків, конфлікт 409, «Редагує …»), «Копіювати», друк на аркуші A4 мовою документа з QR-кодом оплати НБУ (лише гривня); рахунок у валюті компанії з сумою в базовій валюті поруч — курс на дату рахунку, свіжий у чернетці й закріплений на «Виставити», сторно за курсом першого (ADR-0071); «Виставити рахунок» із замовлення B3 (один рахунок на замовлення, поля розширення з тим самим ключем переходять у рахунок); кредит-нота окремим документом на підставі виставленого рахунку («Створити кредит-ноту»: рядки, які ще не повернули, кількість не більша за рахунок — перевіряє сервер, номер своєї серії «КН-…», валюта й курс рахунку, дата сьогодні в закритому періоді; список, картка, форма чернетки, друк, потік документів; на картці рахунку — сума кредит-нот, рахунок із виставленою кредит-нотою не скасувати й не сторнувати, ADR-0072); оплати модуля K4, коли проект його підключив (payments): статус «Оплачено» ставить сервер, на картці — оплачене й «До сплати» чи «Переплата», «Зареєструвати оплату» на рахунку з боргом, оплати в потоці документів, рахунок з оплатою не скасувати й не сторнувати (ADR-0073); повернення переплати модуля K4 (payments.refunds): «Повернути переплату» на картці рахунку з переплатою, рядок «Повернено» на картці й аркуші, повернення в потоці документів; «Посилання на оплату» — діалог із QR-кодом і посиланням НБУ на борг рахунку (лише гривня), QR і друк лише з картки, свіжої з сервера (ADR-0083); «Борги клієнтів» з оплатами й опцією aging — старіння боргу на List Report: рядок на клієнта й валюту, кошики днів після «Сплатити до» (межі aging.buckets, за замовчуванням 30, 60, 90), «Разом» і «Разом у базовій валюті» за курсом кожного рахунку, фільтри «Клієнт» і «Валюта», назва клієнта веде до його рахунків, що чекають оплати; групує сервер (ADR-0084); фільтр «Валюта» у списку рахунків; контракт, моки зі сценаріями, закритим періодом, засівом серій sales-invoices і sales-credit-notes та масовими діями, фікстури uk/en, рядки uk/en; фабрика createInvoicesModule, тип розширення InvoicesExtension (ключі invoices і creditNotes) (ADR-0020, ADR-0025, ADR-0057, ADR-0058, ADR-0062, ADR-0068, ADR-0069, ADR-0070, ADR-0071, ADR-0072, ADR-0073, ADR-0083, ADR-0084).",
    status: "beta",
    demo: "invoicesModule",
    spec: ["§7", "§14", "§17"],
    docs: [
      "Модуль K2 встановлено в src/modules/K2-invoices. Файли модуля не правте: зміни під клієнта — у src/extensions/K2-invoices.ts (тип InvoicesExtension, ключі invoices і creditNotes).",
      '1) createInvoicesModule({ basePath, extension, clients, sources, currencies, payments, aging, lineItem }) з @/modules/K2-invoices: routes — у роутер, nav — у навігацію (пункти «Рахунки клієнтам» з access sales-invoices:read, «Кредит-ноти» з access sales-credit-notes:read і, з payments і aging, «Борги клієнтів» K2-debts з access sales-invoices:read). clients.party — реквізити покупця з запису клієнта; sources — адреси карток замовлень і пропозицій B3 для потоку; currencies: { resource: "currencies" } — валюти компанії модуля A1 (поле «Валюта» у формі, сума в базовій валюті поруч); payments: { resource: "sales-payments", register: paymentsPaths(basePath).newPayment, href: paymentsPaths(basePath).payment, refunds: { resource: "sales-refunds", register: paymentsPaths(basePath).newRefund, href: paymentsPaths(basePath).refund } } — оплати й повернення модуля K4; aging: { buckets: [30, 60, 90] } — «Борги клієнтів», коли бекенд дає GET /sales-invoices/aging (без buckets — ці межі). У createSalesModule — invoices: { href: invoicesPaths(basePath).invoice }.',
      "2) Моки: invoicesNumberingSeeds(…) — у засів createNumberingMocks (серії sales-invoices і sales-credit-notes), далі createInvoicesMocks({ numbering, extension, periodLock, releaseOrder, rates, payments, trash, orderSlot }) з @/modules/K2-invoices/mocks — handlers у setupWorker, flowSources — у createDocumentFlowHandlers; fromOrder і hasActive — у createSalesMocks({ invoices }); rates — базова валюта й rateOn моків A1; payments: { paidTotal, refundedTotal } моків K4 (з ними й обробник GET /sales-invoices/aging), а forPayments і invoicePaymentSeed(…) — у моки K4; trash: { bin } — кошик застосунку (createTrashMocks з @/lib/mock-trash), orderSlot — orderInvoiceSlot моків B3 (відновлений рахунок знову займає замовлення).",
      "3) Права ролей: sales-invoices (read, create, update, delete, submit, cancel, reverse, amend, creditNote — «Створити кредит-ноту», ще й sales-credit-notes:create), sales-credit-notes (read, create, update, delete, submit, cancel, reverse, amend) і дії розширення; рахунок із замовлення — orders:invoice разом із sales-invoices:create. Докладно — src/modules/K2-invoices/README.md.",
    ].join("\n"),
  },
  "modules/K4-payments": {
    title: "Оплати (K4)",
    description:
      "Модуль, розділи «Оплати» й «Повернення»: оплата клієнта за рахунками модуля K2 — обліковий документ, проведений одразу з номером серії «ОП-…»; список на List Report (вкладки за статусом, фільтри «Клієнт», «Дата» й «Спосіб», пошук за номером, клієнтом чи призначенням, сума сторно з мінусом), картка на Object Page (номер, смуга закритого періоду, «Скасувати» з причиною чи «Сторнувати» — сторно з датою сьогодні; рахунки оплати з сумою кожному, сума в базовій валюті, потік документів, історія чи стрічка зі слота), форма на сторінці (клієнт, валюта з рахунків клієнта, дата з першим відкритим днем, спосіб, сума, призначення; рахунки клієнта з боргом від найранішої «Сплатити до» з сумою кожному, «Розписати від найстаршого», сума кожному не більша за борг, сума оплати дорівнює сумі рознесення — переплати й авансу немає; ключ ідемпотентності requestId — подвійне натискання не дає двох оплат); з картки рахунку — клієнт і рахунок уже вибрано, сума — його борг; статус рахунку «Оплачено» ставить сервер, часткова оплата статусу не змінює; повернення грошей клієнту за рахунками з переплатою (кредит-нота після оплати) — окремий документ серії «ПВ-…» з тими самими списком, карткою й формою, кожному рахунку не більше за переплату, з картки рахунку — сума переплати, статус рахунку не змінює (ADR-0083); контракт, моки зі сценаріями, закритим періодом і засівом серій sales-payments і sales-refunds, фікстури uk/en, рядки uk/en; фабрика createPaymentsModule, тип розширення PaymentsExtension (ADR-0020, ADR-0025, ADR-0057, ADR-0058, ADR-0069, ADR-0071, ADR-0073, ADR-0083).",
    status: "beta",
    demo: "paymentsModule",
    spec: ["§7", "§14", "§17"],
    docs: [
      "Модуль K4 встановлено в src/modules/K4-payments. Файли модуля не правте: зміни під клієнта — у src/extensions/K4-payments.ts (тип PaymentsExtension).",
      '1) createPaymentsModule({ basePath, extension, clients, invoices }) з @/modules/K4-payments: routes — у роутер, nav — у навігацію (пункти «Оплати» з access sales-payments:read і «Повернення» з access sales-refunds:read). invoices: { resource: "sales-invoices", href: invoicesPaths(basePath).invoice } — рахунки модуля K2; у createInvoicesModule — payments: { resource: "sales-payments", register: paymentsPaths(basePath).newPayment, href: paymentsPaths(basePath).payment }.',
      "2) Моки: paymentsNumberingSeeds({ invoices: invoicePaymentSeed(…), companies, rates }) — у засів createNumberingMocks (серії sales-payments і sales-refunds), далі createPaymentsMocks({ invoices: invoicesMocks.forPayments, numbering, periodLock, rates }) з @/modules/K4-payments/mocks — handlers у setupWorker, flowSources — у createDocumentFlowHandlers; у createInvoicesMocks — payments: { paidTotal: (id) => paymentsMocks.paidTotal(id), refundedTotal: (id) => paymentsMocks.refundedTotal(id) }.",
      "3) Права ролей: sales-payments (read, create — «Зареєструвати оплату», cancel, reverse), sales-refunds (read, create — «Повернути переплату», cancel, reverse) і дії розширення. Докладно — src/modules/K4-payments/README.md.",
    ].join("\n"),
  },
}

/** Елементи без власного коду: файли задано явно; `include` — елементи з кодом, які входять повністю. */
export const BUNDLE_ITEMS = {
  base: {
    title: "Основа erp-ui",
    description:
      "Усе для старту проекту однією командою: теми й токени, базові стилі, cn, вподобання вигляду, мови й форматери, словник іконок, скіл і правила для Claude Code, команда оновлення кіта scripts/erp-ui-kit.mjs, перевірка «лише токени» scripts/erp-ui-check-tokens.mjs.",
    status: "beta",
    demo: "appearance",
    spec: ["§3", "§6", "§19"],
    files: [
      ...TOKEN_FILES,
      ...CLAUDE_FILES,
      ...KIT_TOOL_FILES,
      ...CHECK_TOKENS_FILES,
    ],
    include: [
      "lib/utils",
      "hooks/use-resolved-theme",
      "lib/i18n",
      "lib/lazy",
      "lib/format",
      "lib/appearance",
      "hooks/use-appearance",
      "lib/icons",
    ],
    // shadcn/tailwind.css у src/index.css — з пакета shadcn, який проект має після `shadcn init`
    // і закріплює сам: залежність тут зняла б закріплення при кожному оновленні (ADR-0029).
    dependencies: ["@fontsource/geist", "tw-animate-css"],
    docs: [
      "erp-ui встановлено.",
      "1) src/index.css тепер — точка входу стилів erp-ui; власні стилі проекту додавайте нижче імпортів.",
      "2) Додайте в CLAUDE.md проекту рядок: @docs/erp-ui/CLAUDE.project.md",
      "3) У main.tsx до рендеру: initAppearance() з @/lib/appearance, const i18n = createI18n({ language: getAppearance().language, resources }) з @/lib/i18n, syncLanguage(i18n) і await whenI18nReady(i18n).",
      '4) Вигляд задається на <html>: data-palette="sapphire|graphite|…", клас dark, data-density="compact", data-sidebar="dark".',
      "Компоненти: node scripts/erp-ui-kit.mjs update vX.Y.Z --add ui/<назва>. Каталог: docs/erp-ui/CATALOG.md.",
      "5) Оновлення кіта однією командою: node scripts/erp-ui-kit.mjs update vX.Y.Z (перший раз — з --items base,…, список встановлених елементів); файли кіта не правлені — node scripts/erp-ui-kit.mjs check у lint проекту.",
      "6) Лише токени тем у коді проекту — node scripts/erp-ui-check-tokens.mjs у lint проекту (за замовчуванням — тека src над файлом tailwind.css з components.json, без нього src).",
    ].join("\n"),
  },
  data: {
    title: "Шар даних",
    description:
      "Клієнт API, dataProvider і authProvider для ra-core, шов ra-core, поточна компанія, вподобання на сервері, повідомлення ra-core, useMe, useCompany, тексти помилок API.",
    status: "beta",
    demo: "data",
    spec: ["§17", "PF01", "PF02", "PF11"],
    files: [],
    include: [
      "lib/api",
      "lib/data-provider",
      "lib/auth",
      "lib/ra-core",
      "lib/company-scope",
      "lib/preferences",
      "lib/ra-i18n",
      "hooks/use-me",
      "hooks/use-company",
      "hooks/use-api-error-message",
    ],
    // ra-core бере маршрутизацію з React Router (peer-залежності).
    dependencies: ["react-router", "react-router-dom"],
    docs: [
      "Шар даних erp-ui встановлено (ADR-0002, ADR-0003).",
      "1) Створіть клієнт: createApiClient() з @/lib/api; компанію для X-Company-Id веде @/lib/company-scope, перемикання — useCompany() з @/hooks/use-company.",
      "2) authProvider = createAuthProvider(client, { onMe: (me) => queryClient.setQueryData(ME_QUERY_KEY, me) }); dataProvider = createDataProvider(client).",
      "3) Обгорніть застосунок у <CoreAdminContext dataProvider authProvider i18nProvider={createRaI18nProvider(i18n)} queryClient>; queryClient = createQueryClient() з @/lib/query-client (елемент lib/query-client). CoreAdminContext, хуки й типи ra-core — з @/lib/ra-core (ADR-0090).",
      "4) Після входу: syncPreferences(client) з @/lib/preferences. Докладно — docs/erp-ui/CATALOG.md і SPEC §17.",
    ].join("\n"),
  },
  auth: {
    title: "Вхід і акаунт",
    description:
      "Усі екрани входу, акаунта й адміністрування доступу (ADR-0010–0014): вхід, коди, ключі доступу, SSO, відновлення, запрошення, реєстрація, охорона сесії, повторне підтвердження, налаштування факторів, сесії й пристрої, журнал входів, «Увійти як…», бренд сторінки входу, профіль, політики, токени API, сповіщення, журнал аудиту, вебхуки, доступ користувачів, ролі й права, запрошення, центр сповіщень, налаштування компанії.",
    status: "beta",
    demo: "login",
    spec: ["PF01"],
    files: [],
    include: [
      "erp/login-screen",
      "erp/account-recovery",
      "erp/sign-up-screen",
      "erp/session-guard",
      "erp/account-security",
      "erp/account-factors",
      "erp/account-devices",
      "erp/impersonation",
      "erp/factor-setup",
      "erp/profile-form",
      "erp/api-tokens",
      "erp/security-policy-form",
      "erp/reset-factors",
      "erp/user-access",
      "erp/audit-log",
      "erp/webhooks-section",
      "erp/notification-settings-form",
      "erp/permission-gate",
      "erp/roles-editor",
      "erp/invitations-section",
      "erp/notification-inbox",
      "erp/company-settings",
    ],
    docs: [
      "Екрани входу erp-ui встановлено (ADR-0010). Потрібен пакунок data (authProvider із lib/auth).",
      "1) Маршрути екранів входу — createAuthRoutes({ afterLogin, title }) з @/components/erp/auth-routes (елемент erp/auth-routes): auth.routes — поруч із брамою сесії, не всередині; прогрів екрана входу — whenIdle(() => auth.preload()) з @/lib/lazy; адреси, крім /login, — опцією paths.",
      "2) Оболонку для тих, хто увійшов, обгорніть у <SessionGate> з @/components/erp/app-gate (елемент erp/app-gate): гість — на /login, охорона сесії й автовихід за політикою сервера — усередині (свій термін — idleMinutes={30}); вихід у меню — useSignOut().",
      "3) Налаштування безпеки: FactorsSection (erp/account-factors); ChangePasswordForm, ChangeEmailForm, AccountDataSection (erp/account-security); SessionsSection, TrustedDevicesSection, SignInAlertsSwitch, SignInHistory (erp/account-devices).",
      "4) «Увійти як…» (ADR-0011): useImpersonation() у списку користувачів; <AppShell banner={<ImpersonationBanner />}>.",
      "5) Бренд сторінки входу приходить із GET /auth/methods (branding); у корені застосунку — useBrandAppearance() з erp/auth-layout.",
      "6) Профіль: ProfilePhoto і ProfileForm (erp/profile-form); токени API: ApiTokensSection (erp/api-tokens).",
      "7) Адміністратор (ADR-0012): SecurityPolicyForm (erp/security-policy-form); у списку користувачів — useResetFactors і RecoveryRequestsSection (erp/reset-factors).",
      "8) Сповіщення: NotificationSettingsForm (erp/notification-settings-form). Адміністратор (ADR-0013): useUserAccessSheet і ActiveSessionsSection (erp/user-access), AuditLog (erp/audit-log), WebhooksSection (erp/webhooks-section).",
      "9) Команда й компанія (ADR-0014): RolesEditor (erp/roles-editor), InvitationsSection (erp/invitations-section), PermissionGate (erp/permission-gate); у топбарі — <InboxBell onNavigate onShowAll />, сторінка — NotificationInbox (erp/notification-inbox); CompanyProfileForm, CompanyImages, CompanyBranchesSection (erp/company-settings).",
    ].join("\n"),
  },
  mocks: {
    title: "Моки й панель розробника",
    description:
      "MSW-обробники за контрактами API, сценарії success/error/empty/slow/conflict/forbidden/offline і панель їх перемикання.",
    status: "beta",
    demo: "data",
    spec: ["§17"],
    files: [],
    include: ["lib/mock-scenarios", "lib/mocks", "erp/dev-panel"],
    docs: [
      "Моки erp-ui встановлено. msw — у devDependencies.",
      "1) npx msw init public — файл service worker.",
      '2) Обробники: createPlatformHandlers({ users }) і createResourceHandlers({ resource, schema, data }) з @/lib/mocks; setupWorker(...handlers).start() до рендеру. Усі обробники — у src/mocks/, старт — import() під import.meta.env.VITE_BACKEND === "mocks"; vite.config.ts зупиняє збірку без VITE_BACKEND (посібник, розділ 5, ADR-0079).',
      "3) <DevPanel resources={[…]} compact onChange={() => queryClient.invalidateQueries()} /> — у топбар, під тією ж умовою.",
    ].join("\n"),
  },
  tokens: {
    title: "Токени й теми",
    description:
      'Лише шар 1: 5 палітр × світла/темна, щільність, мапінг токенів у Tailwind v4, базові стилі; друк будь-якої сторінки на A4 без оболонки, папір завжди світлий, data-print="hide" і "avoid-break" (ADR-0062).',
    status: "beta",
    demo: "appearance",
    spec: ["§6"],
    files: TOKEN_FILES,
    // Без shadcn: пакет є в проекті після `shadcn init` (як у base).
    dependencies: ["@fontsource/geist", "tw-animate-css"],
  },
  claude: {
    title: "Правила для Claude Code",
    description:
      "Скіл erp-ui (ядро SKILL.md і довідки за темами в references/), блок для CLAUDE.md, SPEC і каталог реєстру в docs/erp-ui/.",
    status: "beta",
    spec: ["§19"],
    files: CLAUDE_FILES,
    docs: "Додайте в CLAUDE.md проекту рядок: @docs/erp-ui/CLAUDE.project.md",
  },
  "tools/kit": {
    layer: "tools",
    title: "Команда кіта",
    description:
      "scripts/erp-ui-kit.mjs: update <версія> — SHA коміту тегу й архів цього коміту (тайм-аут, повтори), реєстр, звіт add --dry-run, зупинка на тому самому тегу з іншим умістом, на файлі з позначкою local override і на зміненій сироті, що повертається, add --overwrite (лише файли), файли, які проект доповнює сам, лишаються його, залежності: відсутні в проекті — з діапазоном кіта, наявні — без змін; kit-files.json: версія з SHA й відбитком реєстру, відбитки файлів, сироти (--prune видаляє незмінені під git), контрольна сума від випадкових правок; check — файли кіта не правлені, маніфест не змінено випадково, сироти (ADR-0029, ADR-0078). Входить у base.",
    status: "beta",
    spec: ["§3"],
    files: KIT_TOOL_FILES,
    docs: "Оновлення: node scripts/erp-ui-kit.mjs update vX.Y.Z (перший раз — --items base,…); перевірка: node scripts/erp-ui-kit.mjs check.",
  },
  "tools/check-tokens": {
    layer: "tools",
    title: "Перевірка «лише токени»",
    description:
      "scripts/erp-ui-check-tokens.mjs [теки…]: у файлах .ts, .tsx, .js, .jsx, .css проекту (за замовчуванням — найближча src над файлом tailwind.css з components.json, без неї тека файла, без components.json src; стилі поза проектом — помилка, теки тоді аргументами; ADR-0096) — сирі кольори (hex, rgb(), oklch() …), стандартна палітра Tailwind, довільні розміри в класах і рух поза токенами; згенеровані палітри …/styles/erp-ui/themes.css пропускає; тека, якої немає, чи жодного файла — помилка; виняток для рядка — коментар «erp-ui: allow-raw-value — <причина>» (SPEC §19, ADR-0009, ADR-0089). Входить у base.",
    status: "beta",
    spec: ["§6", "§19"],
    files: CHECK_TOKENS_FILES,
    docs: "Додайте в lint проекту: node scripts/erp-ui-check-tokens.mjs",
  },
  "tools/e2e": {
    layer: "tools",
    title: "Помічники e2e",
    description:
      "e2e/erp-ui.ts для Playwright: openAs (користувач моків і вигляд до першого кадру), expectNoA11yViolations (axe, WCAG 2.2 AA), expectNoHorizontalScroll, cellOf (комірка за назвою колонки), меню клавіатурою; ключі сховища кіта (ADR-0029).",
    status: "beta",
    spec: ["§10", "§18"],
    files: [{ path: "registry/tools/e2e.ts", target: "~/e2e/erp-ui.ts" }],
    dependencies: ["@playwright/test", "@axe-core/playwright"],
    docs: "Помічники e2e — e2e/erp-ui.ts (не правте); свої (користувачі моків, ширини) — у своєму файлі поруч.",
  },
  "tools/conformance": {
    layer: "tools",
    title: "Перевірка бекенду",
    description:
      "src/conformance/erp-ui/ для Vitest: describeConformance({ baseUrl, password, resources }) ганяє сценарії контракту на сервері проекту з тестовою базою — вхід і сесія, cookie, службові адреси, компанія запиту й запису, список (пошук, фільтри, діапазон, сортування, сторінки, підсумки), запис (створення, обов'язкові поля, версія й 409, видалення, права), права на запис («Свої», deniedActions, передача), ролі й «стеля», люди компанії, блокування й вилучення, запрошення, реквізити й філії; документ (дії графа, порядок відмов, виправлена копія й сторно, документ на підставі, потік, номери й лічильники, суми, курс, закритий період, оплати й кредит-ноти в межах рахунку), масові дії, закріплення, шаблони листів і повторне надсилання, посилання на записи іншої компанії, валюти й курси, журнал, вебхуки й токени в межах компанії; кожна відповідь звіряється зі схемою адреси, відмова — з кодом і статусом, 5xx — завжди вада; драйвер: свій вхід, адреса застосунку, адреси, яких проект не має, пропущені сценарії з причиною (для всього бекенду чи одного ресурсу); опис ресурсу готує пов'язані записи (prepare); токен із тестової пошти для прийняття запрошень; conformanceSeed — дві компанії, чотири ролі й шість людей для засіву; описи ресурсів модулів — modules/<ID>/conformance.ts (ADR-0126).",
    status: "beta",
    spec: ["§17", "§18.4"],
    files: CONFORMANCE_FILES,
    dependencies: ["vitest"],
    docs: "Перевірка бекенду: файли src/conformance/erp-ui/ не правте, свій драйвер — поруч, src/conformance/backend.conformance.ts; порядок — посібник кіта, «Перевірка бекенду».",
  },
}

/**
 * Чистий шар контрактів (ADR-0093): схеми, правила й типи без React, i18next і ra-core, які бере й сервер на
 * TypeScript. Файл шару імпортує лише zod і файли шару, зокрема типами: перевіряють `pnpm check:registry`
 * (scripts/contract-layer.mjs) і ESLint. Утиліти — `lib`; у кожному модулі — `contract.ts`, `resources.ts`
 * і файли правил із `modules`. Новий імпорт із файла шару — лише файл шару: чисту частину змішаного файла
 * виносимо в `<ім'я>-core`, старий шлях її реекспортує.
 */
export const CONTRACT_LAYER = {
  lib: [
    "account",
    "amount-in-words",
    "api",
    "api-endpoints",
    "api-errors",
    "appearance-core",
    "audit",
    "auth-core",
    "auth-factors",
    "company",
    "company-scope",
    "currency-conversion",
    "data-colors",
    "dates",
    "document-lifecycle",
    "document-lines",
    "document-links",
    "document-parties",
    "document-sums",
    "document-totals",
    "edit-lock",
    "email",
    "email-colors",
    "email-html",
    "email-letter-texts",
    "email-letters",
    "endpoints",
    "extension-fields-core",
    "extensions",
    "format-core",
    "i18n-core",
    "imports",
    "invitations",
    "invite-check",
    "jobs",
    "key-value",
    "letter-variables",
    "list-params",
    "list-settings",
    "localized-text",
    "message-template-scope",
    "message-templates",
    "module-core",
    "notification-settings",
    "notifications",
    "numbering",
    "passkey",
    "payment-qr",
    "period-lock",
    "pins",
    "preferences-core",
    "realtime",
    "record-access",
    "recurrence",
    "recurrence-draft",
    "resource-endpoints",
    "rich-text",
    "roles",
    "saved-views",
    "security-policy",
    "session",
    "shortcuts",
    "sse",
    "statuses-core",
    "time-zone",
    "timeline",
    "trash",
    "ua-ids",
    "web-push",
    "webhooks",
  ],
  modules: {
    "K2-invoices": [
      "aging-buckets",
      "credit-note-sums",
      "debt-aging",
      "invoice-debt",
    ],
    "K4-payments": ["allocation"],
    "I1-tasks": ["next-task-rules"],
    "B2-deals": ["forecast-rules"],
  },
}

/**
 * Легкий набір (ADR-0099): елементи для проекту зі своїм сервером і своїм входом, без контракту кіта. Жоден не тягне
 * ra-core і react-router: перевіряє `pnpm check:registry` (scripts/light-set.mjs) для цього переліку й усіх `ui/*`.
 * Тестовий проект CI (`pnpm light-smoke`) ставить їх разом і збирає з базовим шляхом `/new/`. Елемент, якому
 * потрібен ra-core, сюди не додаємо: легку частину виносимо в окремий файл, старий шлях її реекспортує.
 */
export const LIGHT_SET = [
  "base",
  "erp/app-shell",
  "erp/auth-card",
  "erp/challenge-form",
  "erp/confirm-dialog",
  "erp/copy-button",
  "erp/data-color",
  "erp/data-color-picker",
  "erp/data-table",
  "erp/date-input",
  "erp/denied-action",
  "erp/error-boundary",
  "erp/event-calendar",
  "erp/file-drop",
  "erp/form-field",
  "erp/form-select",
  "erp/kanban",
  "erp/kanban-card",
  "erp/kanban-quick-create",
  "erp/list-filters",
  "erp/login-form",
  "erp/multi-select",
  "erp/number-input",
  "erp/page-header",
  "erp/page-state",
  "erp/palette-picker",
  "erp/password-field",
  "erp/photo-crop",
  "erp/photo-gallery",
  "erp/photo-input",
  "erp/photo-strip",
  "erp/pin-button",
  "erp/product-grid",
  "erp/project-palette",
  "erp/reauth-prompt",
  "erp/record-lookup",
  "erp/segmented-control",
  "erp/selection-action",
  "erp/session-list",
  "erp/session-timeout",
  "erp/status-badge",
  "erp/status-tabs",
  "erp/totp-setup",
  "erp/user-menu",
  "hooks/use-list-state",
  "hooks/use-project-palette",
  "hooks/use-row-selection",
]
