import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import {
  SidePanelHostContext,
  type SidePanelOpener,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useIsSidePanelHostOpen } from "@bayes-platform/app-ui/compositions/use-side-panel-host-open"
import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import { useSidePanelTabState } from "@bayes-platform/app-ui/compositions/use-side-panel-tab"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
} from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "../test/render-with-i18n"

type PagePanel = {
  id: string
  title: string
  /** The letter that brings its tab forward with Ctrl, in the page. */
  shortcutLetter: string
}

const MEMORY = { id: "memory", title: "What the agent remembers", shortcutLetter: "M" }
const PLAN = { id: "plan", title: "How to change your plan", shortcutLetter: "P" }
const NOTES = { id: "notes", title: "Notes on the conversation", shortcutLetter: "N" }

type PanelOpenerProps = {
  panel: PagePanel
  onOpen: () => void
}

/** Declares a panel of the page to the side panel, and brings its tab forward by its shortcut. */
function PanelOpener({ panel, onOpen }: PanelOpenerProps) {
  useSidePanelOpener({
    id: panel.id,
    title: panel.title,
    shortcut: `Ctrl+${panel.shortcutLetter}`,
    open: onOpen,
  })
  const tab = useSidePanelTabState(panel.id)
  const bringForward = useEffectEvent(() => tab?.activate())
  // The shortcut is a key of the window, which an effect subscribes to.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key.toUpperCase() === panel.shortcutLetter) bringForward()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [panel.shortcutLetter])
  return null
}

type PageProps = {
  panels: PagePanel[]
  /** The ids of the panels open from the start, in the order they open. */
  initiallyOpen?: string[]
  /** Whether the page declares its panels to the side panel. */
  declaresOpeners?: boolean
}

/** A page that renders each open panel in the order it opened, and may declare its openers. */
function Page({ panels, initiallyOpen = [], declaresOpeners = true }: PageProps) {
  const [openIds, setOpenIds] = useState(initiallyOpen)
  const close = (id: string) => setOpenIds((current) => current.filter((open) => open !== id))
  const open = (id: string) =>
    setOpenIds((current) => (current.includes(id) ? current : [...current, id]))
  return (
    <main>
      {declaresOpeners
        ? panels.map((panel) => (
            <PanelOpener key={panel.id} panel={panel} onOpen={() => open(panel.id)} />
          ))
        : null}
      {openIds.map((id) => {
        const panel = panels.find((candidate) => candidate.id === id)
        return panel ? (
          <SidePanel key={id} id={id} title={panel.title} onClose={() => close(id)}>
            <p>{panel.title}</p>
          </SidePanel>
        ) : null
      })}
    </main>
  )
}

type RegistrationCounterProps = {
  /** Called with the id of each opener the page registers with the host. */
  onRegister: (id: string) => void
  children: ReactNode
}

/** Passes the host on to the page, and reports each opener the page registers with it. */
function RegistrationCounter({ onRegister, children }: RegistrationCounterProps) {
  const host = useContext(SidePanelHostContext)
  const registerOpener = host?.registerOpener
  const countingRegisterOpener = useCallback(
    (opener: SidePanelOpener) => {
      onRegister(opener.id)
      return registerOpener?.(opener) ?? (() => {})
    },
    [onRegister, registerOpener],
  )
  return (
    <SidePanelHostContext.Provider
      value={host ? { ...host, registerOpener: countingRegisterOpener } : null}
    >
      {children}
    </SidePanelHostContext.Provider>
  )
}

/** The app's shell: the page, then the host of its panels, beside it. */
function renderWithHost(page: ReactElement) {
  return renderWithI18n(
    <SidePanelHostProvider>
      <SidebarProvider>
        {page}
        <SidePanelHost />
      </SidebarProvider>
    </SidePanelHostProvider>,
  )
}

const openMenu = () => userEvent.click(screen.getByRole("button", { name: "Open in the panel" }))

// A laptop: the panel shows beside the page.
beforeEach(() => {
  // Safe: the panel reads only `matches` and the change listeners of the list.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
})

// A failed assertion must not leave the next test on a mocked breakpoint.
afterEach(() => {
  vi.restoreAllMocks()
})

describe("SidePanelOpenMenu", () => {
  it("lists behind the « + » button the page's openers whose tab is not open", async () => {
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={[MEMORY.id]} />)

    await openMenu()

    const items = await screen.findAllByRole("menuitem")
    expect(items.map((item) => item.textContent)).toEqual([`${PLAN.title}Ctrl+P`])
  })

  it("keeps open the menu its hover opened when the pointer clicks the « + » button", async () => {
    renderWithHost(<Page panels={[MEMORY, PLAN, NOTES]} initiallyOpen={[NOTES.id]} />)
    const plus = screen.getByRole("button", { name: "Open in the panel" })

    await userEvent.hover(plus)
    await screen.findByRole("menu")
    await userEvent.click(plus)
    await act(async () => {})

    expect(screen.getByRole("menu")).toBeInTheDocument()
  })

  it("opens a tab in front from the « + » menu, with the focus on it", async () => {
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={[MEMORY.id]} />)

    await openMenu()
    await userEvent.click(await screen.findByRole("menuitem", { name: /How to change your plan/ }))

    const planTab = screen.getByRole("tab", { name: PLAN.title })
    expect(planTab).toHaveAttribute("aria-selected", "true")
    await waitFor(() => expect(planTab).toHaveFocus())
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()
  })

  it("shows no « + » button when the page declares no opener", () => {
    renderWithHost(
      <Page panels={[MEMORY, PLAN]} initiallyOpen={[MEMORY.id]} declaresOpeners={false} />,
    )

    expect(screen.getByRole("tab", { name: MEMORY.title })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Open in the panel" })).not.toBeInTheDocument()
  })

  it("keeps an opener in its place when what it shows changes", async () => {
    const renamedTitle = "What the agent remembers now"
    /** The page, whose memory takes a new title, as a count it shows changes. */
    function RenamingPage() {
      const [title, setTitle] = useState(MEMORY.title)
      return (
        <>
          <button type="button" onClick={() => setTitle(renamedTitle)}>
            Rename
          </button>
          <Page panels={[{ ...MEMORY, title }, PLAN, NOTES]} initiallyOpen={[NOTES.id]} />
        </>
      )
    }
    renderWithHost(<RenamingPage />)

    await userEvent.click(screen.getByRole("button", { name: "Rename" }))
    await act(async () => {})
    await openMenu()

    const items = await screen.findAllByRole("menuitem")
    expect(items.map((item) => item.textContent)).toEqual([
      `${renamedTitle}Ctrl+M`,
      `${PLAN.title}Ctrl+P`,
    ])
  })

  it("keeps one registration while the opener's title changes", async () => {
    const renamedTitle = "What the agent remembers now"
    const onRegister = vi.fn()
    /** The page, whose memory takes a new title, as a count it shows changes. */
    function RenamingPage() {
      const [title, setTitle] = useState(MEMORY.title)
      return (
        <>
          <button type="button" onClick={() => setTitle(renamedTitle)}>
            Rename
          </button>
          <Page panels={[{ ...MEMORY, title }, PLAN]} initiallyOpen={[PLAN.id]} />
        </>
      )
    }
    renderWithHost(
      <RegistrationCounter onRegister={onRegister}>
        <RenamingPage />
      </RegistrationCounter>,
    )

    await userEvent.click(screen.getByRole("button", { name: "Rename" }))
    await act(async () => {})
    await openMenu()

    expect(await screen.findByRole("menuitem", { name: /What the agent remembers now/ })).toBe(
      screen.getAllByRole("menuitem")[0],
    )
    expect(onRegister.mock.calls).toEqual([[MEMORY.id], [PLAN.id]])
  })

  it("keeps an opener whose page makes its icon again at each render", async () => {
    /** A page the React Compiler does not memoize, as a production build may leave one. */
    function UnmemoizedPage() {
      "use no memo"
      const [isOpen, setIsOpen] = useState(true)
      useSidePanelOpener({
        id: MEMORY.id,
        title: MEMORY.title,
        icon: <span aria-hidden>M</span>,
        open: () => setIsOpen(true),
      })
      // Something left to open, so the « + » button shows.
      useSidePanelOpener({ id: PLAN.id, title: PLAN.title, open: () => {} })
      return isOpen ? (
        <SidePanel id={MEMORY.id} title={MEMORY.title} onClose={() => setIsOpen(false)}>
          <p>{MEMORY.title}</p>
        </SidePanel>
      ) : null
    }
    renderWithHost(<UnmemoizedPage />)

    await openMenu()

    // The open tab is still the opener's: the menu leaves it out, and offers the other.
    expect(
      await screen.findByRole("menuitem", { name: /How to change your plan/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("menuitem", { name: /What the agent remembers/ }),
    ).not.toBeInTheDocument()
  })

  it("hides the « + » button once everything the page can open is open", async () => {
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={[MEMORY.id]} />)
    expect(screen.getByRole("button", { name: "Open in the panel" })).toBeInTheDocument()

    await openMenu()
    await userEvent.click(await screen.findByRole("menuitem", { name: /How to change your plan/ }))

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Open in the panel" })).not.toBeInTheDocument(),
    )
  })

  it("gives the focus to a tab a shortcut brings forward while the focus is in the row", async () => {
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={[MEMORY.id, PLAN.id]} />)
    await userEvent.click(screen.getByRole("tab", { name: PLAN.title }))

    await userEvent.keyboard("{Control>}m{/Control}")

    const memoryTab = screen.getByRole("tab", { name: MEMORY.title })
    expect(memoryTab).toHaveAttribute("aria-selected", "true")
    expect(memoryTab).toHaveFocus()
  })
})

/** Says whether the side panel shows, as the page's bar reads it. */
function HostOpenProbe() {
  return <output>{useIsSidePanelHostOpen() ? "open" : "closed"}</output>
}

describe("useIsSidePanelHostOpen", () => {
  it("is false without a host", () => {
    renderWithI18n(<HostOpenProbe />)

    expect(screen.getByRole("status")).toHaveTextContent("closed")
  })

  it("is false with a host that holds no tab", () => {
    renderWithHost(
      <>
        <Page panels={[MEMORY]} />
        <HostOpenProbe />
      </>,
    )

    expect(screen.getByRole("status")).toHaveTextContent("closed")
  })

  it("is true with a host that holds a tab, until it closes", async () => {
    renderWithHost(
      <>
        <Page panels={[MEMORY]} initiallyOpen={[MEMORY.id]} />
        <HostOpenProbe />
      </>,
    )
    expect(screen.getByRole("status")).toHaveTextContent("open")

    await userEvent.click(screen.getByRole("button", { name: "Close the tab" }))
    // The host drops the tabs whose panel closed once the commit is over.
    await act(async () => {})

    expect(screen.getByRole("status")).toHaveTextContent("closed")
  })
})
