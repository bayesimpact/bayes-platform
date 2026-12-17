import { randomUUID } from "node:crypto"
import { expect, test } from "../src/fixtures.ts"
import {
  acceptAsNewcomer,
  acceptFromSidebar,
  createActiveCampaign,
  giveSessionFeedback,
  invite,
  openSessionToReview,
  startSession,
  submitReview,
} from "../src/review-campaign.ts"

const FIRST_REVIEW = "Correct, and polite"
const SECOND_REVIEW = "Correct, could be shorter"

test("two reviewers review one session, each blind until they submit", async ({
  page: firstReviewerPage,
  secondReviewerPage,
  testerPage,
  agent,
  target,
}) => {
  test.slow()
  const campaignName = `Campaign ${randomUUID()}`
  let participantPath = ""

  await test.step("a manager invites two reviewers and a tester, who tries the agent", async () => {
    ;({ participantPath } = await createActiveCampaign(firstReviewerPage, {
      evaluationUrl: agent.evaluationUrl,
      email: target.userEmail,
      name: campaignName,
    }))
    await invite(firstReviewerPage, target.userEmail, "Reviewer")
    await invite(firstReviewerPage, target.secondReviewerEmail, "Reviewer")
    await invite(firstReviewerPage, target.testerEmail, "Tester")
    await acceptFromSidebar(firstReviewerPage, campaignName)
    await acceptAsNewcomer(secondReviewerPage, {
      email: target.secondReviewerEmail,
      campaignName,
      participantPath,
      opens: "review",
    })
    await acceptAsNewcomer(testerPage, {
      email: target.testerEmail,
      campaignName,
      participantPath,
    })
    await startSession(testerPage, { agentName: agent.name, message: "Hello" })
    await giveSessionFeedback(testerPage, { rating: 4, comment: "Fine" })
  })

  await test.step("the first reviewer reviews it, alone so far", async () => {
    await openSessionToReview(firstReviewerPage, participantPath)
    await expect(firstReviewerPage.getByText("Other reviewers")).toBeHidden()
    await submitReview(firstReviewerPage, { rating: 4, comment: FIRST_REVIEW })
    await expect(
      firstReviewerPage.getByText("You are the only reviewer of this session so far."),
    ).toBeVisible()
  })

  await test.step("the second reviewer reads the first review only after theirs", async () => {
    await openSessionToReview(secondReviewerPage, participantPath)
    await expect(secondReviewerPage.getByRole("button", { name: "Submit review" })).toBeVisible()
    await expect(secondReviewerPage.getByText(FIRST_REVIEW)).toBeHidden()
    await submitReview(secondReviewerPage, { rating: 2, comment: SECOND_REVIEW })
    await expect(secondReviewerPage.getByText("Other reviewers")).toBeVisible()
    await expect(secondReviewerPage.getByText(FIRST_REVIEW)).toBeVisible()
  })

  await test.step("the first reviewer now reads the second review", async () => {
    await firstReviewerPage.reload()
    await expect(firstReviewerPage.getByText(SECOND_REVIEW)).toBeVisible()
    await expect(
      firstReviewerPage.getByText("You are the only reviewer of this session so far."),
    ).toBeHidden()
  })
})
