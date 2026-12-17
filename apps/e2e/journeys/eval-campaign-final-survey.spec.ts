import { randomUUID } from "node:crypto"
import { expect, test } from "../src/fixtures.ts"
import {
  acceptAsNewcomer,
  createActiveCampaign,
  giveSessionFeedback,
  invite,
  rate,
  starOf,
  startSession,
} from "../src/review-campaign.ts"

const SURVEY_COMMENT = "Quick answers, sometimes too short"
const SATISFACTION = "How satisfied are you with this agent overall?"

test("a tester fills the final survey, changes it, and the report counts it", async ({
  page: managerPage,
  testerPage,
  agent,
  target,
}) => {
  test.slow()
  const campaignName = `Campaign ${randomUUID()}`
  let paths = { managerPath: "", participantPath: "" }

  await test.step("a manager invites a tester to an active campaign", async () => {
    paths = await createActiveCampaign(managerPage, {
      evaluationUrl: agent.evaluationUrl,
      email: target.userEmail,
      name: campaignName,
    })
    await invite(managerPage, target.testerEmail, "Tester")
    await acceptAsNewcomer(testerPage, {
      email: target.testerEmail,
      campaignName,
      participantPath: paths.participantPath,
    })
  })

  await test.step("the survey opens once the tester gave feedback on a session", async () => {
    await expect(testerPage.getByRole("button", { name: "Start a session" })).toBeVisible()
    await expect(testerPage.getByRole("link", { name: "Fill the final survey" })).toBeHidden()
    await startSession(testerPage, { agentName: agent.name, message: "Hello" })
    await giveSessionFeedback(testerPage, { rating: 4, comment: "Fine" })
  })

  await test.step("the tester fills the final survey", async () => {
    await testerPage.getByRole("link", { name: "Fill the final survey" }).click()
    await rate(testerPage, "Overall rating", 4)
    await testerPage.getByRole("textbox", { name: "Comment" }).fill(SURVEY_COMMENT)
    await rate(testerPage, SATISFACTION, 3)
    await testerPage.getByRole("button", { name: "Submit survey" }).click()
    await expect(testerPage.getByText("Your survey was saved.")).toBeVisible()
    await expect(
      testerPage.getByText("You filled the survey. Thank you for your feedback."),
    ).toBeVisible()
  })

  await test.step("they open it again, find their answers and change their rating", async () => {
    await testerPage.getByRole("link", { name: "Edit my survey" }).click()
    await expect(starOf(testerPage, "Overall rating", 4)).toBeChecked()
    await expect(starOf(testerPage, SATISFACTION, 3)).toBeChecked()
    await expect(testerPage.getByRole("textbox", { name: "Comment" })).toHaveValue(SURVEY_COMMENT)
    await rate(testerPage, "Overall rating", 5)
    await testerPage.getByRole("button", { name: "Save changes" }).click()
    await expect(testerPage.getByText("Your survey was saved.")).toBeVisible()
  })

  await test.step("once the campaign is closed, its report holds the changed survey", async () => {
    await managerPage.goto(paths.managerPath)
    await managerPage.getByRole("button", { name: "Close the campaign" }).click()
    await managerPage
      .getByRole("alertdialog")
      .getByRole("button", { name: "Close the campaign" })
      .click()
    await expect(managerPage.getByRole("tabpanel", { name: "Summary" })).toContainText(
      /Final surveys\s*1(?!\d)/u,
    )
    await managerPage.getByRole("tab", { name: "Report" }).click()
    const report = managerPage.getByRole("tabpanel", { name: "Report" })
    await expect(report).toContainText(/Mean final rating\s*5\.00/u)
    await report.getByRole("tab", { name: "Final survey" }).click()
    // One survey, 3 stars on its own question.
    const answered = report
      .getByRole("tabpanel", { name: "Final survey" })
      .getByRole("listitem")
      .filter({ has: managerPage.getByRole("progressbar", { name: "1 answers, 100%" }) })
    await expect(answered).toHaveCount(1)
    await expect(answered).toContainText(/^3/u)
  })
})
