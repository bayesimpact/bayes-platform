import { expect, test } from "../src/fixtures.ts"

const MESSAGE = "Hello from the end-to-end journey"
/** What the API's test model streams when nothing scripts its answer. */
const REPLY = "Hello, I'm the stream default mock value!"

test("a visitor sends a message from the chat widget on a partner page", async ({
  page,
  agent,
  target,
}) => {
  // The partner page and the widget live on two origins of the test machine, both on loopback:
  // Chromium asks before a page reaches the loopback address space, and grants nothing by itself.
  await page.context().grantPermissions(["local-network-access"])

  // A partner page: static HTML with the snippet the Studio writes, and nothing else.
  await page.route(new URL("/partner-page.html", target.baseUrl).href, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: [
        "<!doctype html>",
        '<html lang="en">',
        '<head><meta charset="utf-8"><title>Partner page</title></head>',
        "<body><main><h1>Partner page</h1></main>",
        `<script src="${target.widgetUrl}/launcher.js" data-token="${agent.embedToken}"></script>`,
        "</body>",
        "</html>",
      ].join("\n"),
    }),
  )
  await page.goto("/partner-page.html")

  // The launcher script injected its button on the page, and opens the chat.
  await expect(page.getByRole("button", { name: "Open chat" })).toBeVisible()
  await page.getByRole("button", { name: "Open chat" }).click()

  const chat = page.frameLocator('iframe[title="Chat"]')
  await expect(chat.getByRole("textbox", { name: "Type a message…" })).toBeVisible()
  // The header carries the agent's name, which the public config route gave the page.
  await expect(chat.getByText(agent.name)).toBeVisible()

  await chat.getByRole("textbox", { name: "Type a message…" }).fill(MESSAGE)
  await chat.getByRole("button", { name: "Send message" }).click()

  await expect(chat.getByText(MESSAGE)).toBeVisible()
  await expect(chat.getByText(REPLY)).toBeVisible()
  // The copy button shows once the reply has ended, so the API has it in full.
  await expect(chat.getByRole("button", { name: "Copy to clipboard" })).toBeVisible()
})
