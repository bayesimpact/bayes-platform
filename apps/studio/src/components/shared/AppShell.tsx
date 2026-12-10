import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from "@bayes-platform/app-ui/components/sidebar"
import { HeaderActionsContext } from "@bayes-platform/app-ui/compositions/header-actions-context"
import { ResizeHandle } from "@bayes-platform/app-ui/compositions/ResizeHandle"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostToggle } from "@bayes-platform/app-ui/compositions/SidePanelHostToggle"
import { SidePanelStorageKeyContext } from "@bayes-platform/app-ui/compositions/side-panel-storage-key-context"
import { SidebarFoldContext } from "@bayes-platform/app-ui/compositions/sidebar-fold-context"
import { useResizableWidth, useStoredFlag } from "@bayes-platform/frontend-lib"
import { useLingui } from "@lingui/react/macro"
import { useRouter } from "@tanstack/react-router"
import { cn } from "cn"
import { type ReactNode, useEffect, useState } from "react"
import { useIsPhone } from "@/hooks/use-is-phone"
import { useSidebarPeek } from "@/hooks/use-sidebar-peek"
import { HeaderActionsMenu } from "./HeaderActionsMenu"
import { HeaderBackContext } from "./header-back-context"
import { HeaderStartContext } from "./header-start-context"
import { HeaderTitleEndContext } from "./header-title-end-context"
import { NewReleaseBanner } from "./NewReleaseBanner"
import { SidebarToggle } from "./SidebarToggle"

export type AppShellProps = {
  /** The top of the sidebar: the logo, or the agent switcher. */
  header: ReactNode
  /** The sidebar's body: its links. */
  sidebar?: ReactNode
  /** The bottom of the sidebar, such as the user menu. */
  footer: ReactNode
  /** What the bar above the page names, such as the current agent. */
  title?: ReactNode
  children: ReactNode
}

/**
 * The app's frame, as in the app: a sidebar on the left, the page in the center. Once hidden, the
 * sidebar peeks over the page while the pointer rests on its button. At phone width, the sidebar
 * opens over the page from a button in the bar.
 */
export function AppShell({ header, sidebar, footer, title, children }: AppShellProps) {
  const { t } = useLingui()
  // The slots of the page's name, back link and actions, known once the bar is mounted.
  const [startSlot, setStartSlot] = useState<HTMLElement | null>(null)
  const [backSlot, setBackSlot] = useState<HTMLElement | null>(null)
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null)
  const [titleEndSlot, setTitleEndSlot] = useState<HTMLElement | null>(null)
  // Below Tailwind's `sm`, the bar has no room for the page's actions, which go in a menu.
  const isPhone = useIsPhone()
  const sidebarPeek = useSidebarPeek()
  const sidebarWidth = useResizableWidth({
    storageKey: "studio.sidebarWidth",
    defaultWidth: 256,
    minWidth: 208,
    maxWidth: 420,
    edge: "right",
  })
  // Open or hidden as the person left it on this device, open at first. A side panel that
  // needs the room folds it for the visit alone, which the device does not keep.
  const [storedSidebarOpen, storeSidebarOpen] = useStoredFlag("studio.sidebarOpen")
  const [isSidebarFolded, setIsSidebarFolded] = useState(false)
  const isSidebarOpen = !isSidebarFolded && (storedSidebarOpen ?? true)
  // A sidebar shown or hidden by its button or ⌘B, or folded by a side panel, stops any peek:
  // else the pointer resting on it as it hides would leave it in view.
  const handleSidebarOpenChange = (isOpen: boolean) => {
    sidebarPeek.stopPeeking()
    setIsSidebarFolded(false)
    storeSidebarOpen(isOpen)
  }
  const foldSidebar = () => {
    sidebarPeek.stopPeeking()
    setIsSidebarFolded(true)
  }
  return (
    <SidePanelStorageKeyContext value="studio.sidePanelWidth">
      <SidebarFoldContext value={foldSidebar}>
        <SidebarProvider
          open={isSidebarOpen}
          onOpenChange={handleSidebarOpenChange}
          style={{ "--sidebar-width": `${sidebarWidth.width}px` }}
          // The sidebar eases its width when it opens or closes, but follows a drag at once.
          className={sidebarWidth.isResizing ? "**:transition-none" : undefined}
        >
          <CloseSidebarOnNavigation />
          <Sidebar
            // A hidden sidebar peeks over the page, which keeps its width: only the sidebar moves.
            data-peek={sidebarPeek.isPeeking || undefined}
            className={cn(
              "motion-reduce:transition-none",
              // Below the bar, as in Claude Desktop: the button that pins the sidebar stays in reach.
              "group-data-[collapsible=offcanvas]:data-peek:top-12 group-data-[collapsible=offcanvas]:data-peek:bottom-2 group-data-[collapsible=offcanvas]:data-peek:left-0! group-data-[collapsible=offcanvas]:data-peek:z-30 group-data-[collapsible=offcanvas]:data-peek:h-auto group-data-[collapsible=offcanvas]:data-peek:overflow-hidden group-data-[collapsible=offcanvas]:data-peek:rounded-r-lg group-data-[collapsible=offcanvas]:data-peek:border-y group-data-[collapsible=offcanvas]:data-peek:shadow-lg",
            )}
            {...sidebarPeek.peekHandlers}
          >
            <SidebarHeader>{header}</SidebarHeader>
            <SidebarContent>{sidebar}</SidebarContent>
            <SidebarFooter>{footer}</SidebarFooter>
            <ResizeHandle
              edge="right"
              aria-label={t`Resize the sidebar`}
              className="hidden md:flex"
              {...sidebarWidth.handleProps}
            />
          </Sidebar>
          <SidebarInset className="h-svh min-h-0 min-w-0 flex-row">
            {/* The bar and the page share a column, which the side panel's host stands beside, the whole height of the window. The host must come right after it. */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* The bar fades into the page below it, as in the Claude app, over what scrolls under it. */}
              <header className="group/bar relative z-10 flex h-12 shrink-0 items-center gap-2 bg-background px-3 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-linear-to-b after:from-background after:to-transparent">
                {/* Shows or hides the sidebar, as ⌘B or Ctrl+B does. */}
                <SidebarToggle
                  peekHandlers={sidebarPeek.peekHandlers}
                  onToggle={sidebarPeek.stopPeeking}
                />
                {/* What names the page itself, such as the tag of the playground. */}
                <div
                  ref={setStartSlot}
                  data-slot="header-start"
                  className="flex shrink-0 items-center empty:hidden"
                />
                {/* At phone width, a page's way back takes the place of the title. */}
                <div className="min-w-0 shrink truncate text-sm font-medium empty:hidden max-sm:group-has-[[data-slot=header-back]:not(:empty)]/bar:hidden">
                  {title}
                </div>
                {/* What acts on what the title names, such as the deletion of a conversation. */}
                <div
                  ref={setTitleEndSlot}
                  data-slot="header-title-end"
                  className="flex shrink-0 items-center empty:hidden"
                />
                <div
                  ref={setBackSlot}
                  data-slot="header-back"
                  className="flex min-w-0 shrink items-center text-sm empty:hidden"
                />
                <div className="flex-1" />
                {isPhone ? (
                  <HeaderActionsMenu slotRef={setActionsSlot} />
                ) : (
                  <div ref={setActionsSlot} className="flex shrink-0 items-center gap-2" />
                )}
                {/* The one button that opens and closes the side panel, after the page's actions. */}
                <SidePanelHostToggle />
              </header>
              <NewReleaseBanner />
              {/* The page scrolls inside this frame, so a conversation can keep its message box in view. */}
              <HeaderStartContext value={startSlot}>
                <HeaderBackContext value={backSlot}>
                  <HeaderTitleEndContext value={titleEndSlot}>
                    <HeaderActionsContext value={actionsSlot}>
                      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
                    </HeaderActionsContext>
                  </HeaderTitleEndContext>
                </HeaderBackContext>
              </HeaderStartContext>
            </div>
            <SidePanelHost />
          </SidebarInset>
        </SidebarProvider>
      </SidebarFoldContext>
    </SidePanelStorageKeyContext>
  )
}

/**
 * At phone width, the sidebar opens over the page: a link chosen in it closes it, as the page it
 * opens should show. The router tells when a navigation to another page ends, which an effect
 * subscribes to.
 */
function CloseSidebarOnNavigation() {
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  // The router is outside React: an effect subscribes to its navigations.
  useEffect(
    () =>
      router.subscribe("onResolved", (event) => {
        if (event.pathChanged) setOpenMobile(false)
      }),
    [router, setOpenMobile],
  )
  return null
}
