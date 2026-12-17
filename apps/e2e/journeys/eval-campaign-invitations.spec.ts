import { randomUUID } from "node:crypto"
import { expect, test } from "../src/fixtures.ts"
import {
  acceptOnNoAccessPage,
  createActiveCampaign,
  invite,
  signIn,
} from "../src/review-campaign.ts"

const NO_ACCESS = "You have no access to Evaluation yet"

test("a manager copies, deletes and sends again an invitation, then revokes the tester", async ({
  page: managerPage,
  testerPage,
  agent,
  target,
  baseURL,
}) => {
  test.slow()
  const campaignName = `Campaign ${randomUUID()}`
  const tester = target.testerEmail
  let paths = { managerPath: "", participantPath: "" }

  await test.step("a manager invites a tester and copies the invitation link", async () => {
    paths = await createActiveCampaign(managerPage, {
      evaluationUrl: agent.evaluationUrl,
      email: target.userEmail,
      name: campaignName,
    })
    await invite(managerPage, tester, "Tester")
    await managerPage.context().grantPermissions(["clipboard-read", "clipboard-write"])
    await managerPage.getByRole("button", { name: `Copy the invitation link of ${tester}` }).click()
    await expect(managerPage.getByText("The invitation link was copied.")).toBeVisible()
    const link = await managerPage.evaluate(() => navigator.clipboard.readText())
    // The platform's home, which asks the invited person to sign in with that address.
    expect(link).toBe(`${baseURL}/?login_hint=${encodeURIComponent(tester)}`)
  })

  await test.step("they delete the invitation: the tester no longer sees it", async () => {
    await managerPage.getByRole("button", { name: `Delete the invitation of ${tester}` }).click()
    const dialog = managerPage.getByRole("alertdialog")
    await expect(dialog).toContainText(`${tester} will no longer be able to accept it.`)
    await dialog.getByRole("button", { name: "Delete", exact: true }).click()
    await expect(
      managerPage.getByRole("button", { name: `Copy the invitation link of ${tester}` }),
    ).toBeHidden()

    await testerPage.goto("/eval/")
    await signIn(testerPage, tester)
    await expect(testerPage.getByText(NO_ACCESS)).toBeVisible()
    await expect(
      testerPage.getByRole("button", { name: `Accept the invitation to ${campaignName}` }),
    ).toBeHidden()
  })

  await test.step("invited again, the tester accepts and joins the campaign", async () => {
    await invite(managerPage, tester, "Tester")
    await testerPage.reload()
    await acceptOnNoAccessPage(testerPage, {
      campaignName,
      participantPath: paths.participantPath,
    })
    await expect(testerPage.getByRole("button", { name: "Start a session" })).toBeVisible()
  })

  await test.step("the manager revokes the tester, who loses access", async () => {
    await managerPage.goto(paths.managerPath)
    await managerPage.getByRole("tab", { name: "Participants" }).click()
    await managerPage.getByRole("button", { name: `Revoke ${tester}` }).click()
    await managerPage
      .getByRole("alertdialog")
      .getByRole("button", { name: "Revoke", exact: true })
      .click()
    await expect(managerPage.getByText(`${tester} was revoked.`)).toBeVisible()
    await expect(managerPage.getByRole("button", { name: `Revoke ${tester}` })).toBeHidden()

    await testerPage.goto("/eval/")
    await expect(testerPage.getByText(NO_ACCESS)).toBeVisible()
    await testerPage.goto(`${paths.participantPath}/test`)
    await expect(testerPage.getByRole("button", { name: "Start a session" })).toBeHidden()
  })
})
