import {
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  StudioTestCasesRoutes,
} from "@bayes-platform/studio-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { buildStudioWorld, type StudioWorld } from "@/test/factories/studio-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"
import { sessionUrlOf } from "@/test/studio-urls"

const CONVERSATION = "Refund after a downgrade"

/** The main world, for a person who may change the project's datasets, which has one. */
function buildTestCaseWorld(
  permissions: string[] = [EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION],
) {
  const world = buildStudioWorld()
  for (const project of world.projects) project.permissions.push(...permissions)
  world.testCaseDatasets = [{ id: crypto.randomUUID(), name: "Regression set", recordCount: 4 }]
  return world
}

/** Opens the conversation and the dialog of its first reply. */
async function openDialogInApp(world: StudioWorld) {
  server.use(...worldHandlers(world))
  const { queryClient } = renderApp(sessionUrlOf(world, CONVERSATION))
  const [save] = await screen.findAllByRole("button", { name: "Save as test case" })
  await waitFor(() => expect(save).toBeEnabled())
  await userEvent.click(required(save, "the button of the first reply"))
  const dialog = await screen.findByRole("dialog", { name: "Save as test case" })
  return { dialog, queryClient }
}

const openDialog = async (world: StudioWorld) => (await openDialogInApp(world)).dialog

/** The first reply of the conversation that ended as it should, which the dialog saves. */
function firstReplyOf(world: StudioWorld) {
  const session = required(
    Object.values(world.conversationSessions)
      .flat()
      .find((candidate) => candidate.title === CONVERSATION),
    "the conversation",
  )
  return required(
    world.messages[session.id]?.find((message) => message.role === "assistant"),
    "its first reply",
  )
}

describe("a reply saved as a test case", () => {
  it("keeps a good answer as the reference, in a dataset of the project", async () => {
    const world = buildTestCaseWorld()
    const dialog = await openDialog(world)
    const [dataset] = world.testCaseDatasets

    // A good answer, in the project's first dataset, is what the step opens with.
    expect(within(dialog).getByRole("radio", { name: /^Good answer/ })).toBeChecked()
    expect(
      within(dialog).getByRole("button", { name: "Dataset: Regression set · 4 records" }),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Next" }))

    const input = await within(dialog).findByRole("textbox", { name: "Input" })
    expect(input).toHaveValue("How is a refund counted after a downgrade to a smaller plan?")
    const expected = (
      within(dialog).getByRole("textbox", { name: "Expected answer" }) as
        | HTMLTextAreaElement
        | undefined
    )?.value
    await userEvent.click(within(dialog).getByRole("button", { name: "Save test case" }))

    await waitFor(() =>
      expect(world.savedTestCases).toEqual([
        {
          datasetId: dataset?.id,
          newDatasetName: null,
          input: "How is a refund counted after a downgrade to a smaller plan?",
          expectedOutput: expected,
          comment: null,
          agentMessageId: firstReplyOf(world).id,
        },
      ]),
    )
    expect(await screen.findByText("Test case saved to Regression set")).toBeInTheDocument()
    expect(screen.queryByRole("dialog", { name: "Save as test case" })).not.toBeInTheDocument()
  })

  it("asks what is wrong with a bad answer, and drafts the answer to aim for", async () => {
    const world = buildTestCaseWorld()
    const dialog = await openDialog(world)

    await userEvent.click(within(dialog).getByRole("radio", { name: /^Bad answer/ }))
    await userEvent.click(within(dialog).getByRole("button", { name: "Next" }))
    expect(
      await within(dialog).findByText("Say what is wrong with this answer."),
    ).toBeInTheDocument()

    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "What is wrong with this answer?" }),
      "It forgets the days already used",
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Next" }))

    expect(await within(dialog).findByRole("textbox", { name: "Expected answer" })).toHaveValue(
      "The refund is counted by day. (It forgets the days already used)",
    )
  })

  it("switches the input to the last message, and takes the personal data out of it", async () => {
    const world = buildTestCaseWorld()
    const dialog = await openDialog(world)
    await userEvent.click(within(dialog).getByRole("button", { name: "Next" }))
    const input = await within(dialog).findByRole("textbox", { name: "Input" })

    await userEvent.click(within(dialog).getByRole("button", { name: "Anonymize" }))
    await waitFor(() =>
      expect(input).toHaveValue("How is a refund counted after a downgrade to [plan]?"),
    )
    expect(within(dialog).getByText("Anonymized")).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole("button", { name: "Exact last message" }))
    expect(input).toHaveValue("And after a downgrade?")
    expect(within(dialog).queryByText("Anonymized")).not.toBeInTheDocument()
  })

  it("lets the person ask again for the context of the conversation when its draft fails", async () => {
    const dialog = await openDialog(buildTestCaseWorld())
    await userEvent.click(within(dialog).getByRole("button", { name: "Next" }))
    const input = await within(dialog).findByRole("textbox", { name: "Input" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Exact last message" }))
    server.use(mockRoute(StudioTestCasesRoutes.draftInput, () => apiError(502), { once: true }))
    await userEvent.click(within(dialog).getByRole("button", { name: "Conversation context" }))

    expect(
      await within(dialog).findByText(/^The question could not be drafted/),
    ).toBeInTheDocument()
    // The text is still the last message, and so is the mode.
    expect(input).toHaveValue("And after a downgrade?")
    expect(within(dialog).getByRole("button", { name: "Exact last message" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Conversation context" }))
    await waitFor(() =>
      expect(input).toHaveValue("How is a refund counted after a downgrade to a smaller plan?"),
    )
  })

  it("keeps the dialog when the save fails on the project's only dataset, gone meanwhile", async () => {
    // Without the right to create one, no dataset is left to save to.
    const world = buildTestCaseWorld()
    const { dialog, queryClient } = await openDialogInApp(world)
    await userEvent.click(within(dialog).getByRole("button", { name: "Next" }))
    const input = await within(dialog).findByRole("textbox", { name: "Input" })
    world.testCaseDatasets = []
    await userEvent.click(within(dialog).getByRole("button", { name: "Save test case" }))

    expect(await within(dialog).findByRole("alert")).toBeInTheDocument()
    // The list of datasets, read again, is empty.
    await queryClient.refetchQueries({ type: "active" })
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(screen.getByRole("dialog", { name: "Save as test case" })).toBeInTheDocument()
    expect(within(dialog).getByText("Regression set")).toBeInTheDocument()
    expect(input).toBeInTheDocument()
    expect(input).toHaveValue("How is a refund counted after a downgrade to a smaller plan?")
  })

  it("creates a dataset with the record, for a person who may", async () => {
    const world = buildTestCaseWorld([
      EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
      EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
    ])
    world.testCaseDatasets = []
    const dialog = await openDialog(world)

    // With no dataset yet, the record goes to a new one.
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "New dataset name" }),
      "Refunds",
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Next" }))
    expect(await within(dialog).findByText("Refunds (new)")).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Save test case" }))

    await waitFor(() =>
      expect(world.savedTestCases).toMatchObject([{ datasetId: null, newDatasetName: "Refunds" }]),
    )
  })

  it("is not offered to a person who may not change the project's datasets", async () => {
    const world = buildTestCaseWorld([])
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    await screen.findByText(/It depends on your plan/)
    expect(screen.queryByRole("button", { name: "Save as test case" })).not.toBeInTheDocument()
  })

  it("is not offered when the project has no dataset and the person may not create one", async () => {
    const world = buildTestCaseWorld()
    world.testCaseDatasets = []
    server.use(...worldHandlers(world))
    renderApp(sessionUrlOf(world, CONVERSATION))

    await screen.findByText(/It depends on your plan/)
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Save as test case" })).not.toBeInTheDocument(),
    )
  })
})
