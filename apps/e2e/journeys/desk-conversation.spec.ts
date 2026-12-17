import type { Page } from "@playwright/test"
import { expect, test } from "../src/fixtures.ts"

const MESSAGE = "Hello from the end-to-end journey"
/** What the API's test model streams when nothing scripts its answer. */
const REPLY = "Hello, I'm the stream default mock value!"

test("a person sends a message and finds the conversation again", async ({
  page,
  agent,
  target,
}) => {
  await page.goto(agent.url)
  await page.getByRole("button", { name: target.userEmail }).click()

  await page.getByRole("textbox", { name: `Message to ${agent.name}` }).fill(MESSAGE)
  await page.getByRole("button", { name: "Send", exact: true }).click()
  await expect(page.getByText(REPLY)).toBeVisible()
  await expectReplyComplete(page)
  await expect(page).toHaveURL(/\/as\/[0-9a-f-]{36}$/u)

  await page.reload()
  await expect(page.getByText(MESSAGE)).toBeVisible()
  await expect(page.getByText(REPLY)).toBeVisible()
  // The test model writes a new title each time: the address is what names the conversation.
  await expect(page.locator(`a[href="${new URL(page.url()).pathname}"]`)).toBeVisible()
})

/** The thumbs-up shows once the reply has ended, so the API has it in full. */
async function expectReplyComplete(page: Page) {
  await expect(page.getByRole("button", { name: "Good reply" })).toBeVisible()
}
