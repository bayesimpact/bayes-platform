import {
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  EvalConversationDatasetsRoutes,
} from "@bayes-platform/eval-contracts"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { delay } from "msw"
import { describe, expect, it } from "vitest"
import { conversationDatasetUrlOf, evaluationsUrlOf } from "@/test/eval-urls"
import { buildConversationDatasetRecord } from "@/test/factories/conversation-datasets.factory"
import {
  buildDatasetSubsetsWorld,
  buildEvalWorld,
  buildExtractionWorld,
  type EvalWorld,
} from "@/test/factories/eval-world.factory"
import { worldHandlers } from "@/test/msw/handlers"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { renderApp } from "@/test/render-app"
import { required } from "@/test/required"

const pricingOf = (world: EvalWorld) =>
  required(
    world.conversationDatasets.find((entry) => entry.dataset.name === "Pricing questions"),
    "the pricing dataset",
  )

/** The row of a record in the table, by its number. */
const rowOf = async (rowNumber: number) => {
  const box = await screen.findByRole("checkbox", { name: `Select record ${rowNumber}` })
  return required(box.closest("tr"), `the row ${rowNumber}`)
}

/** Picks an action of the menu of a record, by the record's number in the table. */
const openAction = async (rowNumber: number, name: string) => {
  await userEvent.click(
    within(await rowOf(rowNumber)).getByRole("button", { name: "More actions on the record" }),
  )
  await userEvent.click(await screen.findByRole("menuitem", { name }))
}

/** The inputs of the records the table shows. */
const inputsShown = (world: EvalWorld) =>
  pricingOf(world)
    .records.map((record) => record.input)
    .filter((input) => screen.queryByText(input) !== null)

describe("the status of the records of a conversation dataset", () => {
  it("shows how much of the dataset is validated, and each record's status and origin", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    expect(await screen.findByRole("progressbar", { name: "Validated records" })).toHaveAttribute(
      "aria-valuetext",
      "2 of 12",
    )
    const summary = screen.getByRole("list", { name: "Records by status" })
    expect(
      within(summary)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["2 validated", "1 needs changes", "9 drafts"])
    expect(within(await rowOf(1)).getByText("Validated")).toBeInTheDocument()
    expect(within(await rowOf(1)).getByText("Desk")).toBeInTheDocument()
    expect(within(await rowOf(3)).getByText("Needs changes")).toBeInTheDocument()
    expect(within(await rowOf(3)).getByText("Playground")).toBeInTheDocument()
    expect(within(await rowOf(4)).getByText("Draft")).toBeInTheDocument()
    expect(within(await rowOf(4)).getByText("Added by hand")).toBeInTheDocument()
  })

  it("counts the records of the subset that shows alone", async () => {
    const world = buildDatasetSubsetsWorld()
    const plans = required(
      pricingOf(world).subsets.find((subset) => subset.name === "Plans"),
      "the subset Plans",
    )
    for (const record of pricingOf(world).records) {
      record.status = record.subsetId === plans.id ? "validated" : "draft"
    }
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${plans.id}`)

    expect(await screen.findByRole("progressbar", { name: "Validated records" })).toHaveAttribute(
      "aria-valuetext",
      "5 of 5",
    )
  })

  it("shows the records of one status, and all of them again", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("button", { name: "Status: All statuses (12)" }))
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Validated (2)" }))

    const filter = await screen.findByRole("button", { name: "Status: Validated (2)" })
    expect(inputsShown(world)).toEqual([
      "Which plan should a team of five pick?",
      "Can we switch plan later?",
    ])
    await userEvent.click(filter)
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "All statuses (12)" }))
    await waitFor(() => expect(inputsShown(world)).toHaveLength(12))
  })

  it("reads the status from the URL with the subset, and says when no record has it", async () => {
    const world = buildDatasetSubsetsWorld()
    const billing = required(
      pricingOf(world).subsets.find((subset) => subset.name === "Billing"),
      "the subset Billing",
    )
    for (const record of pricingOf(world).records) {
      record.status = record.subsetId === billing.id ? "draft" : "validated"
    }
    server.use(...worldHandlers(world))
    renderApp(
      `${conversationDatasetUrlOf(world, "Pricing questions")}?subset=${billing.id}&recordStatus=validated`,
    )

    expect(await screen.findByText("No record has this status.")).toBeInTheDocument()
    expect(inputsShown(world)).toEqual([])
  })

  it("validates a record from its menu, which offers the other statuses only", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=needs_changes`)

    await userEvent.click(
      within(await rowOf(1)).getByRole("button", { name: "More actions on the record" }),
    )
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Mark as draft",
      "Mark as validated",
      "Edit",
      "Delete",
    ])
    await userEvent.click(screen.getByRole("menuitem", { name: "Mark as validated" }))

    // The record leaves the list of its old status, and the message still shows.
    expect(await screen.findByText("1 record is now “Validated”.")).toBeInTheDocument()
    expect(await screen.findByText("No record has this status.")).toBeInTheDocument()
    expect(pricingOf(world).records[2]?.status).toBe("validated")
  })

  it("sets the status of the records picked, in a dataset with no subset", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    expect(await screen.findByRole("button", { name: "Set status" })).toBeDisabled()
    for (const rowNumber of [4, 5]) {
      await userEvent.click(
        await screen.findByRole("checkbox", { name: `Select record ${rowNumber}` }),
      )
    }
    await userEvent.click(screen.getByRole("button", { name: "Set status" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Needs changes" }))

    expect(await screen.findByText("2 records are now “Needs changes”.")).toBeInTheDocument()
    expect(screen.getByText("No record selected")).toBeInTheDocument()
    expect(
      pricingOf(world)
        .records.map((record) => record.status)
        .slice(2, 6),
    ).toEqual(["needs_changes", "needs_changes", "needs_changes", "draft"])
  })

  it("keeps the records picked when their status could not change, and says so", async () => {
    const world = buildEvalWorld()
    server.use(
      mockRoute(EvalConversationDatasetsRoutes.setRecordsStatus, () => apiError(500)),
      ...worldHandlers(world),
    )
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 4" }))
    await userEvent.click(screen.getByRole("button", { name: "Set status" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Validated" }))

    expect(
      await screen.findByText("The status could not be changed. Try again."),
    ).toBeInTheDocument()
    expect(screen.getByText("1 record selected")).toBeInTheDocument()
  })

  it("keeps the record picked while the status of others was changing", async () => {
    const world = buildEvalWorld()
    let answer = () => {}
    const answered = new Promise<void>((resolve) => {
      answer = resolve
    })
    server.use(
      mockRoute(EvalConversationDatasetsRoutes.setRecordsStatus, async () => {
        await answered
        return { success: true }
      }),
      ...worldHandlers(world),
    )
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 4" }))
    await userEvent.click(screen.getByRole("button", { name: "Set status" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Validated" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Select record 5" }))
    expect(screen.getByText("2 records selected")).toBeInTheDocument()
    answer()

    expect(await screen.findByText("1 record selected")).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Select record 5" })).toBeChecked()
  })

  it.each([
    ["Add a record", "Add the record"],
    ["Bulk add", "Add 1 record"],
  ])("shows every status after %s, when the filter would hide the new drafts", async (open, submit) => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=validated`)

    await userEvent.click(await screen.findByRole("button", { name: open }))
    const dialog = await screen.findByRole("dialog")
    if (open === "Bulk add") {
      await userEvent.type(within(dialog).getByRole("textbox"), "Is there a free plan?,Yes.")
    } else {
      await userEvent.type(
        within(dialog).getByRole("textbox", { name: "Input" }),
        "Is there a free plan?",
      )
      await userEvent.type(within(dialog).getByRole("textbox", { name: "Expected output" }), "Yes.")
    }
    await userEvent.click(within(dialog).getByRole("button", { name: submit }))

    expect(await screen.findByText("Is there a free plan?")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Status: All statuses (13)" })).toBeVisible()
  })

  it("keeps the filter of the drafts after a record is added", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=draft`)

    await userEvent.click(await screen.findByRole("button", { name: "Add a record" }))
    const dialog = await screen.findByRole("dialog")
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Input" }),
      "Is there a free plan?",
    )
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Expected output" }), "Yes.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Add the record" }))

    expect(await screen.findByText("Is there a free plan?")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Status: Draft (10)" })).toBeVisible()
  })

  it("does not validate a text a colleague changed meanwhile, and shows it", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 4" }))
    const changed = required(pricingOf(world).records[3], "the record 4")
    Object.assign(
      changed,
      buildConversationDatasetRecord({ ...changed, expectedOutput: "Another answer." }),
    )

    await userEvent.click(screen.getByRole("button", { name: "Set status" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Validated" }))

    expect(
      await screen.findByText(
        "A record changed since you read it, so no status changed. Read the records again, then set their status.",
      ),
    ).toBeInTheDocument()
    expect(await screen.findByText("Another answer.")).toBeInTheDocument()
    // Picked again once read: a second click would validate the new text unread.
    expect(screen.getByText("No record selected")).toBeInTheDocument()
    expect(changed.status).toBe("draft")
  })

  it("lets a picked record go once its new status takes it out of the list", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=draft`)
    for (const rowNumber of [1, 2]) {
      await userEvent.click(
        await screen.findByRole("checkbox", { name: `Select record ${rowNumber}` }),
      )
    }
    expect(screen.getByText("2 records selected")).toBeInTheDocument()

    await userEvent.click(
      within(await rowOf(1)).getByRole("button", { name: "More actions on the record" }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Mark as validated" }))

    expect(await screen.findByText("1 record selected")).toBeInTheDocument()
  })

  it("puts a validated record back to draft once its text changes", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await userEvent.click(
      within(await rowOf(1)).getByRole("button", { name: "More actions on the record" }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }))
    const dialog = await screen.findByRole("dialog")
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Expected output" }), " Yes.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }))

    await waitFor(async () => expect(within(await rowOf(1)).getByText("Draft")).toBeInTheDocument())
  })

  it("shows the new status before the records load again, and takes the next change", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))
    await rowOf(4)
    // A large dataset: its records take a long time to load again.
    server.use(
      mockRoute(EvalConversationDatasetsRoutes.getRecords, async () => {
        await delay("infinite")
        return apiError(500)
      }),
    )

    for (const rowNumber of [4, 5]) {
      const row = await rowOf(rowNumber)
      await userEvent.click(within(row).getByRole("button", { name: "More actions on the record" }))
      const validate = await screen.findByRole("menuitem", { name: "Mark as validated" })
      await waitFor(() => expect(validate).not.toHaveAttribute("aria-disabled", "true"))
      await userEvent.click(validate)
      expect(await within(row).findByText("Validated")).toBeInTheDocument()
    }

    expect(
      pricingOf(world)
        .records.slice(3, 5)
        .map((record) => record.status),
    ).toEqual(["validated", "validated"])
  })

  it("says before a validated record is changed that it goes back to draft", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    await openAction(1, "Edit")
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveAccessibleDescription(
      /This record is “Validated”\. If you change its input or its expected output, it goes back to “Draft”\.$/,
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))

    await openAction(4, "Edit")
    expect(await screen.findByRole("dialog")).not.toHaveAccessibleDescription(/goes back to/)
  })

  describe("the focus, once a record leaves the list", () => {
    it("goes to the next record, then to the filter after the last one", async () => {
      const world = buildEvalWorld()
      server.use(...worldHandlers(world))
      renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=validated`)

      await openAction(1, "Mark as draft")
      await waitFor(() => expect(inputsShown(world)).toEqual(["Can we switch plan later?"]))
      const next = within(await rowOf(1)).getByRole("button", {
        name: "More actions on the record",
      })
      await waitFor(() => expect(next).toHaveFocus())

      await openAction(1, "Mark as draft")
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Status: Validated (0)" })).toHaveFocus(),
      )
    })

    it("goes to the record before when the last of the list leaves", async () => {
      const world = buildEvalWorld()
      server.use(...worldHandlers(world))
      renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=validated`)

      await openAction(2, "Mark as draft")
      await waitFor(() =>
        expect(inputsShown(world)).toEqual(["Which plan should a team of five pick?"]),
      )
      const before = within(await rowOf(1)).getByRole("button", {
        name: "More actions on the record",
      })
      await waitFor(() => expect(before).toHaveFocus())
    })

    it.each(["Edit", "Delete"])("goes to the next record after the dialog of %s", async (name) => {
      const world = buildEvalWorld()
      server.use(...worldHandlers(world))
      renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=validated`)

      await openAction(1, name)
      const dialog = await screen.findByRole(name === "Edit" ? "dialog" : "alertdialog")
      if (name === "Edit") {
        await userEvent.type(within(dialog).getByRole("textbox", { name: "Input" }), " Thanks.")
      }
      const confirm = within(dialog).getByRole("button", {
        name: name === "Edit" ? "Save" : "Delete",
      })
      // A browser takes the focus off a button that turns off, as this one while the API answers.
      const observer = new MutationObserver(() => confirm.blur())
      observer.observe(confirm, { attributeFilter: ["disabled"] })
      await userEvent.click(confirm)

      await waitFor(() => {
        expect(inputsShown(world)).toEqual(["Can we switch plan later?"])
        expect(screen.getByRole("button", { name: "More actions on the record" })).toHaveFocus()
      })
    })

    it("goes to the filter after the records picked change, and back to the menu's button without a choice", async () => {
      const world = buildEvalWorld()
      server.use(...worldHandlers(world))
      renderApp(conversationDatasetUrlOf(world, "Pricing questions"))
      await userEvent.click(await screen.findByRole("checkbox", { name: "Select record 4" }))
      const setStatus = screen.getByRole("button", { name: "Set status" })

      await userEvent.click(setStatus)
      await screen.findByRole("menuitem", { name: "Validated" })
      await userEvent.keyboard("{Escape}")
      await waitFor(() => expect(setStatus).toHaveFocus())

      await userEvent.click(setStatus)
      await userEvent.click(await screen.findByRole("menuitem", { name: "Validated" }))
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Status: All statuses (12)" })).toHaveFocus(),
      )
    })

    it("stays on the record whose dialog closes with no change", async () => {
      const world = buildEvalWorld()
      server.use(...worldHandlers(world))
      renderApp(`${conversationDatasetUrlOf(world, "Pricing questions")}?recordStatus=validated`)

      await openAction(2, "Edit")
      await userEvent.click(
        within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }),
      )

      const own = within(await rowOf(2)).getByRole("button", {
        name: "More actions on the record",
      })
      await waitFor(() => expect(own).toHaveFocus())
    })
  })

  it("shows the statuses to who may not change the dataset, and nothing to change them", async () => {
    const world = buildEvalWorld()
    for (const project of world.projects) {
      project.permissions = project.permissions.filter(
        (permission) => permission !== EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
      )
    }
    server.use(...worldHandlers(world))
    renderApp(conversationDatasetUrlOf(world, "Pricing questions"))

    expect(await screen.findByText("Needs changes")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Status: All statuses (12)" })).toBeVisible()
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Set status" })).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "More actions on the record" }),
    ).not.toBeInTheDocument()
  })
})

describe("the validated records in the list of datasets", () => {
  it("shows how many records of each conversation dataset are validated", async () => {
    const world = buildEvalWorld()
    server.use(...worldHandlers(world))
    renderApp(evaluationsUrlOf(world))

    expect(await screen.findByRole("columnheader", { name: "Validated" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "2 / 12" })).toBeInTheDocument()
  })

  it("shows no such column for the extraction datasets", async () => {
    const world = buildExtractionWorld()
    server.use(...worldHandlers(world))
    renderApp(evaluationsUrlOf(world))

    expect(await screen.findByRole("columnheader", { name: "Records" })).toBeInTheDocument()
    expect(screen.queryByRole("columnheader", { name: "Validated" })).not.toBeInTheDocument()
  })
})
