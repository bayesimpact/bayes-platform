import type { MyOrganizationOutputDto } from "@bayes-platform/desk-contracts"
import { useLingui } from "@lingui/react/macro"
import type { RefObject } from "react"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"

export type CommandCenterOrganizationMenuProps = {
  organizations: MyOrganizationOutputDto[]
  /** The organization whose projects the tabs are. */
  shownOrganizationId: string | undefined
  /** Where the focus goes once the person chose: the search, which takes the keys again. */
  focusAfter: RefObject<HTMLElement | null>
  onShow: (organizationId: string) => void
}

/**
 * The organization whose workspaces the tabs of the command center are, at the start of their
 * row: beside the tabs it chooses, and under the search, which looks in every organization.
 */
export function CommandCenterOrganizationMenu({
  organizations,
  shownOrganizationId,
  focusAfter,
  onShow,
}: CommandCenterOrganizationMenuProps) {
  const { t } = useLingui()
  return (
    // The keys of the menu are its own: the list around it would move with its arrows, and open
    // an agent on Enter. Tab on its button goes on to the command center, which moves along the
    // row; the open menu, drawn outside this element, keeps it. The element only catches the keys
    // of its button, which names the menu: it is no control, and no group, of its own.
    // biome-ignore lint/a11y/noStaticElementInteractions: it only keeps the keys of the menu's button and items, which the keyboard uses, from the list around it.
    <div
      className="min-w-0 shrink-0"
      onKeyDown={(event) => {
        const isOnButton =
          event.target instanceof Node && event.currentTarget.contains(event.target)
        if (event.key !== "Tab" || !isOnButton) event.stopPropagation()
      }}
    >
      <ChoiceMenu
        label={t({
          message: "Organization",
          comment:
            "The menu that chooses the organization whose workspaces the tabs of the list that switches agent show",
        })}
        value={shownOrganizationId ?? ""}
        options={organizations.map((organization) => ({
          value: organization.id,
          label: organization.name,
        }))}
        className="max-w-48"
        finalFocus={focusAfter}
        onChange={onShow}
      />
    </div>
  )
}
