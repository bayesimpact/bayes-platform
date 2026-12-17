import type { Page } from "@playwright/test"
import { expect } from "./fixtures.ts"

/** What the API's test model streams when nothing scripts its answer. */
export const REPLY = "Hello, I'm the stream default mock value!"

/** A campaign's addresses: for who manages it, and for who takes part in it. */
export type CampaignPaths = { managerPath: string; participantPath: string }

/** Signs in on the local sign-in page, which lists the people it knows. */
export async function signIn(page: Page, email: string) {
  await page.getByRole("button", { name: email }).click()
}

/**
 * Creates a campaign with the questions a new one starts with, activates it, and stays on the
 * setup's Invite step.
 */
export async function createActiveCampaign(
  page: Page,
  { evaluationUrl, email, name }: { evaluationUrl: string; email: string; name: string },
): Promise<CampaignPaths> {
  await page.goto(`${evaluationUrl}/review-campaigns`)
  await signIn(page, email)
  await page.getByRole("main").getByRole("link", { name: "New campaign" }).first().click()
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(name)
  for (const nextStep of ["After each session", "Final survey", "Session review"]) {
    await page.getByRole("button", { name: "Next", exact: true }).click()
    await expect(page.getByRole("heading", { name: nextStep, level: 2 })).toBeVisible()
  }
  await page.getByRole("button", { name: "Next", exact: true }).click()
  await page.getByRole("button", { name: "Activate the campaign" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Activate", exact: true }).click()
  await expect(
    page.getByText("The campaign is active. You can invite its participants."),
  ).toBeVisible()
  await expect(page).toHaveURL((url) => url.searchParams.get("step") === "invite")
  await expect(page.getByRole("heading", { name: "Invite participants" })).toBeVisible()
  const managerPath = new URL(page.url()).pathname
  return { managerPath, participantPath: managerPath.replace(/\/a\/[^/]+/u, "") }
}

/** Invites one person from the campaign's invitation form, and waits for their invitation. */
export async function invite(page: Page, email: string, role: "Reviewer" | "Tester") {
  const emails = page.getByRole("textbox", { name: /^Email addresses/u })
  await emails.fill(email)
  await page.getByRole("radio", { name: role }).click()
  // The form's button: the setup's stepper also names its last step Invite.
  await page
    .locator("form")
    .filter({ has: emails })
    .getByRole("button", { name: "Invite", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: `Copy the invitation link of ${email}` }),
  ).toBeVisible()
}

/** Accepts an invitation from the sidebar of a person who already has access to Evaluation. */
export async function acceptFromSidebar(page: Page, campaignName: string) {
  // The app asks for new invitations once a minute: a reload shows them at once.
  await page.reload()
  await page.getByRole("button", { name: /pending invitation/u }).click()
  await page.getByRole("button", { name: `Accept the invitation to ${campaignName}` }).click()
  await expect(page.getByText(`You joined ${campaignName}.`)).toBeVisible()
}

/**
 * Accepts an invitation as a person who takes part in nothing yet: Evaluation lists their
 * invitations in place of the app, and the accepted one opens the campaign.
 */
export async function acceptAsNewcomer(
  page: Page,
  { email, ...invitation }: { email: string } & Invitation,
) {
  await page.goto("/eval/")
  await signIn(page, email)
  await acceptOnNoAccessPage(page, invitation)
}

type Invitation = {
  campaignName: string
  participantPath: string
  /** The campaign's page the accepted invitation opens: a tester's, or a reviewer's. */
  opens?: "test" | "review"
}

/** Accepts an invitation from the list Evaluation shows to a person who takes part in nothing. */
export async function acceptOnNoAccessPage(
  page: Page,
  { campaignName, participantPath, opens = "test" }: Invitation,
) {
  await page.getByRole("button", { name: `Accept the invitation to ${campaignName}` }).click()
  await expect(page.getByText(`You joined ${campaignName}.`)).toBeVisible()
  await expect(page).toHaveURL((url) => url.pathname === `${participantPath}/${opens}`)
}

/** Opens the one session of the campaign from the reviewer's page. */
export async function openSessionToReview(page: Page, participantPath: string) {
  await page.goto(`${participantPath}/review`)
  await page
    .getByRole("main")
    .getByRole("link", { name: /^Review session/u })
    .click()
}

/** Submits a review with the session review's questions a new campaign starts with. */
export async function submitReview(
  page: Page,
  { rating, comment }: { rating: number; comment: string },
) {
  await rate(page, "Your rating", rating)
  await page.getByRole("textbox", { name: "Comment" }).fill(comment)
  await rate(page, "Were the agent's answers factually correct?", 4)
  await page.getByRole("button", { name: "Submit review" }).click()
  await expect(page.getByText("Your review was saved.")).toBeVisible()
}

/** Starts a session from the tester's page of the campaign and sends one message. */
export async function startSession(
  page: Page,
  {
    agentName,
    message,
  }: {
    agentName: string
    message: string
  },
) {
  await page.getByRole("button", { name: "Start a session" }).click()
  await page.getByRole("textbox", { name: `Message to ${agentName}` }).fill(message)
  await page.getByRole("button", { name: "Send", exact: true }).click()
  await expect(page.getByText(REPLY)).toBeVisible()
}

/** Ends the open session with the feedback form's questions a new campaign starts with. */
export async function giveSessionFeedback(
  page: Page,
  {
    rating,
    comment,
  }: {
    rating: number
    comment: string
  },
) {
  await page.getByRole("button", { name: "End the session and give feedback" }).click()
  await rate(page, "Overall rating", rating)
  await page.getByRole("textbox", { name: "Comment" }).fill(comment)
  await rate(page, "Was the agent's answer clear?", 5)
  await page.getByRole("radio", { name: "Partially" }).click()
  await page.getByRole("button", { name: "Submit feedback" }).click()
  await expect(page.getByText("Your feedback was saved.")).toBeVisible()
}

export async function rate(page: Page, question: string, stars: number) {
  await starOf(page, question, stars).click()
}

export function starOf(page: Page, question: string, stars: number) {
  return page
    .getByRole("radiogroup", { name: question })
    .getByRole("radio", { name: `${stars} stars` })
}
