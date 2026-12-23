import * as React from "react"

import { useAppearance } from "@/registry/hooks/use-appearance"
import { usePaletteChoice } from "@/registry/hooks/use-project-palette"
import {
  DENSITIES,
  PALETTES,
  THEME_MODES,
  type Density,
  type Palette,
  type ThemeMode,
} from "@/registry/lib/appearance"
import {
  projectLanguage,
  useErpUiT,
  useProjectLanguages,
  type Language,
} from "@/registry/lib/i18n"
import { SHELL_ICONS } from "@/registry/lib/icons"
import { LANGUAGE_NAMES } from "@/registry/lib/language-names"
import { Avatar, AvatarFallback, AvatarImage } from "@/registry/ui/avatar"
import { Button } from "@/registry/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/registry/ui/dropdown-menu"

/**
 * Меню користувача в топбарі (SPEC §6.2, §7): профіль, вигляд і мова, вихід.
 * Тема, палітра, щільність, сайдбар і мова змінюються через lib/appearance — одразу для всього застосунку.
 * `children` — пункти проекту (профіль, налаштування) між вподобаннями й виходом.
 * `showPalette`, `showDensity` — проект ховає пункт, якого йому не треба (за замовчуванням видно);
 * `showProjectPalette` — у списку палітр ще й «Як у проекті» (палітру проекту обирає адміністратор, ADR-0121);
 * `onLanguageChange` — мова, щойно людина обрала в меню іншу (зберегти на сервері проекту).
 * Мови — мови проекту (`createI18n({ languages })`, ADR-0110, доповнення); одна мова — пункту «Мова» немає.
 */

export interface MenuUser {
  name: string
  email?: string
  avatarUrl?: string
}

/** Ініціали для аватара: «Олена Коваль» → «ОК». */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase() ?? "")
    .join("")
}

export interface UserMenuProps {
  user: MenuUser
  onSignOut?: () => void
  /** Пункт «Палітра»; `false` — проект із однією палітрою. */
  showPalette?: boolean
  /**
   * Першим у списку палітр — «Як у проекті»: людина повертається від своєї палітри до палітри проекту. Для проекту зі
   * своїм сервером; вподобання PF11 (lib/preferences) зберігають палітру завжди, і там пункт не втримається.
   */
  showProjectPalette?: boolean
  /** Пункт «Щільність»; `false` — проект з однією щільністю. */
  showDensity?: boolean
  /**
   * Людина обрала в меню іншу мову: мова вже застосована й збережена в браузері (lib/appearance),
   * проект зі своїм API зберігає її у себе. Сервер PF11 отримує все через `syncPreferences` (lib/preferences).
   */
  onLanguageChange?: (language: Language) => void
  children?: React.ReactNode
}

/** Значення пункту «Як у проекті»: своєї палітри в людини немає. */
const AS_PROJECT = "project"

function PaletteItem({ withProject }: { withProject: boolean }) {
  const t = useErpUiT()
  const [appearance, setAppearance] = useAppearance()
  const { own, resetOwn } = usePaletteChoice()
  const value = withProject ? (own ?? AS_PROJECT) : appearance.palette
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <SHELL_ICONS.palette aria-hidden />
        {t("appearance.palette")}
        <span className="ml-auto text-muted-foreground">
          {value === AS_PROJECT
            ? t("appearance.asProject")
            : t(`palettes.${value}`)}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-44">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next: Palette | typeof AS_PROJECT) => {
            if (next === AS_PROJECT) resetOwn()
            else setAppearance({ palette: next })
          }}
        >
          {withProject ? (
            <DropdownMenuRadioItem value={AS_PROJECT}>
              {t("appearance.asProject")}
            </DropdownMenuRadioItem>
          ) : null}
          {PALETTES.map((palette) => (
            <DropdownMenuRadioItem key={palette} value={palette}>
              {t(`palettes.${palette}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

export function UserMenu({
  user,
  onSignOut,
  showPalette = true,
  showProjectPalette = false,
  showDensity = true,
  onLanguageChange,
  children,
}: UserMenuProps) {
  const t = useErpUiT()
  const [appearance, setAppearance] = useAppearance()
  const languages = useProjectLanguages()
  // Збережена мова, якої немає серед мов проекту, показується українською (ADR-0110, доповнення).
  const language = projectLanguage(appearance.language, languages)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            // Видимі ініціали — у назві кнопки: голосове керування знаходить її за тим, що видно
            // (WCAG 2.5.3, axe `label-content-name-mismatch`).
            aria-label={t("userMenu.label", {
              name: user.name,
              initials: initials(user.name),
            })}
          />
        }
      >
        <Avatar size="sm">
          {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
          <AvatarFallback>{initials(user.name)}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 py-1.5">
            <span className="text-sm font-medium text-foreground">
              {user.name}
            </span>
            {user.email ? <span>{user.email}</span> : null}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("appearance.theme")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={appearance.theme}
            onValueChange={(theme: ThemeMode) => {
              setAppearance({ theme })
            }}
          >
            {THEME_MODES.map((theme) => (
              <DropdownMenuRadioItem key={theme} value={theme}>
                {t(`themes.${theme}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />

        {showPalette ? <PaletteItem withProject={showProjectPalette} /> : null}

        {showDensity ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <SHELL_ICONS.density aria-hidden />
              {t("appearance.density")}
              <span className="ml-auto text-muted-foreground">
                {t(`densities.${appearance.density}`)}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44">
              <DropdownMenuRadioGroup
                value={appearance.density}
                onValueChange={(density: Density) => {
                  setAppearance({ density })
                }}
              >
                {DENSITIES.map((density) => (
                  <DropdownMenuRadioItem key={density} value={density}>
                    {t(`densities.${density}`)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}

        {languages.length > 1 ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <SHELL_ICONS.language aria-hidden />
              {t("appearance.language")}
              <span lang={language} className="ml-auto text-muted-foreground">
                {LANGUAGE_NAMES[language]}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44">
              <DropdownMenuRadioGroup
                value={language}
                onValueChange={(next: Language) => {
                  // Радіопункт Base UI повідомляє й про вже обрану мову: проекту — лише зміну. Порівнюємо зі
                  // збереженим вибором, а не з показаною мовою: клік людини по «Українська», коли збережена мова
                  // поза мовами проекту, і є її новий вибір.
                  if (next === appearance.language) return
                  setAppearance({ language: next })
                  onLanguageChange?.(next)
                }}
              >
                {languages.map((item) => (
                  <DropdownMenuRadioItem key={item} value={item} lang={item}>
                    {LANGUAGE_NAMES[item]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}

        <DropdownMenuCheckboxItem
          checked={appearance.sidebar === "dark"}
          onCheckedChange={(checked) => {
            setAppearance({ sidebar: checked ? "dark" : "light" })
          }}
        >
          <SHELL_ICONS.sidebar aria-hidden />
          {t("appearance.darkSidebar")}
        </DropdownMenuCheckboxItem>

        {children ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>{children}</DropdownMenuGroup>
          </>
        ) : null}

        {onSignOut ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onSignOut}>
              <SHELL_ICONS.signOut aria-hidden />
              {t("userMenu.signOut")}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
