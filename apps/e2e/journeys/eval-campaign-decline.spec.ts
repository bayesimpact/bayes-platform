import { randomUUID } from "node:crypto"
import { expect, test } from "../src/fixtures.ts"
import { createActiveCampaign, invite, signIn } from "../src/review-campaign.ts"

test("an invited person declines, and the manager sees the invitation go", async ({
  page: managerPage,
  testerPage,
  agent,
  target,
}) => {
  test.slow()
  const campaignName = `Campaign ${randomUUID()}`
  const tester = target.testerEmail
  let managerPath = ""

  await test.step("a manager invites a tester to an active campaign", async () => {
    ;({ managerPath } = await createActiveCampaign(managerPage, {
      evaluationUrl: agent.evaluationUrl,
      email: target.userEmail,
      name: campaignName,
    }))
    await invite(managerPage, tester, "Tester")
  })

  await test.step("the tester declines the invitation and keeps no access", async () => {
    await testerPage.goto("/eval/")
    await signIn(testerPage, tester)
    await testerPage
      .getByRole("button", { name: `Decline the invitation to ${campaignName}` })
      .click()
    await expect(
      testerPage.getByText(`You declined the invitation to ${campaignName}.`),
    ).toBeVisible()
    await expect(testerPage.getByText("You have no access to Evaluation yet")).toBeVisible()
    await testerPage.reload()
    await expect(
      testerPage.getByRole("button", { name: `Accept the invitation to ${campaignName}` }),
    ).toBeHidden()
  })

  await test.step("the manager no longer finds the invitation, nor a participant", async () => {
    await managerPage.goto(managerPath)
    await managerPage.getByRole("tab", { name: "Participants" }).click()
    await expect(managerPage.getByText("No participant yet.")).toBeVisible()
    await expect(
      managerPage.getByRole("button", { name: `Copy the invitation link of ${tester}` }),
    ).toBeHidden()
  })
})
