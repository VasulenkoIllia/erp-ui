import { createElement } from "react"

import { lazyWithPreload } from "@/registry/lib/lazy"

import { invoicesExtension } from "@/extensions/K2-invoices"
import { organizationsExtension } from "@/extensions/organizations"
import { KIT_MODULES } from "@/kit-modules"
import { parsePath, type Route } from "@/router"

/**
 * Кожна сторінка — окремий чанк (ADR-0009: JS першого екрана ≤ 250 КБ gzip), через
 * `lazyWithPreload` з lib/lazy. `preload` вантажить чанк заздалегідь — при наведенні чи фокусі на
 * посиланні й одразу на старті для поточної адреси, паралельно з мок-сервером. Збій завантаження
 * ловить ErrorBoundary в App.tsx: «Спробувати ще» вантажить чанк заново.
 *
 * Тут же рахунки отримують розширення проекту (ADR-0020): модуль не імпортує файлів проекту, а місце,
 * де його підключають, передає `invoicesExtension` (src/extensions/K2-invoices.ts).
 */
export const PAGES = {
  appearance: lazyWithPreload(() =>
    import("./AppearancePage").then((m) => m.AppearancePage),
  ),
  primitives: lazyWithPreload(() =>
    import("./PrimitivesPage").then((m) => m.PrimitivesPage),
  ),
  shortcuts: lazyWithPreload(() =>
    import("./ShortcutsPage").then((m) => m.ShortcutsPage),
  ),
  // Шаблон майстра, react-hook-form і поле телефону.
  wizard: lazyWithPreload(() =>
    import("./WizardPage").then((m) => m.WizardPage),
  ),
  realtime: lazyWithPreload(() =>
    import("./RealtimePage").then((m) => m.RealtimePage),
  ),
  // Життєвий цикл документа й панель дій (ADR-0057).
  document: lazyWithPreload(() =>
    import("./DocumentPage").then((m) => m.DocumentPage),
  ),
  // Редактор рядків документа (ADR-0059).
  documentLines: lazyWithPreload(() =>
    import("./DocumentLinesPage").then((m) => m.DocumentLinesPage),
  ),
  // Великий документ: розділи, нотатки, віртуальні рядки (ADR-0060).
  documentForm: lazyWithPreload(() =>
    import("./DocumentFormPage").then((m) => m.DocumentFormPage),
  ),
  // Потік документів: ланцюг, вузький контейнер, сторно й стани (ADR-0061).
  documentFlow: lazyWithPreload(() =>
    import("./DocumentFlowPage").then((m) => m.DocumentFlowPage),
  ),
  // Друк: аркуш A4, реквізити, рядки документа й варіанти аркуша (ADR-0062).
  print: lazyWithPreload(() => import("./PrintPage").then((m) => m.PrintPage)),
  // Реквізити сторін: поля сторони, заповнення порожніх, аркуш договору (ADR-0068).
  partyDetails: lazyWithPreload(() =>
    import("./PartyDetailsPage").then((m) => m.PartyDetailsPage),
  ),
  // Документ із шаблону .docx: бібліотеки .docx і перегляд вантажаться окремо з генератором (ADR-0087).
  documentGenerator: lazyWithPreload(() =>
    import("./DocumentGeneratorPage").then((m) => m.DocumentGeneratorPage),
  ),
  // Редактор Tiptap вантажиться окремо, коли з'являється поле, яке можна змінювати.
  richText: lazyWithPreload(() =>
    import("./RichTextPage").then((m) => m.RichTextPage),
  ),
  // Редактор вантажиться з полем нового запису, показ його не потребує.
  timeline: lazyWithPreload(() =>
    import("./TimelinePage").then((m) => m.TimelinePage),
  ),
  // Композер листа, листи в бренді компанії, шаблони й готові відповіді (ADR-0128).
  email: lazyWithPreload(() => import("./EmailPage").then((m) => m.EmailPage)),
  // Майстер імпорту й діалог експорту; бібліотека xlsx вантажиться окремо, коли потрібен файл.
  importExport: lazyWithPreload(() =>
    import("./ImportExportPage").then((m) => m.ImportExportPage),
  ),
  setup: lazyWithPreload(() => import("./SetupPage").then((m) => m.SetupPage)),
  // Поле телефону тягне дані libphonenumber (~120 КБ gzip).
  formats: lazyWithPreload(() =>
    import("./FormatsPage").then((m) => m.FormatsPage),
  ),
  // Календар (react-day-picker, локалі date-fns) і react-hook-form.
  fields: lazyWithPreload(() =>
    import("./FieldsPage").then((m) => m.FieldsPage),
  ),
  forms: lazyWithPreload(() => import("./FormsPage").then((m) => m.FormsPage)),
  // Поле ЄДРПОУ (react-number-format) і телефон для показу (libphonenumber).
  pickers: lazyWithPreload(() =>
    import("./PickersPage").then((m) => m.PickersPage),
  ),
  // Вхід і безпека легкого набору: пароль ще раз, код, застосунок, сесії, автовихід (ADR-0119).
  lightAccess: lazyWithPreload(() =>
    import("./LightAccessPage").then((m) => m.LightAccessPage),
  ),
  // Списки легкого набору: вкладки з числами, фільтри, масові дії, закріплення, пошук запису (ADR-0120).
  lightLists: lazyWithPreload(() =>
    import("./LightListsPage").then((m) => m.LightListsPage),
  ),
  // Вигляд легкого набору: палітра проекту й «Як у проекті» (ADR-0121).
  lightAppearance: lazyWithPreload(() =>
    import("./LightAppearancePage").then((m) => m.LightAppearancePage),
  ),
  // Дошка й календар легкого набору: свої колонки, створення кліком (ADR-0122).
  lightBoards: lazyWithPreload(() =>
    import("./LightBoardsPage").then((m) => m.LightBoardsPage),
  ),
  // Перемикач, контекстне меню, колір із даних і вибір кольору (ADR-0118).
  selection: lazyWithPreload(() =>
    import("./SelectionPage").then((m) => m.SelectionPage),
  ),
  icons: lazyWithPreload(() => import("./IconsPage").then((m) => m.IconsPage)),
  // Курсори: рука, «заборонено» й інші види на живих зразках (ADR-0107).
  cursors: lazyWithPreload(() =>
    import("./CursorsPage").then((m) => m.CursorsPage),
  ),
  states: lazyWithPreload(() =>
    import("./StatesPage").then((m) => m.StatesPage),
  ),
  data: lazyWithPreload(() =>
    import("./DataPage").then(
      ({ DataPage }) =>
        function DataWithExtension() {
          return createElement(DataPage, { extension: invoicesExtension })
        },
    ),
  ),
  // Шаблон List Report сторінками: закріплення й запам'ятаний розмір сторінки (ADR-0024).
  organizations: lazyWithPreload(() =>
    import("./OrganizationsPage").then((m) => m.OrganizationsPage),
  ),
  // Шаблон Board: дошка — подання списку угод (ADR-0091, ADR-0100).
  board: lazyWithPreload(() => import("./BoardPage").then((m) => m.BoardPage)),
  // Календар — подання списку нарад (ADR-0091, ADR-0105).
  calendar: lazyWithPreload(() =>
    import("./CalendarPage").then((m) => m.CalendarPage),
  ),
  // Фото: поле кількох фото, перегляд фото товару, сітка карток (UI11, ADR-0101).
  photos: lazyWithPreload(() =>
    import("./PhotosPage").then((m) => m.PhotosPage),
  ),
  // Повтори: редактор правила й текст людською мовою (UI41, ADR-0104).
  recurrence: lazyWithPreload(() =>
    import("./RecurrencePage").then((m) => m.RecurrencePage),
  ),
  inbox: lazyWithPreload(() => import("./InboxPage").then((m) => m.InboxPage)),
  security: lazyWithPreload(() =>
    import("./SecurityPage").then((m) => m.SecurityPage),
  ),
  users: lazyWithPreload(() => import("./UsersPage").then((m) => m.UsersPage)),
  roles: lazyWithPreload(() => import("./RolesPage").then((m) => m.RolesPage)),
  company: lazyWithPreload(() =>
    import("./CompanyPage").then((m) => m.CompanyPage),
  ),
  profile: lazyWithPreload(() =>
    import("./ProfilePage").then((m) => m.ProfilePage),
  ),
  notifications: lazyWithPreload(() =>
    import("./NotificationsPage").then((m) => m.NotificationsPage),
  ),
  numbering: lazyWithPreload(() =>
    import("./NumberingPage").then((m) => m.NumberingPage),
  ),
  // Закриті періоди: дата закриття, роки компанії, винятки, документ у закритому періоді (ADR-0069).
  periodLock: lazyWithPreload(() =>
    import("./PeriodLockPage").then((m) => m.PeriodLockPage),
  ),
  // Кошик: видалення зі «Скасувати», відновлення й бекенд без кошика (ADR-0095).
  trash: lazyWithPreload(() => import("./TrashPage").then((m) => m.TrashPage)),
  securityPolicy: lazyWithPreload(() =>
    import("./SecurityPolicyPage").then((m) => m.SecurityPolicyPage),
  ),
  audit: lazyWithPreload(() => import("./AuditPage").then((m) => m.AuditPage)),
  integrations: lazyWithPreload(() =>
    import("./IntegrationsPage").then((m) => m.IntegrationsPage),
  ),
} satisfies Record<Route, unknown>

export const AuthPage = lazyWithPreload(() =>
  import("./AuthPage").then((m) => m.AuthPage),
)
export const ModulePage = lazyWithPreload(() =>
  import("./ModulePage").then((m) => m.ModulePage),
)
// Картка рахунку (шаблон Object Page): журнал аудиту й діалог зміни — у її чанку, не в списку.
export const InvoicePage = lazyWithPreload(() =>
  import("./InvoicePage").then(
    ({ InvoicePage }) =>
      function InvoiceWithExtension({ id }: { id: string }) {
        return createElement(InvoicePage, { id, extension: invoicesExtension })
      },
  ),
)

// Картка організації (Object Page з вкладками, ADR-0024): вкладка розширення проекту — з
// src/extensions/organizations.ts, як рахунки.
export const OrganizationPage = lazyWithPreload(() =>
  import("./OrganizationPage").then(
    ({ OrganizationPage }) =>
      function OrganizationWithExtension({ id }: { id: string }) {
        return createElement(OrganizationPage, {
          id,
          extension: organizationsExtension,
        })
      },
  ),
)

// Панель розробника — частина шару моків, поза бюджетом першого екрана (ADR-0009).
export const DevPanel = lazyWithPreload(() =>
  import("@/registry/erp/dev-panel").then((m) => m.DevPanel),
)
// Смуга «Увійти як…» потрібна лише адміністратору в цьому режимі, а модуль тягне діалог повторного
// підтвердження (поля пароля й коду), — окремим чанком.
export const ImpersonationBanner = lazyWithPreload(() =>
  import("@/registry/erp/impersonation").then((m) => m.ImpersonationBanner),
)

/** Попередньо завантажити чанк сторінки за адресою (`/settings/users`, `/m/K2?tab=1`, `/login`). */
export function preloadPage(href: string): void {
  // Без `new URL`: адреса з hash буває будь-якою (`#//`), а тут потрібен лише шлях.
  const path = href.split(/[?#]/)[0] ?? ""
  const location = parsePath(path)
  if (location.route === "kitModule") {
    KIT_MODULES[location.moduleKey].preload(path)
    return
  }
  const page =
    location.route === "auth"
      ? AuthPage
      : location.route === "module"
        ? ModulePage
        : location.route === "invoice"
          ? InvoicePage
          : location.route === "organization"
            ? OrganizationPage
            : PAGES[location.route]
  void page.preload()
}
