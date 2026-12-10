import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { useShowSidePanelTab } from "@bayes-platform/app-ui/compositions/use-show-side-panel-tab"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ReactElement, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { renderWithI18n } from "../test/render-with-i18n"

type PagePanel = {
  /** The page's button that opens and closes the panel. */
  name: string
  title: string
  description?: string
}

const MEMORY = { name: "Memory", title: "What the agent remembers" } satisfies PagePanel
const PLAN = { name: "Plan", title: "How to change your plan" } satisfies PagePanel

type PageProps = {
  panels: PagePanel[]
  /** The names of the panels open from the start, in the order they open. */
  initiallyOpen?: string[]
}

/** A page with a button per panel, which renders each open panel in the order it opened. */
function Page({ panels, initiallyOpen = [] }: PageProps) {
  const [openNames, setOpenNames] = useState(initiallyOpen)
  const close = (name: string) => setOpenNames((current) => current.filter((open) => open !== name))
  return (
    <main>
      {panels.map((panel) => (
        <button
          key={panel.name}
          type="button"
          onClick={() =>
            setOpenNames((current) =>
              current.includes(panel.name)
                ? current.filter((open) => open !== panel.name)
                : [...current, panel.name],
            )
          }
        >
          {panel.name}
        </button>
      ))}
      {openNames.map((name) => {
        const panel = panels.find((candidate) => candidate.name === name)
        return panel ? (
          <SidePanel
            key={name}
            title={panel.title}
            description={panel.description}
            onClose={() => close(name)}
          >
            <label>
              Note
              <input />
            </label>
          </SidePanel>
        ) : null
      })}
    </main>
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

/** A laptop or a phone: whether the panel's breakpoint, and every other one, matches. */
function mockMatchMedia(matches: boolean) {
  // Safe: the panel reads only `matches` and the change listeners of the list.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

/** Lets the host drop the tabs whose panel closed, which it does once the commit is over. */
const settle = () => act(async () => {})

const tabNames = () => screen.getAllByRole("tab").map((tab) => tab.textContent)

// A failed assertion must not leave the next test on a mocked breakpoint.
afterEach(() => {
  vi.restoreAllMocks()
})

describe("SidePanelHost", () => {
  it("shows each open panel as a tab of one panel, the last opened in front", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY, PLAN]} />)

    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    await userEvent.click(screen.getByRole("button", { name: "Plan" }))

    expect(screen.getAllByRole("complementary")).toHaveLength(1)
    expect(tabNames()).toEqual([MEMORY.title, PLAN.title])
    expect(screen.getByRole("tab", { name: PLAN.title })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tabpanel", { name: PLAN.title })).toBeVisible()
    // A hidden element has no accessible name: the panel is found by the tab that labels it.
    const memoryTab = screen.getByRole("tab", { name: MEMORY.title })
    const memoryPanel = screen
      .getAllByRole("tabpanel", { hidden: true })
      .find((tabPanel) => tabPanel.getAttribute("aria-labelledby") === memoryTab.id)
    expect(memoryPanel).toBeDefined()
    expect(memoryPanel).not.toBeVisible()
  })

  it("keeps what a tab holds while another is in front", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY, PLAN]} />)
    await userEvent.click(screen.getByRole("button", { name: "Memory" }))
    await userEvent.click(screen.getByRole("button", { name: "Plan" }))

    await userEvent.click(screen.getByRole("tab", { name: MEMORY.title }))
    await userEvent.type(screen.getByRole("textbox", { name: "Note" }), "The dog is called Rex")
    await userEvent.click(screen.getByRole("tab", { name: PLAN.title }))
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveValue("")
    await userEvent.click(screen.getByRole("tab", { name: MEMORY.title }))

    expect(screen.getByRole("textbox", { name: "Note" })).toHaveValue("The dog is called Rex")
  })

  it("shows a panel's description as the first line of its tab", async () => {
    mockMatchMedia(true)
    const description = "Only you and the agent see it."
    renderWithHost(<Page panels={[{ ...MEMORY, description }]} initiallyOpen={["Memory"]} />)

    const tabPanel = screen.getByRole("tabpanel", { name: MEMORY.title })
    expect(tabPanel.firstElementChild).toHaveTextContent(description)
    expect(within(tabPanel).getByRole("textbox", { name: "Note" })).toBeInTheDocument()
  })

  it("closes a tab by its button, and the panel with its last tab", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={["Memory", "Plan"]} />)

    // Each close button says which tab it closes.
    await userEvent.click(screen.getByRole("button", { name: `Close the tab ${MEMORY.title}` }))
    await settle()
    expect(tabNames()).toEqual([PLAN.title])

    await userEvent.click(screen.getByRole("button", { name: `Close the tab ${PLAN.title}` }))
    await settle()
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("closes every tab with a click of the panel's options button", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={["Memory", "Plan"]} />)

    // As in Claude Desktop, a click closes the panel; the pointer that rests opens its options.
    await userEvent.click(screen.getByRole("button", { name: "Panel options" }))
    await settle()

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("shows the panel's widths and its closing to the pointer that rests on its options", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={["Memory", "Plan"]} />)

    await userEvent.hover(screen.getByRole("button", { name: "Panel options" }))
    expect(await screen.findByRole("group", { name: "Panel width" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Close the panel" }))
    await settle()

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("opens the panel's options for a finger's press, and leaves the panel open", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={["Memory", "Plan"]} />)

    // A finger cannot rest on the button: its press is the one way to the options.
    await userEvent.pointer({
      keys: "[TouchA]",
      target: screen.getByRole("button", { name: "Panel options" }),
    })
    await settle()

    expect(await screen.findByRole("group", { name: "Panel width" })).toBeInTheDocument()
    expect(tabNames()).toEqual([MEMORY.title, PLAN.title])
  })

  it("keeps a plain close button where the panel has one width", async () => {
    mockMatchMedia(false)
    renderWithHost(<Page panels={[MEMORY]} initiallyOpen={["Memory"]} />)

    expect(screen.queryByRole("button", { name: "Panel options" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Close the panel" }))
    await settle()

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("picks a width of the panel from its options, which the keyboard opens", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY]} initiallyOpen={["Memory"]} />)

    screen.getByRole("button", { name: "Panel options" }).focus()
    await userEvent.keyboard("{Enter}")
    const widths = await screen.findByRole("group", { name: "Panel width" })
    const half = within(widths).getByRole("button", { name: "50%" })
    await userEvent.click(half)

    expect(half).toHaveAttribute("aria-pressed", "true")
  })

  it("closes the tab in front on Escape, and gives the focus back once the last closes", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY, PLAN]} />)
    const memoryButton = screen.getByRole("button", { name: "Memory" })
    await userEvent.click(memoryButton)
    expect(screen.getByRole("tab", { name: MEMORY.title })).toHaveFocus()
    await userEvent.click(screen.getByRole("button", { name: "Plan" }))
    expect(screen.getByRole("tab", { name: PLAN.title })).toHaveFocus()

    await userEvent.keyboard("{Escape}")
    await settle()
    expect(tabNames()).toEqual([MEMORY.title])
    expect(screen.getByRole("tab", { name: MEMORY.title })).toHaveFocus()

    // From inside the tab's body, which the page renders.
    await userEvent.click(screen.getByRole("textbox", { name: "Note" }))
    await userEvent.keyboard("{Escape}")
    await settle()
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(memoryButton).toHaveFocus()
  })

  it("gives the focus back to what opened the panel once its last tab closes over the page", async () => {
    mockMatchMedia(false)
    renderWithHost(<Page panels={[MEMORY]} />)
    const memoryButton = screen.getByRole("button", { name: "Memory" })
    memoryButton.focus()
    await userEvent.keyboard("{Enter}")
    expect(screen.getByRole("tab", { name: MEMORY.title })).toHaveFocus()
    expect(memoryButton.closest("[inert]")).not.toBeNull()

    await userEvent.keyboard("{Escape}")
    await settle()

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(memoryButton.closest("[inert]")).toBeNull()
    expect(memoryButton).toHaveFocus()
  })

  it("shows no tooltip on a title that shows whole", async () => {
    mockMatchMedia(true)
    renderWithHost(<Page panels={[MEMORY]} initiallyOpen={["Memory"]} />)

    const tab = screen.getByRole("tab", { name: MEMORY.title })
    await userEvent.hover(within(tab).getByText(MEMORY.title))
    // Longer than the tooltip's delay: nothing comes.
    await act(() => new Promise((resolve) => setTimeout(resolve, 800)))
    expect(screen.getAllByText(MEMORY.title)).toHaveLength(1)
  })

  it("names a long title whole in a tooltip, and reaches each close button by the keyboard", async () => {
    mockMatchMedia(true)
    // The tests' layout measures nothing: a title wider than its room says it is cut.
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(400)
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(192)
    const panels = Array.from({ length: 10 }, (_, index) => ({
      name: `Resource ${index + 1}`,
      title: `Resource ${index + 1}: ${"a video about the way the agent answers ".repeat(2)}`.slice(
        0,
        80,
      ),
    }))
    renderWithHost(<Page panels={panels} initiallyOpen={panels.map((panel) => panel.name)} />)

    const lastTitle = panels.at(-1)?.title ?? ""
    const frontTab = screen.getByRole("tab", { name: lastTitle })
    expect(frontTab).toHaveAttribute("aria-selected", "true")

    await userEvent.hover(within(frontTab).getByText(lastTitle))
    // The tooltip shows a moment after the pointer comes over the title.
    await waitFor(() => expect(screen.getAllByText(lastTitle)).toHaveLength(2))

    const reached = new Set<Element | null>()
    for (let step = 0; step < 40; step++) {
      await userEvent.tab()
      reached.add(document.activeElement)
    }
    for (const closeButton of screen.getAllByRole("button", { name: /^Close the tab / })) {
      expect(reached).toContain(closeButton)
    }
  })

  it("covers the page below a laptop's width, with every tab, and keeps the page inert", async () => {
    mockMatchMedia(false)
    renderWithHost(<Page panels={[MEMORY, PLAN]} initiallyOpen={["Memory", "Plan"]} />)

    expect(screen.getAllByRole("complementary")).toHaveLength(1)
    expect(tabNames()).toEqual([MEMORY.title, PLAN.title])
    expect(screen.getByRole("button", { name: "Memory" }).closest("[inert]")).not.toBeNull()

    await userEvent.keyboard("{Escape}")
    await settle()

    expect(tabNames()).toEqual([MEMORY.title])
    expect(screen.getByRole("button", { name: "Memory" }).closest("[inert]")).not.toBeNull()
  })

  it("renders a panel as before where no shell gives a host", () => {
    mockMatchMedia(true)
    renderWithI18n(
      <SidebarProvider>
        <Page panels={[MEMORY]} initiallyOpen={["Memory"]} />
      </SidebarProvider>,
    )

    const panel = screen.getByRole("complementary", { name: MEMORY.title })
    expect(within(panel).getByRole("heading", { level: 2, name: MEMORY.title })).toBeVisible()
    expect(screen.queryByRole("tab")).not.toBeInTheDocument()
  })
})

/** Five panels, each named and titled "Resource" and its rank. */
const RESOURCES = Array.from({ length: 5 }, (_, index) => ({
  name: `Resource ${index + 1}`,
  title: `Resource ${index + 1}`,
}))

/** The names of the five panels, open from the start in their order. */
const ALL_RESOURCES = RESOURCES.map((resource) => resource.name)

/** The width each tab takes in the row, in pixels. */
const TAB_WIDTH = 100

/**
 * Lays the row of tabs out as a browser does, which the tests' DOM does not: the row `rowWidth`
 * pixels wide, each tab `TAB_WIDTH`. The « More tabs » button takes 28 pixels.
 */
function layOutRow(rowWidth: number) {
  const measure = Element.prototype.getBoundingClientRect
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.getAttribute("data-slot") === "tabs") return new DOMRect(0, 0, rowWidth, 48)
    if (this.hasAttribute("data-side-panel-tab")) return new DOMRect(0, 0, TAB_WIDTH, 32)
    return measure.call(this)
  })
}

const openMoreTabs = () => userEvent.click(screen.getByRole("button", { name: "More tabs" }))

const menuItemNames = async () =>
  (await screen.findAllByRole("menuitem")).map((item) => item.textContent)

describe("SidePanelHost's row of tabs", () => {
  // 340 pixels hold three tabs beside the « More tabs » button, not five.
  const NARROW_ROW = 340

  it("keeps in the row the tabs that fit and lists the others under « More tabs »", async () => {
    mockMatchMedia(true)
    layOutRow(NARROW_ROW)
    renderWithHost(<Page panels={RESOURCES} initiallyOpen={ALL_RESOURCES} />)
    await userEvent.click(screen.getByRole("tab", { name: "Resource 1" }))

    expect(tabNames()).toEqual(["Resource 1", "Resource 2", "Resource 3"])
    // The row never scrolls: what does not fit is in the menu.
    expect(screen.getByRole("tablist")).not.toHaveClass("overflow-x-auto")
    await openMoreTabs()
    expect(await menuItemNames()).toEqual(["Resource 4", "Resource 5"])
  })

  it("keeps the active tab in the row, in place of the last one that fits", () => {
    mockMatchMedia(true)
    layOutRow(NARROW_ROW)
    renderWithHost(<Page panels={RESOURCES} initiallyOpen={ALL_RESOURCES} />)

    expect(tabNames()).toEqual(["Resource 1", "Resource 2", "Resource 5"])
    expect(screen.getByRole("tab", { name: "Resource 5" })).toHaveAttribute("aria-selected", "true")
  })

  it("brings a hidden tab forward from « More tabs », with the focus on it", async () => {
    mockMatchMedia(true)
    layOutRow(NARROW_ROW)
    renderWithHost(<Page panels={RESOURCES} initiallyOpen={ALL_RESOURCES} />)

    await openMoreTabs()
    await userEvent.click(await screen.findByRole("menuitem", { name: "Resource 3" }))

    expect(tabNames()).toEqual(["Resource 1", "Resource 2", "Resource 3"])
    const chosenTab = screen.getByRole("tab", { name: "Resource 3" })
    expect(chosenTab).toHaveAttribute("aria-selected", "true")
    await waitFor(() => expect(chosenTab).toHaveFocus())
    await openMoreTabs()
    expect(await menuItemNames()).toEqual(["Resource 4", "Resource 5"])
  })

  it("shows no « More tabs » button when every tab fits", () => {
    mockMatchMedia(true)
    layOutRow(RESOURCES.length * TAB_WIDTH)
    renderWithHost(<Page panels={RESOURCES} initiallyOpen={ALL_RESOURCES} />)

    expect(tabNames()).toEqual(RESOURCES.map((resource) => resource.title))
    expect(screen.queryByRole("button", { name: "More tabs" })).not.toBeInTheDocument()
  })
})

const PICKS = ["Invoice", "Receipt"]

type PickingPageProps = {
  /** Whether the panel mounts again for each pick, as one keyed by what it shows does. */
  isKeyed: boolean
}

/**
 * A page whose list fills one tab with what the person picks, beside a panel of its own: each
 * pick brings the tab in front, as a list of documents does.
 */
function PickingPage({ isKeyed }: PickingPageProps) {
  const [picked, setPicked] = useState<string | null>(null)
  const [isMemoryOpen, setIsMemoryOpen] = useState(false)
  const showTab = useShowSidePanelTab()
  return (
    <main>
      {PICKS.map((pick) => (
        <button
          key={pick}
          type="button"
          onClick={() => {
            setPicked(pick)
            showTab("picked")
          }}
        >
          {pick}
        </button>
      ))}
      <button type="button" onClick={() => setIsMemoryOpen(true)}>
        {MEMORY.name}
      </button>
      {picked ? (
        <SidePanel
          key={isKeyed ? picked : "picked"}
          id="picked"
          title={picked}
          onClose={() => setPicked(null)}
        >
          {picked} in full
        </SidePanel>
      ) : null}
      {isMemoryOpen ? (
        <SidePanel id="memory" title={MEMORY.title} onClose={() => setIsMemoryOpen(false)}>
          What the agent remembers
        </SidePanel>
      ) : null}
    </main>
  )
}

describe("SidePanelHost's picks", () => {
  it.each([
    { panel: "mounts again for each pick", isKeyed: true },
    { panel: "stays mounted", isKeyed: false },
  ])("brings a new pick in front, with the focus, when its panel $panel", async ({ isKeyed }) => {
    mockMatchMedia(true)
    renderWithHost(<PickingPage isKeyed={isKeyed} />)
    await userEvent.click(screen.getByRole("button", { name: "Invoice" }))
    await userEvent.click(screen.getByRole("button", { name: MEMORY.name }))
    expect(screen.getByRole("tab", { name: MEMORY.title })).toHaveAttribute("aria-selected", "true")

    await userEvent.click(screen.getByRole("button", { name: "Receipt" }))
    await settle()

    expect(tabNames()).toEqual(["Receipt", MEMORY.title])
    const pickedTab = screen.getByRole("tab", { name: "Receipt" })
    expect(pickedTab).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("Receipt in full")).toBeVisible()
    await waitFor(() => expect(pickedTab).toHaveFocus())
  })

  it("brings the same pick in front again, with the focus", async () => {
    mockMatchMedia(true)
    renderWithHost(<PickingPage isKeyed />)
    await userEvent.click(screen.getByRole("button", { name: "Invoice" }))
    await userEvent.click(screen.getByRole("button", { name: MEMORY.name }))

    await userEvent.click(screen.getByRole("button", { name: "Invoice" }))

    const pickedTab = screen.getByRole("tab", { name: "Invoice" })
    expect(pickedTab).toHaveAttribute("aria-selected", "true")
    await waitFor(() => expect(pickedTab).toHaveFocus())
  })
})
