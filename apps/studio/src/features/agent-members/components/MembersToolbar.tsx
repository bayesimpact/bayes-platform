import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@bayes-platform/app-ui/components/input-group"
import type { MemberRoleOutputDto } from "@bayes-platform/studio-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react"
import { roleLabelOf } from "../agent-members"

export type MembersToolbarProps = {
  /** What the person searches the names and emails for. */
  search: string
  onSearchChange: (search: string) => void
  /** The roles the filter offers. */
  roles: MemberRoleOutputDto[]
  /** The keys of the roles the list keeps: none for every role. */
  roleKeys: string[]
  onRoleKeysChange: (roleKeys: string[]) => void
  onClearFilters: () => void
}

/** Above the members: the search on their names and emails, and the filter on their roles. */
export function MembersToolbar({
  search,
  onSearchChange,
  roles,
  roleKeys,
  onRoleKeysChange,
  onClearFilters,
}: MembersToolbarProps) {
  const { t, i18n } = useLingui()
  const hasFilters = search.length > 0 || roleKeys.length > 0
  const [onlyRoleKey] = roleKeys
  const onlyRole =
    roleKeys.length === 1 ? roles.find((role) => role.key === onlyRoleKey) : undefined
  const count = roleKeys.length
  return (
    <div className="flex flex-wrap items-center gap-2">
      <InputGroup className="w-full sm:w-72">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t`Search by name or email…`}
          aria-label={t`Search by name or email…`}
        />
      </InputGroup>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          {roleKeys.length === 0 ? (
            <Trans>All roles</Trans>
          ) : onlyRole ? (
            roleLabelOf(onlyRole, (descriptor) => i18n._(descriptor))
          ) : (
            <Plural value={count} one="# role" other="# roles" />
          )}
          <ChevronDownIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <Trans>Filter by role</Trans>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {roles.map((role) => (
            <DropdownMenuCheckboxItem
              key={role.key}
              checked={roleKeys.includes(role.key)}
              onCheckedChange={(isChecked) =>
                onRoleKeysChange(
                  isChecked ? [...roleKeys, role.key] : roleKeys.filter((key) => key !== role.key),
                )
              }
            >
              {roleLabelOf(role, (descriptor) => i18n._(descriptor))}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {hasFilters ? (
        <Button variant="ghost" onClick={onClearFilters}>
          <XIcon aria-hidden />
          <Trans>Clear filters</Trans>
        </Button>
      ) : null}
    </div>
  )
}
