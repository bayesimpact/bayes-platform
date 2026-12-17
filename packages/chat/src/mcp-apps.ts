import type { McpAppHtmlOutputDto } from "@bayes-platform/chat-contracts"
import type { ChatMcpApp } from "./chat-messages"

/**
 * The HTML of an app, with the domains it declares: the first one of its resource, from its
 * server, or from any server for a pointer saved before servers were named. `null` when the API
 * sent none.
 */
export function findMcpAppHtml(
  app: ChatMcpApp,
  htmls: McpAppHtmlOutputDto[],
): McpAppHtmlOutputDto | null {
  return (
    htmls.find(
      (entry) =>
        entry.resourceUri === app.resourceUri &&
        (app.mcpServerId === null || entry.mcpServerId === app.mcpServerId) &&
        entry.html.trim() !== "",
    ) ?? null
  )
}

/**
 * The message box once an app put its text in it: after what the person already wrote, as a
 * paragraph of its own, so an app never erases their words.
 */
export function withAppMessage(draft: string, text: string): string {
  return draft.trim() === "" ? text : `${draft.trimEnd()}\n\n${text}`
}

/** Whether a reply's text says something: a lone "." beside a card says nothing. */
export function hasMeaningfulText(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text)
}

/** The HTML of a conversation's apps, and whether it is still on its way. */
export type AppsHtml = {
  htmls: McpAppHtmlOutputDto[]
  isPending: boolean
}

/**
 * The apps of a reply whose card has no app to show, by tool call: for now, while a card loads
 * with little hope (`retrying`), or for good (`failed`, with the origin that was to serve its
 * sandbox when that page is what did not load). A map: a tool call id comes from the API, and
 * a plain object would also answer for a key it inherits.
 */
export type UnavailableApps = ReadonlyMap<
  string,
  { status: "retrying" } | { status: "failed"; sandboxOrigin?: string }
>

/**
 * The apps of a reply that show no card: they failed or load with little hope, or the API sent
 * no HTML for them.
 */
export function appsWithoutCard(
  apps: ChatMcpApp[],
  appsHtml: AppsHtml,
  unavailableApps: UnavailableApps,
): ChatMcpApp[] {
  return apps.filter(
    (app) =>
      unavailableApps.has(app.toolCallId) ||
      (!appsHtml.isPending && findMcpAppHtml(app, appsHtml.htmls) === null),
  )
}
