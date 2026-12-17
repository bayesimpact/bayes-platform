import { randomUUID } from "node:crypto"
import { expect, test } from "../src/fixtures.ts"
import {
  acceptAsNewcomer,
  acceptFromSidebar,
  createActiveCampaign,
  giveSessionFeedback,
  invite,
  REPLY,
  rate,
  starOf,
  startSession,
} from "../src/review-campaign.ts"

const MESSAGE = "Hello from the campaign's tester"
const TESTER_COMMENT = "The answer was easy to read"
const REVIEWER_COMMENT = "The answer matches the question"

test("a tester tries an agent in a review campaign, then a reviewer reviews the session", async ({
  page: reviewerPage,
  testerPage,
  agent,
  target,
}) => {
  // Two people and a whole campaign: a busy machine needs more than the default 30 seconds.
  test.slow()
  const campaignName = `Campaign ${randomUUID()}`
  let participantPath = ""

  await test.step("a person creates a campaign and activates it", async () => {
    ;({ participantPath } = await createActiveCampaign(reviewerPage, {
      evaluationUrl: agent.evaluationUrl,
      email: target.userEmail,
      name: campaignName,
    }))
  })

  await test.step("they join it as a reviewer and invite a tester", async () => {
    await invite(reviewerPage, target.userEmail, "Reviewer")
    await invite(reviewerPage, target.testerEmail, "Tester")
    await acceptFromSidebar(reviewerPage, campaignName)
  })

  await test.step("the tester starts a session, writes a message and gives feedback", async () => {
    await acceptAsNewcomer(testerPage, {
      email: target.testerEmail,
      campaignName,
      participantPath,
    })
    await startSession(testerPage, { agentName: agent.name, message: MESSAGE })
    await expect(testerPage.getByRole("button", { name: "Good reply" })).toBeVisible()
    await giveSessionFeedback(testerPage, { rating: 4, comment: TESTER_COMMENT })
    await expect(testerPage.getByRole("link", { name: "Fill the final survey" })).toBeVisible()
  })

  await test.step("the reviewer reads the session and reviews it", async () => {
    await reviewerPage.goto(`${participantPath}/review`)
    await reviewerPage
      .getByRole("main")
      .getByRole("link", { name: /^Review session/u })
      .click()
    await expect(reviewerPage.getByText(MESSAGE)).toBeVisible()
    await expect(reviewerPage.getByText(REPLY)).toBeVisible()
    // The reviewer judges on their own: what happened shows, the tester's opinion once submitted.
    await expect(reviewerPage.getByText("Partially")).toBeVisible()
    await expect(reviewerPage.getByText(TESTER_COMMENT)).toBeHidden()

    await rate(reviewerPage, "Your rating", 3)
    await reviewerPage.getByRole("textbox", { name: "Comment" }).fill(REVIEWER_COMMENT)
    await rate(reviewerPage, "Were the agent's answers factually correct?", 4)
    await reviewerPage.getByRole("button", { name: "Submit review" }).click()
    await expect(reviewerPage.getByText("Your review was saved.")).toBeVisible()
    await expect(reviewerPage.getByText(TESTER_COMMENT)).toBeVisible()
  })

  await test.step("the review is still there after a reload", async () => {
    await reviewerPage.reload()
    await expect(reviewerPage.getByRole("textbox", { name: "Comment" })).toHaveValue(
      REVIEWER_COMMENT,
    )
    await expect(starOf(reviewerPage, "Your rating", 3)).toBeChecked()
    await expect(
      starOf(reviewerPage, "Were the agent's answers factually correct?", 4),
    ).toBeChecked()
    await expect(reviewerPage.getByText(TESTER_COMMENT)).toBeVisible()
    await expect(reviewerPage.getByText("Partially")).toBeVisible()
    await expect(reviewerPage.getByLabel("Rated 4 out of 5")).toBeVisible()
    await expect(reviewerPage.getByLabel("Rated 5 out of 5")).toBeVisible()
  })
})
