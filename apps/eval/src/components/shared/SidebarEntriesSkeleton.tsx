import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuSkeleton,
} from "@bayes-platform/app-ui/components/sidebar"

const PLACEHOLDER_ENTRIES = ["first", "second", "third", "fourth", "fifth"]

/** The shape of the sidebar's entries while they load. */
export function SidebarEntriesSkeleton() {
  return (
    <SidebarGroup aria-busy="true">
      <SidebarMenu>
        {PLACEHOLDER_ENTRIES.map((entry) => (
          <SidebarMenuSkeleton key={entry} />
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
