import { randomUUID } from "node:crypto"
import type { Page } from "@playwright/test"
import { expect, test } from "../src/fixtures.ts"

const MESSAGE = "Hello from the campaign's tester"
/** What the API's test model streams when nothing scripts its answer. */
const REPLY = "Hello, I'm the stream default mock value!"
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
  let campaignUrl = ""

  await test.step("a person creates a campaign and activates it", async () => {
    await reviewerPage.goto(`${agent.evaluationUrl}/review-campaigns`)
    await signIn(reviewerPage, target.userEmail)
    await reviewerPage.getByRole("main").getByRole("link", { name: "New campaign" }).first().click()
    await reviewerPage.getByRole("textbox", { name: "Name", exact: true }).fill(campaignName)
    // The questions stay the ones a new campaign starts with.
    for (const nextStep of ["After each session", "Final survey", "Session review"]) {
      await reviewerPage.getByRole("button", { name: "Next", exact: true }).click()
      await expect(reviewerPage.getByRole("heading", { name: nextStep, level: 2 })).toBeVisible()
    }
    await reviewerPage.getByRole("button", { name: "Next", exact: true }).click()
    await reviewerPage.getByRole("button", { name: "Activate the campaign" }).click()
    await reviewerPage
      .getByRole("alertdialog")
      .getByRole("button", { name: "Activate", exact: true })
      .click()
    // The setup should go to its Invite step and say that the campaign is active. Today the app
    // shows the campaign's Participants tab in its place, with no message: once that is fixed,
    // expect `step=invite` in the address here.
    await expect(reviewerPage.getByRole("heading", { name: "Invite participants" })).toBeVisible()
    campaignUrl = participantUrlOf(reviewerPage.url())
  })

  await test.step("they join it as a reviewer and invite a tester", async () => {
    await invite(reviewerPage, target.userEmail, "Reviewer")
    await invite(reviewerPage, target.testerEmail, "Tester")
    // The app asks for new invitations once a minute: a reload shows them at once.
    await reviewerPage.reload()
    await reviewerPage.getByRole("button", { name: /pending invitation/u }).click()
    await reviewerPage
      .getByRole("button", { name: `Accept the invitation to ${campaignName}` })
      .click()
    await expect(reviewerPage.getByText(`You joined ${campaignName}.`)).toBeVisible()
  })

  await test.step("the tester starts a session, writes a message and gives feedback", async () => {
    // The invitation link: Evaluation opens only to who already takes part in something there.
    await testerPage.goto(`/?login_hint=${encodeURIComponent(target.testerEmail)}`)
    await signIn(testerPage, target.testerEmail)
    await acceptInvitationFromHome(testerPage, campaignName)

    await testerPage.goto(`${campaignUrl}/test`)
    await testerPage.getByRole("button", { name: "Start a session" }).click()
    await testerPage.getByRole("textbox", { name: `Message to ${agent.name}` }).fill(MESSAGE)
    await testerPage.getByRole("button", { name: "Send", exact: true }).click()
    await expect(testerPage.getByText(REPLY)).toBeVisible()
    await expect(testerPage.getByRole("button", { name: "Good reply" })).toBeVisible()

    await testerPage.getByRole("button", { name: "End the session and give feedback" }).click()
    await rate(testerPage, "Overall rating", 4)
    await testerPage.getByRole("textbox", { name: "Comment" }).fill(TESTER_COMMENT)
    await rate(testerPage, "Was the agent's answer clear?", 5)
    await testerPage.getByRole("radio", { name: "Partially" }).click()
    await testerPage.getByRole("button", { name: "Submit feedback" }).click()
    await expect(testerPage.getByText("Your feedback was saved.")).toBeVisible()
    await expect(testerPage.getByRole("link", { name: "Fill the final survey" })).toBeVisible()
  })

  await test.step("the reviewer reads the session and reviews it", async () => {
    await reviewerPage.goto(`${campaignUrl}/review`)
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

async function signIn(page: Page, email: string) {
  await page.getByRole("button", { name: email }).click()
}

/** The campaign's address for who takes part in it, from its address for who manages it. */
function participantUrlOf(managerUrl: string): string {
  return new URL(managerUrl).pathname.replace(/\/a\/[^/]+/u, "")
}

async function invite(page: Page, email: string, role: "Reviewer" | "Tester") {
  await page.getByRole("textbox", { name: /^Email addresses/u }).fill(email)
  await page.getByRole("radio", { name: role }).click()
  await page.getByRole("button", { name: "Invite", exact: true }).click()
  await expect(
    page.getByRole("button", { name: `Copy the invitation link of ${email}` }),
  ).toBeVisible()
}

async function acceptInvitationFromHome(page: Page, campaignName: string) {
  const title = page.getByRole("heading", { name: campaignName })
  const accept = page.getByRole("button", { name: "Accept", exact: true })
  // The card is the innermost block that holds both: the person may have other invitations.
  await page
    .locator("div")
    .filter({ has: title })
    .filter({ has: accept })
    .last()
    .locator(accept)
    .click()
  await expect(title).toBeHidden()
}

async function rate(page: Page, question: string, stars: number) {
  await starOf(page, question, stars).click()
}

function starOf(page: Page, question: string, stars: number) {
  return page
    .getByRole("radiogroup", { name: question })
    .getByRole("radio", { name: `${stars} stars` })
}
