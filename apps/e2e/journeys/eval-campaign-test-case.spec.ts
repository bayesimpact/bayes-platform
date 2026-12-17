import { randomUUID } from "node:crypto"
import { openApi } from "../src/api.ts"
import { expect, test } from "../src/fixtures.ts"
import {
  acceptAsNewcomer,
  acceptFromSidebar,
  createActiveCampaign,
  giveSessionFeedback,
  invite,
  openSessionToReview,
  REPLY,
  signIn,
  startSession,
} from "../src/review-campaign.ts"

const GOOD_REASON = "Greets the person and offers help"

test("a reviewer who evaluates the workspace saves a reply as a test case", async ({
  page: managerPage,
  secondReviewerPage: reviewerPage,
  testerPage,
  agent,
  target,
  request,
}) => {
  test.slow()
  const campaignName = `Campaign ${randomUUID()}`
  const datasetName = `Dataset ${randomUUID()}`
  const reviewer = target.secondReviewerEmail
  let participantPath = ""

  await test.step("the reviewer evaluates the workspace", async () => {
    const owner = await openApi(request, target)
    await owner.inviteToWorkspace(agent.organizationId, agent.projectId, reviewer)
    const invited = await openApi(request, { ...target, userEmail: reviewer })
    await invited.joinWorkspace(agent.projectId)
    await owner.addWorkspaceRoles(agent.organizationId, agent.projectId, reviewer, [
      "project_evaluator",
    ])
  })

  await test.step("a tester tries the agent in a campaign the reviewer reviews", async () => {
    ;({ participantPath } = await createActiveCampaign(managerPage, {
      evaluationUrl: agent.evaluationUrl,
      email: target.userEmail,
      name: campaignName,
    }))
    await invite(managerPage, reviewer, "Reviewer")
    await invite(managerPage, target.testerEmail, "Tester")
    await reviewerPage.goto(agent.evaluationUrl)
    await signIn(reviewerPage, reviewer)
    await acceptFromSidebar(reviewerPage, campaignName)
    await acceptAsNewcomer(testerPage, {
      email: target.testerEmail,
      campaignName,
      participantPath,
    })
    await startSession(testerPage, { agentName: agent.name, message: "Hello" })
    await giveSessionFeedback(testerPage, { rating: 4, comment: "Fine" })
  })

  await test.step("the reviewer saves the reply in a new dataset", async () => {
    await openSessionToReview(reviewerPage, participantPath)
    await expect(reviewerPage.getByText(REPLY)).toBeVisible()
    await reviewerPage.getByRole("button", { name: "Save as test case" }).click()
    const dialog = reviewerPage.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole("radio", { name: /^Good answer/u })).toBeChecked()
    await dialog.getByRole("textbox", { name: "What is good about this answer?" }).fill(GOOD_REASON)
    await dialog.getByRole("textbox", { name: "New dataset name" }).fill(datasetName)
    await dialog.getByRole("button", { name: "Next", exact: true }).click()
    await expect(dialog.getByRole("button", { name: "Save test case" })).toBeVisible()
    // The answer replies to the first message: the input is that message, the reply the reference.
    await expect(dialog.getByRole("textbox", { name: "Input" })).toHaveValue("Hello")
    await expect(dialog.getByRole("textbox", { name: "Expected answer" })).toHaveValue(REPLY)
    await dialog.getByRole("button", { name: "Save test case" }).click()
    await expect(reviewerPage.getByText(`Test case saved to ${datasetName}`)).toBeVisible()
  })

  await test.step("the dataset holds the test case, in the agent's evaluations", async () => {
    await reviewerPage.goto(`${agent.evaluationUrl}/evaluations`)
    // One record, still a draft: nobody validated it yet.
    const row = reviewerPage.getByRole("row", { name: new RegExp(`^${datasetName} `, "u") })
    await expect(row.getByRole("cell", { name: "1", exact: true })).toBeVisible()
    await expect(row.getByRole("cell", { name: "0 / 1" })).toBeVisible()
    await row.getByRole("link", { name: `Open ${datasetName}` }).click()
    await expect(reviewerPage.getByRole("main").getByText(REPLY)).toBeVisible()
  })
})
