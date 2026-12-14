import { useSidebar } from "@bayes-platform/app-ui/components/sidebar"

/**
 * Whether the sidebar shows. On a phone, the sidebar is a drawer that stays closed until the
 * person opens it.
 */
export function useIsSidebarOpen(): boolean {
  const { open, openMobile, isMobile } = useSidebar()
  return isMobile ? openMobile : open
}
