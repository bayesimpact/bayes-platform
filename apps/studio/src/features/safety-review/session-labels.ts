import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"

/** How a conversation was held, in the words of the review. */
export const SESSION_TYPE_LABELS = {
  live: msg({ message: "Live", comment: "A conversation held in the app its users see" }),
  playground: msg({
    message: "Playground",
    comment: "A conversation held in the Studio's playground",
  }),
  review_campaign_tester: msg({
    message: "Review campaign",
    comment: "A conversation held by a tester of a review campaign",
  }),
} satisfies Record<string, MessageDescriptor>

/** The channel of a public session, in the words of the review. */
export const CHANNEL_LABELS = {
  embed: msg({ message: "Embed", comment: "A session held in the widget embedded on a website" }),
  app: msg({ message: "App", comment: "A session held in an app installed in another tool" }),
} satisfies Record<string, MessageDescriptor>

/** The first characters of a session id, which tell the rows of a list apart. */
export const shortIdOf = (sessionId: string): string => `${sessionId.slice(0, 8)}…`
