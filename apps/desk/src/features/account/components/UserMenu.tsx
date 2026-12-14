import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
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
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import type { MeUserOutputDto } from "@bayes-platform/desk-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import {
  ChevronDownIcon,
  CircleHelpIcon,
  HouseIcon,
  LanguagesIcon,
  LogOutIcon,
  PencilIcon,
} from "lucide-react"
import { isLocale, type Locale, languageNameOf } from "@/app/i18n"

export type UserMenuProps = {
  user: MeUserOutputDto
  locale: Locale
  locales: readonly Locale[]
  /** The platform's home, outside the Desk, opened in the same tab. */
  homeUrl: string
  /** The install's help center, opened in a new tab; `null` when the install has none. */
  helpCenterUrl: string | null
  /** The version the install runs, shown at the bottom; `null` when it is unknown, as in local dev. */
  version: string | null
  onLocaleChange: (locale: Locale) => void
  onEditName: () => void
  onSignOut: () => void
}

export function UserMenu({
  user,
  locale,
  locales,
  homeUrl,
  helpCenterUrl,
  version,
  onLocaleChange,
  onEditName,
  onSignOut,
}: UserMenuProps) {
  const { t } = useLingui()
  const { name, email } = user
  // The name starts with the visible text, which voice control users say.
  const menuLabel = t({
    message: `${name}, menu of ${email}`,
    comment: "The button of the person's menu, which shows their name",
  })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" aria-label={menuLabel} />}>
        <span className="max-w-48 truncate">{name}</span>
        <ChevronDownIcon data-icon="inline-end" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate text-sm text-foreground">{name}</span>
            <span className="block truncate">{email}</span>
          </DropdownMenuLabel>
          <DropdownMenuItem onClick={onEditName}>
            <PencilIcon aria-hidden />
            <Trans>Edit your name</Trans>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* One line that names the language on screen; the list opens beside it. */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="[&>svg:last-child]:ml-0">
            <LanguagesIcon aria-hidden />
            <Trans>Language</Trans>
            <span lang={locale} className="ml-auto text-muted-foreground">
              {languageNameOf(locale)}
            </span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={locale}
              onValueChange={(value) => {
                if (isLocale(value)) onLocaleChange(value)
              }}
            >
              {locales.map((code) => (
                <DropdownMenuRadioItem key={code} value={code} lang={code}>
                  {languageNameOf(code)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        {/* Another app of the platform: a plain link, which leaves the Desk's router. */}
        {/* biome-ignore lint/a11y/useAnchorContent: Base UI renders the item's icon and text inside the link. */}
        <DropdownMenuItem render={<a href={homeUrl} />}>
          <HouseIcon aria-hidden />
          <Trans comment="Opens the platform's home, which lists the person's apps, outside the Desk">
            Home
          </Trans>
        </DropdownMenuItem>
        {helpCenterUrl ? (
          <DropdownMenuItem render={<ExternalLink href={helpCenterUrl} hasIcon={false} />}>
            <CircleHelpIcon aria-hidden />
            <Trans>Help center</Trans>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={onSignOut}>
          <LogOutIcon aria-hidden />
          <Trans>Sign out</Trans>
        </DropdownMenuItem>
        {version ? (
          <DropdownMenuGroup>
            <DropdownMenuLabel className="font-normal">
              <Trans comment="The version of the platform the install runs: a release such as 26.10.7, or a short commit hash">
                Version {version}
              </Trans>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
