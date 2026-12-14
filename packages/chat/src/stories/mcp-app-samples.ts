import type { ChatMcpApp } from "../chat-messages"
import { appReplyDto, chatMessageOf, RELEASE_NOTES_APP_HTML } from "./story-data"

// The MCP Apps of the stories of a reply's cards: the release notes app of the samples, as a reply
// shows it, and an app whose images come from a domain it declares.

/** The release notes app of a reply, as the chat reads it from the reply's tool call. */
export function releaseNotesApp(toolCallId = "call-release-notes"): ChatMcpApp {
  const [app] = chatMessageOf(appReplyDto(2)).mcpApps
  if (!app) throw new Error("The sample reply shows an app")
  return { ...app, toolCallId }
}

/** An app of another resource, whose HTML the API may not send. */
export function pricingApp(): ChatMcpApp {
  return {
    ...releaseNotesApp("call-pricing"),
    resourceUri: "ui://pricing/card",
  }
}

/** The domain the app with an image declares, in its Content Security Policy. */
export const IMAGE_DOMAIN = "https://placehold.co"

/**
 * The release notes app with an image from a domain it declares: without that domain in its
 * policy, the browser would block the image.
 */
export const RELEASE_NOTES_WITH_IMAGE_HTML = RELEASE_NOTES_APP_HTML.replace(
  '<div class="card"><h2>Release notes</h2>',
  `<div class="card"><img src="${IMAGE_DOMAIN}/600x80.png?text=Release+2.3" alt="" style="width:100%;border-radius:6px"><h2>Release notes</h2>`,
)
