import { getResponse, type RequestHandler } from "msw"
import { forgetRecentAgents, rememberLastAgent } from "@/features/agents"
import { appUpdate } from "@/lib/app-update"
import { agentOf } from "../desk-urls"
import { buildDeskWorld, type DeskWorld } from "../factories/desk-world.factory"
import { installStableIds } from "../stable-ids"
import { deskHandlers } from "./handlers"

/** What a story of the whole Desk sets in its `desk` parameter. */
export type DeskStoryParameters = {
  /** The world the mocked API answers from: the main case by default. */
  world?: () => DeskWorld
  /**
   * Handlers that win over the world's, such as a failure or an answer that never comes, built on
   * each load so the story starts afresh. They get the world, to answer from it in their own way.
   */
  handlers?: (world: DeskWorld) => RequestHandler[]
  /** The page the story opens: the home by default. */
  url?: (world: DeskWorld) => string
  /**
   * The names of the agents the person opened before, the oldest first: none by default,
   * as on a device that opens the Desk for the first time.
   */
  recentAgents?: string[]
}

/** The `parameters` of a story of the whole Desk, typed. */
export const desk = (parameters: DeskStoryParameters = {}) => ({ desk: parameters })

/** The handlers of the story on screen. */
let storyHandlers: RequestHandler[] = []
let isFetchMocked = false

/**
 * Answers the Desk's requests from the story's handlers, through MSW's `getResponse`, and lets
 * the others reach the network. No Service Worker: the browser of Claude Desktop cannot register
 * one, and every request of the Desk goes through `fetch`.
 */
function mockFetch(): void {
  if (isFetchMocked) return
  isFetchMocked = true
  const networkFetch = window.fetch.bind(window)
  const storyFetch: typeof window.fetch = async (input, init) => {
    const request = new Request(input, init)
    const response = await getResponse(storyHandlers, request.clone())
    return response ?? networkFetch(request)
  }
  // Defined rather than assigned: another interceptor, such as MSW's server when the tests render
  // the stories, may have made `fetch` read-only.
  Object.defineProperty(window, "fetch", { value: storyFetch, configurable: true, writable: true })
}

/**
 * Serves a story's world from the mocked API, with the same ids on every load and no agent
 * remembered from another story, and returns the page the story opens.
 */
export function serveStoryWorld(parameters: DeskStoryParameters = {}): string {
  mockFetch()
  // The agents a previous story left open would decide which one this story opens, and list.
  forgetRecentAgents()
  // A new release a previous story announced would show its banner here too.
  appUpdate.reset()
  installStableIds()
  const world = (parameters.world ?? buildDeskWorld)()
  // A name the world does not hold throws: the story would show fewer agents than it says.
  for (const name of parameters.recentAgents ?? []) rememberLastAgent(agentOf(world, name).id)
  storyHandlers = [...(parameters.handlers?.(world) ?? []), ...deskHandlers(world)]
  return parameters.url?.(world) ?? "/app/"
}
