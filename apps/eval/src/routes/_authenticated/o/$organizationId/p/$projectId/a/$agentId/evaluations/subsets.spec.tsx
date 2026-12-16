import {
  EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION,
  EvalConversationDatasetsRoutes,
} from "@bayes-platform/eval-contracts"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { conversationDatasetUrlOf } from "@/test/eval-urls"
import type { ConversationDatasetRecord } from "@/test/factories/conversation-datasets.factory"
import {
  buildDatasetSubsetsWorld,
  buildEvalWorld,
  type EvalWorld,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

const pricingOf = (world: EvalWorld): ConversationDatasetRecord =>
  required(
    world.conversationDatasets.find((entry) => entry.dataset.name === "Pricing questions"),
    "the pricing dataset",
  )

const subsetOf = (world: EvalWorld, name: string) =>
  required(
    pricingOf(world).subsets.find((subset) => subset.name === name),
    `the subset ${name}`,
  )

/** Another person deletes a subset, with its records and its runs, as the API does. */
const deleteSubsetOf = (world: EvalWorld, subsetId: string) => {
  const pricing = pricingOf(world)
  pricing.subsets = pricing.subsets.filter((subset) => subset.id !== subsetId)
  pricing.records = pricing.records.filter((record) => record.subsetId !== subsetId)
  world.conversationRuns = world.conversationRuns.filter(
    (entry) => entry.run.evaluationConversationDatasetSubsetId !== subsetId,
  )
}

describe("the subsets of a conversation dataset", () => {
  it("creates a subset, shows it empty, then adds a record to it", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("button", { name: "New subset" }))
    const dialog = await screen.findByRole("dialog", { name: "New subset" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "Refunds")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    expect(await screen.findByText("The subset was created.")).toBeInTheDocument()
    expect(await screen.findByText("This subset has no record yet.")).toBeInTheDocument()
    const refunds = subsetOf(world, "Refunds")

    await userEvent.click(screen.getByRole("button", { name: "Add a record" }))
    const recordDialog = await screen.findByRole("dialog", { name: "Add a record" })
    expect(within(recordDialog).getByRole("combobox", { name: "Subset" })).toHaveValue(refunds.id)
    await userEvent.type(
      within(recordDialog).getByRole("textbox", { name: "Input" }),
      "Can I get a refund?",
    )
    await userEvent.type(
      within(recordDialog).getByRole("textbox", { name: "Expected output" }),
      "Yes, within 30 days.",
    )
    await userEvent.click(within(recordDialog).getByRole("button", { name: "Add the record" }))

    expect(await screen.findByText("Can I get a refund?")).toBeInTheDocument()
    expect(pricingOf(world).records.at(-1)?.subsetId).toBe(refunds.id)
  })

  it("creates another subset from the menu of the subsets", async () => {
    const world = buildDatasetSubsetsWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("button", { name: "Subset: All records (12)" }))
    // The menu holds it: no button beside it.
    expect(screen.queryByRole("button", { name: "New subset" })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole("menuitem", { name: "New subset" }))
    const dialog = await screen.findByRole("dialog", { name: "New subset" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "Accounts")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    expect(await screen.findByText("The subset was created.")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Subset: Accounts (0)" })).toBeVisible()
  })

  it("keeps the dialog open when another subset has the name", async () => {
    const world = buildDatasetSubsetsWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("button", { name: "Subset: All records (12)" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "New subset" }))
    const dialog = await screen.findByRole("dialog", { name: "New subset" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "plans")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    expect(
      await screen.findByText(
        "Another subset of this dataset is already named plans. Choose another name.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "New subset" })).toBeVisible()
    expect(pricingOf(world).subsets.filter((subset) => subset.name === "plans")).toHaveLength(0)
  })

  it("shows the records of the subset chosen, and all of them again", async () => {
    const world = buildDatasetSubsetsWorld()
    const [firstRecord] = pricingOf(world).records
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    // Every record shows, with its subset.
    expect(await screen.findByText(required(firstRecord, "the first record").input)).toBeVisible()
    expect(screen.getAllByRole("cell", { name: "Plans" })).toHaveLength(5)

    await userEvent.click(screen.getByRole("button", { name: "Subset: All records (12)" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Billing (5)" }))

    expect(await screen.findByText("5 records")).toBeInTheDocument()
    expect(
      screen.queryByText(required(firstRecord, "the first record").input),
    ).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Subset: Billing (5)" })).toBeInTheDocument()
  })

  it("shows the records in no subset", async () => {
    const world = buildDatasetSubsetsWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("button", { name: "Subset: All records (12)" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Not in a subset (2)" }))

    expect(await screen.findByText("2 records")).toBeInTheDocument()
    // Their subset is none: no column says it.
    expect(screen.queryByRole("columnheader", { name: "Subset" })).not.toBeInTheDocument()
  })

  it("says when every record is in a subset", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    for (const record of pricingOf(world).records) record.subsetId ??= plans.id
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=none`)

    expect(
      await screen.findByText("Every record of this dataset is in a subset."),
    ).toBeInTheDocument()
  })

  it("renames the subset that shows", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}`)

    await userEvent.click(await screen.findByRole("button", { name: "More actions on the subset" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Rename" }))
    const dialog = await screen.findByRole("dialog", { name: "Rename the subset" })
    const name = within(dialog).getByRole("textbox", { name: "Name" })
    await userEvent.clear(name)
    await userEvent.type(name, "Payments")
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }))

    expect(await screen.findByText("The subset was renamed.")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Subset: Payments (5)" })).toBeInTheDocument()
  })

  /** Opens the dialog that deletes the subset that shows. */
  const openDeleteDialogOf = async (name: string) => {
    await userEvent.click(await screen.findByRole("button", { name: "More actions on the subset" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    return screen.findByRole("alertdialog", { name: `Delete the subset ${name}?` })
  }

  it("deletes a subset with its records and its runs, when the person chooses so", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}`)

    const dialog = await openDeleteDialogOf("Billing")
    expect(within(dialog).getByText("What becomes of its 5 records?")).toBeInTheDocument()
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Delete them with the subset, for good" }),
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete the subset" }))

    expect(await screen.findByText("The subset was deleted.")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Subset: All records (7)" })).toBeVisible()
    expect(pricingOf(world).records).toHaveLength(7)
    expect(
      world.conversationRuns.some(
        (entry) => entry.run.evaluationConversationDatasetSubsetId === billing.id,
      ),
    ).toBe(false)
  })

  it("keeps the records of a deleted subset in the dataset by default, in no subset", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}`)

    const dialog = await openDeleteDialogOf("Billing")
    expect(
      within(dialog).getByRole("radio", { name: "Keep them in the dataset, in no subset" }),
    ).toBeChecked()
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete the subset" }))

    expect(
      await screen.findByText("The subset was deleted. Its records stay in the dataset."),
    ).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Subset: Not in a subset (7)" })).toBeVisible()
    expect(pricingOf(world).records).toHaveLength(12)
    expect(pricingOf(world).subsets.map((subset) => subset.name)).toEqual(["Plans", "Refunds"])
  })

  it("moves the records of a deleted subset to the subset the person chooses", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    const refunds = subsetOf(world, "Refunds")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}`)

    const dialog = await openDeleteDialogOf("Billing")
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Move them to another subset" }),
    )
    const target = within(dialog).getByRole("combobox", {
      name: "The subset the records move to",
    })
    expect(
      within(target)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Plans (5)", "Refunds (0)"])
    await userEvent.selectOptions(target, refunds.id)
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete the subset" }))

    expect(
      await screen.findByText("The subset was deleted. Its records moved to Refunds."),
    ).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Subset: Refunds (5)" })).toBeVisible()
    expect(
      pricingOf(world).records.filter((record) => record.subsetId === refunds.id),
    ).toHaveLength(5)
  })

  it("asks nothing about the records of an empty subset", async () => {
    const world = buildDatasetSubsetsWorld()
    const refunds = subsetOf(world, "Refunds")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${refunds.id}`)

    const dialog = await openDeleteDialogOf("Refunds")
    expect(
      within(dialog).getByText("It holds no record. The runs that asked it are deleted too."),
    ).toBeInTheDocument()
    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete the subset" }))

    expect(await screen.findByText("The subset was deleted.")).toBeInTheDocument()
    expect(pricingOf(world).records).toHaveLength(12)
  })

  it("offers no deletion of a subset to who may not delete the dataset", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    for (const project of world.projects) {
      project.permissions = project.permissions.filter(
        (permission) => permission !== EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION,
      )
    }
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}`)

    await userEvent.click(await screen.findByRole("button", { name: "More actions on the subset" }))
    expect(await screen.findByRole("menuitem", { name: "Rename" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Delete" })).not.toBeInTheDocument()
  })
})

describe("the records of a dataset with subsets", () => {
  it("moves a record to another subset", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    const billing = subsetOf(world, "Billing")
    const moved = required(pricingOf(world).records[0], "the first record")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}`)

    const [firstActions] = await screen.findAllByRole("button", {
      name: "More actions on the record",
    })
    await userEvent.click(required(firstActions, "the actions of the first record"))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }))
    const dialog = await screen.findByRole("dialog", { name: "Edit the record" })
    const subset = within(dialog).getByRole("combobox", { name: "Subset" })
    expect(subset).toHaveValue(plans.id)
    await userEvent.selectOptions(subset, "Billing")
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("button", { name: "Subset: Plans (4)" })).toBeVisible()
    await waitFor(() => expect(screen.queryByText(moved.input)).not.toBeInTheDocument())
    expect(moved.subsetId).toBe(billing.id)
  })

  it("moves the records picked to a subset, wherever they were", async () => {
    const world = buildDatasetSubsetsWorld()
    const refunds = subsetOf(world, "Refunds")
    const [first, , , , , sixth, , , , , eleventh] = pricingOf(world).records
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 1" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Select record 6" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Select record 11" }))
    expect(screen.getByText("3 records selected")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Move to subset" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Refunds (0)" }))

    expect(await screen.findByText("3 records were moved to Refunds.")).toBeInTheDocument()
    expect([first, sixth, eleventh].map((record) => required(record, "a record").subsetId)).toEqual(
      [refunds.id, refunds.id, refunds.id],
    )
    expect(screen.queryByText("3 records selected")).not.toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Subset: All records (12)" })).toBeVisible()
  })

  it("takes every record shown out of its subset, and they stay in the dataset", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}`)

    await userEvent.click(
      await screen.findByRole("checkbox", { name: "Select all the records shown" }),
    )
    expect(screen.getByText("5 records selected")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Remove from subset" }))

    expect(await screen.findByText("5 records were taken out of their subset.")).toBeInTheDocument()
    expect(await screen.findByText("This subset has no record yet.")).toBeInTheDocument()
    expect(pricingOf(world).records).toHaveLength(12)
    expect(pricingOf(world).records.filter((record) => record.subsetId === null)).toHaveLength(7)
  })

  it("offers to move the records shown to the other subsets only", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}`)

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 2" }))
    await userEvent.click(screen.getByRole("button", { name: "Move to subset" }))

    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Plans (5)",
      "Refunds (0)",
      "New subset",
    ])
  })

  it("moves the records picked to a new subset, which it creates first", async () => {
    const world = buildDatasetSubsetsWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    for (const rowNumber of [1, 11]) {
      await userEvent.click(
        await screen.findByRole("checkbox", { name: `Select record ${rowNumber}` }),
      )
    }
    await userEvent.click(screen.getByRole("button", { name: "Move to subset" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "New subset" }))
    const dialog = await screen.findByRole("dialog", { name: "New subset" })
    expect(within(dialog).getByText("The 2 records selected move to it.")).toBeInTheDocument()
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "Accounts")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    expect(await screen.findByText("2 records were moved to Accounts.")).toBeInTheDocument()
    const accounts = subsetOf(world, "Accounts")
    expect(
      pricingOf(world).records.filter((record) => record.subsetId === accounts.id),
    ).toHaveLength(2)
    expect(await screen.findByText("No record selected")).toBeInTheDocument()
  })

  it("says the new subset stays when the records could not move to it", async () => {
    const world = buildDatasetSubsetsWorld()
    // The first handler that matches answers: the move fails, the creation goes through.
    server.use(
      mockRoute(EvalConversationDatasetsRoutes.moveRecords, () => apiError(500)),
      ...worldHandlers(world),
    )
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 1" }))
    await userEvent.click(screen.getByRole("button", { name: "Move to subset" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "New subset" }))
    const dialog = await screen.findByRole("dialog", { name: "New subset" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "Accounts")
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }))

    expect(
      await screen.findByText(
        "The subset Accounts was created, but the records could not be moved to it. Move them to it again.",
      ),
    ).toBeInTheDocument()
    // The record stays picked, and the new subset is a place to move it to.
    expect(screen.getByText("1 record selected")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Move to subset" }))
    expect(await screen.findByRole("menuitem", { name: "Accounts (0)" })).toBeInTheDocument()
  })

  it("lets the records picked go when the person shows another subset", async () => {
    const world = buildDatasetSubsetsWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 1" }))
    expect(screen.getByText("1 record selected")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Subset: All records (12)" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Plans (5)" }))

    expect(await screen.findByText("5 records")).toBeInTheDocument()
    expect(screen.queryByText("1 record selected")).not.toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Select record 1" })).not.toBeChecked()
  })

  it("offers no move of the records picked while the dataset has no subset", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 1" }))
    expect(screen.getByText("1 record selected")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Move to subset" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove from subset" })).not.toBeInTheDocument()
  })

  it("adds no record to a subset another person deleted, until the person chooses again", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    server.use(...worldHandlers(world))
    const { queryClient } = renderApp(
      `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}`,
    )
    await userEvent.click(await screen.findByRole("button", { name: "Add a record" }))
    const dialog = await screen.findByRole("dialog", { name: "Add a record" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Input" }), "Hello?")
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Expected output" }), "Hi.")

    deleteSubsetOf(world, plans.id)
    await act(() => queryClient.invalidateQueries())

    expect(
      await within(dialog).findByText(
        "This subset was deleted. Choose where the record goes again.",
      ),
    ).toBeInTheDocument()
    const subset = within(dialog).getByRole("combobox", { name: "Subset" })
    expect(subset).toHaveValue(plans.id)
    expect(within(dialog).getByRole("button", { name: "Add the record" })).toBeDisabled()
    await userEvent.selectOptions(subset, "None: the dataset alone")
    await userEvent.click(within(dialog).getByRole("button", { name: "Add the record" }))

    await waitFor(() => expect(pricingOf(world).records.at(-1)?.input).toBe("Hello?"))
    expect(pricingOf(world).records.at(-1)?.subsetId).toBeNull()
  })

  it("adds no records in bulk to a subset another person deleted", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    server.use(...worldHandlers(world))
    const { queryClient } = renderApp(
      `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}`,
    )
    await userEvent.click(await screen.findByRole("button", { name: "Bulk add" }))
    const dialog = await screen.findByRole("dialog", { name: "Bulk add records" })
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Records" }), "Hello?, Hi.")

    deleteSubsetOf(world, plans.id)
    await act(() => queryClient.invalidateQueries())

    expect(
      await within(dialog).findByText(
        "This subset was deleted. Choose where the record goes again.",
      ),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Add 1 record" })).toBeDisabled()
    await userEvent.selectOptions(
      within(dialog).getByRole("combobox", { name: "Subset" }),
      "None: the dataset alone",
    )
    expect(within(dialog).getByRole("button", { name: "Add 1 record" })).toBeEnabled()
  })

  it("shows every record when the URL names a subset the dataset does not hold", async () => {
    const world = buildDatasetSubsetsWorld()
    server.use(...worldHandlers(world))
    renderApp(
      `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${crypto.randomUUID()}`,
    )

    expect(await screen.findByRole("button", { name: "Subset: All records (12)" })).toBeVisible()
    expect(screen.getByText("12 records")).toBeInTheDocument()
  })
})

describe("an evaluation of a subset", () => {
  it("asks the records of the subset that shows alone, and names it on its page", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}&run=true`)

    const subset = await screen.findByRole("combobox", { name: "Subset" })
    expect(subset).toHaveValue(plans.id)
    expect(screen.getByText("All 5 records of Plans")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Run" }))

    await waitFor(() =>
      expect(world.conversationRuns[0]?.run.evaluationConversationDatasetSubsetId).toBe(plans.id),
    )
    expect(world.conversationRuns[0]?.records).toHaveLength(5)
    expect(await screen.findByText(/Pricing questions › Plans/)).toBeInTheDocument()
  })

  it("starts nothing on a subset with no record", async () => {
    const world = buildDatasetSubsetsWorld()
    const refunds = subsetOf(world, "Refunds")
    server.use(...worldHandlers(world))
    renderApp(
      `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${refunds.id}&run=true`,
    )

    expect(await screen.findByText("No record in Refunds")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled()
  })

  it("follows the subset the page shows", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    const billing = subsetOf(world, "Billing")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}&run=true`)

    expect(await screen.findByRole("combobox", { name: "Subset" })).toHaveValue(plans.id)
    await userEvent.click(screen.getByRole("button", { name: "Subset: Plans (5)" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Billing (5)" }))

    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Subset" })).toHaveValue(billing.id),
    )
  })

  it("runs nothing on a subset another person deleted, until the person chooses again", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}&run=true`)
    expect(await screen.findByRole("combobox", { name: "Subset" })).toHaveValue(plans.id)

    // Another person deletes the subset, which the page learns when it reads the dataset again.
    const pricing = pricingOf(world)
    pricing.subsets = pricing.subsets.filter((subset) => subset.id !== plans.id)
    pricing.records = pricing.records.filter((record) => record.subsetId !== plans.id)
    await userEvent.click(screen.getByRole("button", { name: "Add a record" }))
    const recordDialog = await screen.findByRole("dialog", { name: "Add a record" })
    await userEvent.selectOptions(
      within(recordDialog).getByRole("combobox", { name: "Subset" }),
      "None: the dataset alone",
    )
    await userEvent.type(within(recordDialog).getByRole("textbox", { name: "Input" }), "Hello?")
    await userEvent.type(
      within(recordDialog).getByRole("textbox", { name: "Expected output" }),
      "Hi.",
    )
    await userEvent.click(within(recordDialog).getByRole("button", { name: "Add the record" }))

    expect(
      await screen.findByText(
        "This subset was deleted. Choose the records the evaluation asks again.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled()
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Subset" }),
      "The whole dataset (8)",
    )
    expect(screen.getByRole("button", { name: "Run" })).toBeEnabled()
  })

  it("keeps the choice in view when another person deleted the last subset", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    deleteSubsetOf(world, subsetOf(world, "Billing").id)
    deleteSubsetOf(world, subsetOf(world, "Refunds").id)
    server.use(...worldHandlers(world))
    const { queryClient } = renderApp(
      `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}&run=true`,
    )
    expect(await screen.findByRole("combobox", { name: "Subset" })).toHaveValue(plans.id)

    deleteSubsetOf(world, plans.id)
    await act(() => queryClient.invalidateQueries())

    expect(
      await screen.findByText(
        "This subset was deleted. Choose the records the evaluation asks again.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Run" })).toBeDisabled()
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Subset" }),
      "The whole dataset (2)",
    )
    expect(screen.getByRole("button", { name: "Run" })).toBeEnabled()
  })

  it("starts again on every record when the person deletes the subset from the page", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = subsetOf(world, "Plans")
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}&run=true`)

    expect(await screen.findByRole("combobox", { name: "Subset" })).toHaveValue(plans.id)
    await userEvent.click(screen.getByRole("button", { name: "More actions on the subset" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
    const dialog = await screen.findByRole("alertdialog", { name: "Delete the subset Plans?" })
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Delete them with the subset, for good" }),
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete the subset" }))

    expect(await screen.findByText("The subset was deleted.")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Subset" })).toHaveValue(""))
    await userEvent.click(screen.getByRole("button", { name: "Run" }))

    await waitFor(() => expect(world.conversationRuns[0]?.records).toHaveLength(7))
    expect(world.conversationRuns[0]?.run.evaluationConversationDatasetSubsetId).toBeNull()
  })

  it("names the subset of each run in the runs of the dataset", async () => {
    const world = buildDatasetSubsetsWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?tab=runs&status=completed`)

    expect(await screen.findByRole("cell", { name: "Billing" })).toBeInTheDocument()
    expect(screen.getAllByRole("cell", { name: "Whole dataset" })).not.toHaveLength(0)
  })

  it("never takes a run of a subset the list lacks for a run of the whole dataset", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = subsetOf(world, "Billing")
    const wholeRunCount = world.conversationRuns.filter(
      (entry) =>
        entry.run.evaluationConversationDatasetSubsetId === null &&
        entry.run.status === "completed",
    ).length
    // The list of the subsets lacks one a run still names, as a moment after its deletion.
    const pricing = pricingOf(world)
    pricing.subsets = pricing.subsets.filter((subset) => subset.id !== billing.id)
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?tab=runs&status=completed`)

    expect(await screen.findAllByRole("cell", { name: "Whole dataset" })).toHaveLength(
      wholeRunCount,
    )
    expect(screen.queryByRole("cell", { name: "Billing" })).not.toBeInTheDocument()
  })
})
