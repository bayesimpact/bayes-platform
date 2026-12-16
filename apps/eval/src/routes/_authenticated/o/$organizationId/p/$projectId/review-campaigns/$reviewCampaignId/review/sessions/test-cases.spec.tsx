import {
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  EvalConversationDatasetsRoutes,
  EvalReviewerTestCasesRoutes,
} from "@bayes-platform/eval-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay } from "msw"
import { describe, expect, it } from "vitest"
import { campaignOf, reviewSessionUrlOf } from "@/test/eval-urls"
import {
  buildParticipantWorld,
  buildReviewerEvaluatorWorld,
  type EvalWorld,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

const CAMPAIGN = "Pricing questions"
const SAVE_BUTTON = { name: "Save as test case" }
const DRAFTED_INPUT = "Which plan should the Riverside team of five pick for shared workspaces?"

/** A session of a campaign, by its place in the list: the first one is still to review. */
const sessionOf = (world: EvalWorld, index = 0, campaign = CAMPAIGN) =>
  required(world.reviewSessions[campaignOf(world, campaign).id]?.[index], `session ${index}`)

const firstReplyOf = (world: EvalWorld) =>
  required(
    sessionOf(world).transcript.find((message) => message.role === "assistant"),
    "the first reply",
  )

function openSession(world: EvalWorld, campaign = CAMPAIGN) {
  server.use(...worldHandlers(world))
  return renderApp(reviewSessionUrlOf(world, campaign, 0))
}

/** Waits for the transcript, whatever the buttons under its replies. */
const findTranscript = () => screen.findByText(/For a team of five/)

/** Opens the dialog of the first reply of the page. */
async function openDialog() {
  const [save] = await screen.findAllByRole("button", SAVE_BUTTON)
  await waitFor(() => expect(save).toBeEnabled())
  await userEvent.click(required(save, "the button of the first reply"))
  return within(await screen.findByRole("dialog", SAVE_BUTTON))
}

describe("a reply of a tester's session saved as a test case", () => {
  it("saves a good answer in a dataset of the workspace", async () => {
    const world = buildReviewerEvaluatorWorld()
    openSession(world)
    const dialog = await openDialog()

    // A good answer, in the workspace's first dataset, is what the dialog opens with.
    expect(dialog.getByRole("radio", { name: /^Good answer/ })).toBeChecked()
    expect(
      dialog.getByRole("button", { name: "Dataset: Regression set · 2 records" }),
    ).toBeInTheDocument()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    expect(await dialog.findByRole("textbox", { name: "Input" })).toHaveValue(DRAFTED_INPUT)
    await userEvent.click(dialog.getByRole("button", { name: "Save test case" }))

    expect(await screen.findByText("Test case saved to Regression set")).toBeInTheDocument()
    expect(world.savedTestCases).toEqual([
      {
        datasetId: world.conversationDatasets[0]?.dataset.id,
        newDatasetName: null,
        input: DRAFTED_INPUT,
        expectedOutput: firstReplyOf(world).content,
        comment: null,
      },
    ])
    expect(screen.queryByRole("dialog", SAVE_BUTTON)).not.toBeInTheDocument()
  })

  it("asks what is wrong with a bad answer, and drafts the answer to aim for", async () => {
    const world = buildReviewerEvaluatorWorld()
    openSession(world)
    const dialog = await openDialog()

    await userEvent.click(dialog.getByRole("radio", { name: /^Bad answer/ }))
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    expect(await dialog.findByText("Say what is wrong with this answer.")).toBeInTheDocument()

    await userEvent.type(
      dialog.getByRole("textbox", { name: "What is wrong with this answer?" }),
      "It gives no price",
    )
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))

    expect(await dialog.findByRole("textbox", { name: "Expected answer" })).toHaveValue(
      "The Pro plan, billed per seat. (It gives no price)",
    )
  })

  it("anonymizes the input, and switches it to the last message", async () => {
    openSession(buildReviewerEvaluatorWorld())
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    const input = await dialog.findByRole("textbox", { name: "Input" })

    await userEvent.click(dialog.getByRole("button", { name: "Anonymize" }))
    await waitFor(() =>
      expect(input).toHaveValue(
        "Which plan should the [name] team of five pick for shared workspaces?",
      ),
    )
    expect(dialog.getByText("Anonymized")).toBeInTheDocument()

    await userEvent.click(dialog.getByRole("button", { name: "Exact last message" }))
    expect(input).toHaveValue("Which plan should a team of five pick?")
    expect(dialog.queryByText("Anonymized")).not.toBeInTheDocument()
  })

  it("creates a dataset with the record", async () => {
    const world = buildReviewerEvaluatorWorld()
    world.conversationDatasets = []
    openSession(world)
    const dialog = await openDialog()

    // With no dataset yet, the record goes to a new one.
    await userEvent.type(dialog.getByRole("textbox", { name: "New dataset name" }), "Plans")
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    expect(await dialog.findByText("Plans (new)")).toBeInTheDocument()
    await userEvent.click(dialog.getByRole("button", { name: "Save test case" }))

    expect(await screen.findByText("Test case saved to Plans")).toBeInTheDocument()
    expect(world.savedTestCases).toMatchObject([{ datasetId: null, newDatasetName: "Plans" }])
  })

  it("keeps the texts when the save fails, and the dataset it was going to", async () => {
    const world = buildReviewerEvaluatorWorld()
    openSession(world)
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    const input = await dialog.findByRole("textbox", { name: "Input" })
    await userEvent.clear(input)
    await userEvent.type(input, "Which plan for five people?")
    // Someone deletes the dataset before the save.
    world.conversationDatasets = []
    await userEvent.click(dialog.getByRole("button", { name: "Save test case" }))

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "The test case could not be saved. Try again.",
    )
    expect(input).toHaveValue("Which plan for five people?")
    expect(dialog.getByText("Regression set")).toBeInTheDocument()
    expect(world.savedTestCases).toEqual([])
  })

  it("keeps the dialog when the save fails on the project's only dataset, gone meanwhile", async () => {
    // Without the right to create one, no dataset is left to save to.
    const world = buildReviewerEvaluatorWorld([EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION])
    const { queryClient } = openSession(world)
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    const input = await dialog.findByRole("textbox", { name: "Input" })
    world.conversationDatasets = []
    await userEvent.click(dialog.getByRole("button", { name: "Save test case" }))

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "The test case could not be saved. Try again.",
    )
    // The list of datasets, read again, is empty.
    await queryClient.refetchQueries({ type: "active" })
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(screen.getByRole("dialog", SAVE_BUTTON)).toBeInTheDocument()
    expect(input).toBeInTheDocument()
    expect(input).toHaveValue(DRAFTED_INPUT)
  })

  it("stays open while the test case is saved", async () => {
    openSession(buildReviewerEvaluatorWorld())
    server.use(
      mockRoute(EvalReviewerTestCasesRoutes.createOne, async () => {
        await delay("infinite")
        return apiError(500)
      }),
    )
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    await userEvent.click(await dialog.findByRole("button", { name: "Save test case" }))
    await userEvent.keyboard("{Escape}")

    expect(screen.getByRole("dialog", SAVE_BUTTON)).toBeInTheDocument()
    expect(dialog.getByRole("button", { name: "Save test case" })).toBeDisabled()
  })

  it("saves to the dataset picked, deleted while the first step is open, rather than a new one", async () => {
    const world = buildReviewerEvaluatorWorld()
    const { queryClient } = openSession(world)
    const dialog = await openDialog()
    world.conversationDatasets = []
    await queryClient.refetchQueries({ type: "active" })
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))

    expect(await dialog.findByText("Regression set")).toBeInTheDocument()
    expect(dialog.queryByText(/\(new\)/)).not.toBeInTheDocument()
  })

  it("comes back to what was settled, from the review", async () => {
    openSession(buildReviewerEvaluatorWorld())
    const dialog = await openDialog()
    await userEvent.type(
      dialog.getByRole("textbox", { name: "What is good about this answer?" }),
      "It names the plan",
    )
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    await userEvent.click(await dialog.findByRole("button", { name: "Back" }))

    expect(
      await dialog.findByRole("textbox", { name: "What is good about this answer?" }),
    ).toHaveValue("It names the plan")
  })

  it("lets the person ask again for the context of the conversation when its draft fails", async () => {
    openSession(buildReviewerEvaluatorWorld())
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    const input = await dialog.findByRole("textbox", { name: "Input" })
    await userEvent.click(dialog.getByRole("button", { name: "Exact last message" }))
    server.use(
      mockRoute(EvalReviewerTestCasesRoutes.draftInput, () => apiError(502), { once: true }),
    )
    await userEvent.click(dialog.getByRole("button", { name: "Conversation context" }))

    expect(await dialog.findByText(/^The question could not be drafted/)).toBeInTheDocument()
    // The text is still the last message, and so is the mode.
    expect(input).toHaveValue("Which plan should a team of five pick?")
    expect(dialog.getByRole("button", { name: "Exact last message" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await userEvent.click(dialog.getByRole("button", { name: "Conversation context" }))
    await waitFor(() => expect(input).toHaveValue(DRAFTED_INPUT))
  })

  it("keeps the input when it could not be anonymized", async () => {
    openSession(buildReviewerEvaluatorWorld())
    server.use(mockRoute(EvalReviewerTestCasesRoutes.anonymize, () => apiError(502)))
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))
    await userEvent.click(await dialog.findByRole("button", { name: "Anonymize" }))

    expect(
      await dialog.findByText("The input could not be anonymized. Try again."),
    ).toBeInTheDocument()
    expect(dialog.getByRole("textbox", { name: "Input" })).toHaveValue(DRAFTED_INPUT)
  })

  it("offers to draft again when the LLM fails", async () => {
    openSession(buildReviewerEvaluatorWorld())
    server.use(
      mockRoute(EvalReviewerTestCasesRoutes.draftInput, () => apiError(503), { once: true }),
    )
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))

    expect(await dialog.findByText("The test case could not be drafted")).toBeInTheDocument()
    await userEvent.click(dialog.getByRole("button", { name: "Try again" }))
    expect(await dialog.findByRole("textbox", { name: "Input" })).toHaveValue(DRAFTED_INPUT)
  })

  it("says that a cut reply has no content to save, with no retry", async () => {
    openSession(buildReviewerEvaluatorWorld())
    server.use(mockRoute(EvalReviewerTestCasesRoutes.draftInput, () => apiError(422)))
    const dialog = await openDialog()
    await userEvent.click(dialog.getByRole("button", { name: "Next" }))

    expect(
      await dialog.findByText("This answer has no content to save as a test case."),
    ).toBeInTheDocument()
    expect(dialog.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument()
  })

  it("tells nothing of the tester's opinion before the review", async () => {
    const world = buildReviewerEvaluatorWorld()
    const comment = required(sessionOf(world).testerFeedback?.comment, "the tester's comment")
    openSession(world)
    const dialog = await openDialog()

    expect(dialog.getByRole("textbox", { name: "What is good about this answer?" })).toHaveValue("")
    expect(screen.queryByText(comment)).not.toBeInTheDocument()
  })
})

describe("the button that saves a reply as a test case", () => {
  it("shows on a closed campaign", async () => {
    openSession(buildReviewerEvaluatorWorld(), "Spring review")
    const [save] = await screen.findAllByRole("button", SAVE_BUTTON)
    await waitFor(() => expect(save).toBeEnabled())
  })

  it("shows under the agent's replies that say something, and nothing else", async () => {
    const world = buildReviewerEvaluatorWorld()
    const { transcript } = sessionOf(world)
    const reply = firstReplyOf(world)
    transcript.push({ ...reply, id: crypto.randomUUID(), content: "", toolCalls: [] })
    openSession(world)

    await findTranscript()
    const replies = transcript.filter(
      (message) => message.role === "assistant" && message.content !== "",
    )
    expect(await screen.findAllByRole("button", SAVE_BUTTON)).toHaveLength(replies.length)
  })

  it("does not show under the agent's greeting, which answers nobody", async () => {
    const world = buildReviewerEvaluatorWorld()
    const { transcript } = sessionOf(world)
    const replyCount = transcript.filter((message) => message.role === "assistant").length
    transcript.unshift({
      ...firstReplyOf(world),
      id: crypto.randomUUID(),
      content: "Hello, how can I help you?",
      toolCalls: [],
    })
    openSession(world)

    await screen.findByText("Hello, how can I help you?")
    expect(await screen.findAllByRole("button", SAVE_BUTTON)).toHaveLength(replyCount)
  })

  it("does not show to a reviewer who does not evaluate the project", async () => {
    openSession(buildParticipantWorld())

    await findTranscript()
    expect(screen.queryByRole("button", SAVE_BUTTON)).not.toBeInTheDocument()
  })

  it("does not show without a dataset nor the right to create one", async () => {
    const world = buildReviewerEvaluatorWorld([EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION])
    world.conversationDatasets = []
    openSession(world)

    await findTranscript()
    await waitFor(() => expect(screen.queryByRole("button", SAVE_BUTTON)).not.toBeInTheDocument())
  })

  it("stays disabled when the datasets do not load, under a transcript that shows", async () => {
    openSession(buildReviewerEvaluatorWorld())
    let requestCount = 0
    server.use(
      mockRoute(EvalConversationDatasetsRoutes.getAll, () => {
        requestCount += 1
        return apiError(500)
      }),
    )

    await findTranscript()
    await waitFor(() => expect(requestCount).toBeGreaterThan(0))
    for (const save of screen.getAllByRole("button", SAVE_BUTTON)) expect(save).toBeDisabled()
  })
})
