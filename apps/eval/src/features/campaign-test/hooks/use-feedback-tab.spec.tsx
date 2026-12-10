import { SidebarProvider } from "@bayes-platform/app-ui/components/sidebar"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { SidePanelHost } from "@bayes-platform/app-ui/compositions/SidePanelHost"
import { SidePanelHostProvider } from "@bayes-platform/app-ui/compositions/SidePanelHostProvider"
import { closeSidePanel, tabTitles } from "@bayes-platform/app-ui/testing/side-panel"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { mockMatchMedia } from "@/test/match-media"
import { renderWithI18n } from "@/test/render-with-i18n"
import { useFeedbackTab } from "./use-feedback-tab"

const FEEDBACK = "How was this session?"
const FORMS = "Form in progress"
const FORMS_TAB_ID = crypto.randomUUID()

/** A session's page as `TesterSessionPage` wires the feedback, beside a tab of the chat's. */
function Session() {
  const feedback = useFeedbackTab()
  const [isFormsOpen, setIsFormsOpen] = useState(false)
  return (
    <main>
      <button type="button" aria-pressed={feedback.isInFront} onClick={feedback.press}>
        End the session and give feedback
      </button>
      <button type="button" onClick={() => setIsFormsOpen(true)}>
        Open the forms
      </button>
      {feedback.isOpen ? (
        <SidePanel id={feedback.id} title={FEEDBACK} onClose={feedback.close}>
          <label>
            Comment
            <textarea
              defaultValue={feedback.draft.values?.comment ?? ""}
              onChange={(event) =>
                feedback.draft.save({ overallRating: 4, comment: event.target.value, answers: {} })
              }
            />
          </label>
        </SidePanel>
      ) : null}
      {isFormsOpen ? (
        <SidePanel id={FORMS_TAB_ID} title={FORMS} onClose={() => setIsFormsOpen(false)}>
          The fields the agent filled
        </SidePanel>
      ) : null}
    </main>
  )
}

function renderSession() {
  mockMatchMedia(() => true)
  return renderWithI18n(
    <SidePanelHostProvider>
      <SidebarProvider>
        <Session />
        <SidePanelHost />
      </SidebarProvider>
    </SidePanelHostProvider>,
  )
}

const feedbackButton = () =>
  screen.getByRole("button", { name: "End the session and give feedback" })

afterEach(() => vi.restoreAllMocks())

describe("useFeedbackTab", () => {
  it("opens the feedback in front, then closes it from the front", async () => {
    renderSession()

    await userEvent.click(feedbackButton())
    expect(await screen.findByRole("complementary", { name: FEEDBACK })).toBeInTheDocument()
    expect(feedbackButton()).toHaveAttribute("aria-pressed", "true")

    await userEvent.click(feedbackButton())
    await waitFor(() => expect(tabTitles()).toEqual([]))
    expect(feedbackButton()).toHaveAttribute("aria-pressed", "false")
  })

  it("brings the feedback in front of another tab, with the focus, and keeps both open", async () => {
    renderSession()
    await userEvent.click(feedbackButton())
    await userEvent.click(screen.getByRole("button", { name: "Open the forms" }))
    expect(await screen.findByRole("tab", { name: FORMS })).toHaveAttribute("aria-selected", "true")
    expect(feedbackButton()).toHaveAttribute("aria-pressed", "false")

    await userEvent.click(feedbackButton())

    expect(screen.getByRole("tab", { name: FEEDBACK })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tab", { name: FEEDBACK })).toHaveFocus()
    expect(feedbackButton()).toHaveAttribute("aria-pressed", "true")
    expect(tabTitles()).toEqual([FEEDBACK, FORMS])
  })

  it("keeps what the tester wrote once the panel closes, and shows it as the feedback opens again", async () => {
    renderSession()
    await userEvent.click(feedbackButton())
    await userEvent.type(await screen.findByRole("textbox", { name: "Comment" }), "Clear answers")

    // The panel's options close every tab, the feedback's with them.
    await closeSidePanel()
    await waitFor(() => expect(tabTitles()).toEqual([]))
    await userEvent.click(feedbackButton())

    expect(await screen.findByRole("textbox", { name: "Comment" })).toHaveValue("Clear answers")
  })
})
