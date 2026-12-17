import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, test } from "../src/fixtures.ts"
import {
  acceptAsNewcomer,
  acceptFromSidebar,
  createActiveCampaign,
  giveSessionFeedback,
  invite,
  startSession,
} from "../src/review-campaign.ts"

const MESSAGE = "Hello from a tester before the campaign closes"
const TESTER_COMMENT = "Clear enough"

test("a manager closes a campaign and reads its report, and its people can only read", async ({
  page: managerPage,
  testerPage,
  agent,
  target,
}) => {
  test.slow()
  const campaignName = `Campaign ${randomUUID()}`
  let paths = { managerPath: "", participantPath: "" }

  await test.step("a tester gives feedback on a session of an active campaign", async () => {
    paths = await createActiveCampaign(managerPage, {
      evaluationUrl: agent.evaluationUrl,
      email: target.userEmail,
      name: campaignName,
    })
    await invite(managerPage, target.userEmail, "Reviewer")
    await invite(managerPage, target.testerEmail, "Tester")
    await acceptFromSidebar(managerPage, campaignName)
    await acceptAsNewcomer(testerPage, {
      email: target.testerEmail,
      campaignName,
      participantPath: paths.participantPath,
    })
    await startSession(testerPage, { agentName: agent.name, message: MESSAGE })
    await giveSessionFeedback(testerPage, { rating: 4, comment: TESTER_COMMENT })
  })

  await test.step("the manager closes the campaign and reads its summary", async () => {
    await managerPage.goto(paths.managerPath)
    await managerPage.getByRole("button", { name: "Close the campaign" }).click()
    await managerPage
      .getByRole("alertdialog")
      .getByRole("button", { name: "Close the campaign" })
      .click()
    await expect(managerPage.getByText("The campaign is closed.")).toBeVisible()
    await expect(managerPage.getByRole("button", { name: "Close the campaign" })).toBeHidden()
    const summary = managerPage.getByRole("tabpanel", { name: "Summary" })
    await expect(summary).toContainText(/Mean tester rating\s*4\.00/u)
    await expect(summary).toContainText(/Sessions\s*1(?!\d)/u)
    await expect(summary).toContainText(/Final surveys\s*0(?!\d)/u)
  })

  await test.step("the report counts the feedback, and downloads as a CSV file", async () => {
    await managerPage.getByRole("tab", { name: "Report" }).click()
    const report = managerPage.getByRole("tabpanel", { name: "Report" })
    await expect(report).toContainText(/Mean tester rating\s*4\.00/u)
    // The tester answered Partially and gave the answer 5 stars for clarity.
    const afterEachSession = report.getByRole("tabpanel", { name: "After each session" })
    await expect(
      afterEachSession.getByRole("listitem").filter({ hasText: "Partially" }),
    ).toContainText("1")
    await expect(
      afterEachSession
        .getByRole("listitem")
        .filter({ has: managerPage.getByRole("progressbar", { name: "1 answers, 100%" }) }),
    ).toHaveCount(2)
    const downloading = managerPage.waitForEvent("download")
    await managerPage.getByRole("button", { name: "Download CSV" }).click()
    const download = await downloading
    expect(download.suggestedFilename()).toMatch(/\.csv$/u)
    const csv = await readFile(await download.path(), "utf8")
    const [header, row] = csv.trim().split("\n")
    expect(header).toContain("testerRating")
    expect(row).toContain(",4,")
    expect(row).toContain(",5,Partially,")
  })

  await test.step("the tester can no longer start a session", async () => {
    await testerPage.goto(`${paths.participantPath}/test`)
    // The page itself is gone for the tester today ("Page not found"): the API reads a tester's
    // sessions on an active campaign only. What must hold either way: no new session.
    await expect(testerPage.getByText(/Page not found|Your sessions/u)).toBeVisible()
    await expect(testerPage.getByRole("button", { name: "Start a session" })).toBeHidden()
  })

  await test.step("the reviewer can read the session, not review it", async () => {
    await managerPage.goto(`${paths.participantPath}/review`)
    await expect(
      managerPage.getByText("The campaign is closed: you can read the sessions and the reviews."),
    ).toBeVisible()
    await managerPage
      .getByRole("main")
      .getByRole("link", { name: /^Review session/u })
      .click()
    await expect(managerPage.getByText(MESSAGE)).toBeVisible()
    await expect(
      managerPage.getByText("The campaign closed before you reviewed this session."),
    ).toBeVisible()
    await expect(managerPage.getByRole("button", { name: "Submit review" })).toBeHidden()
  })
})
