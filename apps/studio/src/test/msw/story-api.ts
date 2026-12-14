import { getResponse, type RequestHandler } from "msw"
import { appBasePath } from "@/app/config"
import { forgetRecentAgents, rememberLastAgent } from "@/features/agents"
import { forgetChosenRevisions } from "@/features/conversation/playground-version"
import { appUpdate } from "@/lib/app-update"
import { buildStudioWorld, type StudioWorld } from "../factories/studio-world.factory"
import { required } from "../required"
import { installStableIds } from "../stable-ids"
import { studioHandlers } from "./handlers"

/** What a story of the whole app sets in its `studio` parameter. */
export type StudioStoryParameters = {
  /** The world the mocked API answers from: the main case by default. */
  world?: () => StudioWorld
  /** Handlers that win over the world's, built on each load so the story starts afresh. */
  handlers?: (world: StudioWorld) => RequestHandler[]
  /** The page the story opens: the home by default. */
  url?: (world: StudioWorld) => string
  /**
   * The names of the agents the person opened before, the oldest first: none by default,
   * as on a device that opens the app for the first time.
   */
  recentAgents?: string[]
}

/** The `parameters` of a story of the whole app, typed. */
export const studio = (parameters: StudioStoryParameters = {}) => ({ studio: parameters })

/** The handlers of the story on screen. */
let storyHandlers: RequestHandler[] = []
let isFetchMocked = false

/**
 * Answers the app's requests from the story's handlers, through MSW's `getResponse`, and lets
 * the others reach the network. No Service Worker: the browser of Claude Desktop cannot register
 * one, and every request of the app goes through `fetch`.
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

/** What this device keeps of the frame of the Studio, which a previous story may have changed. */
const FRAME_KEYS = [
  "studio.sidebarOpen",
  "studio.sidePanelWidth",
  "studio.sidePanelWidth.fullScreen",
  "studio.settingsPanelOpen",
] as const

/** Forgets the frame a previous story left, as on a device that opens the Studio for the first time. */
function forgetFrame(): void {
  try {
    for (const key of FRAME_KEYS) window.localStorage.removeItem(key)
  } catch {
    // Storage can be blocked: there is nothing to forget then.
  }
}

/**
 * Serves a story's world from the mocked API, with the same ids on every load and no agent
 * remembered from another story, and returns the page the story opens.
 */
export function serveStoryWorld(parameters: StudioStoryParameters = {}): string {
  mockFetch()
  // The agent a previous story left open would decide which one this story opens.
  forgetRecentAgents()
  // A sidebar or a panel a previous story hid, opened or widened would stay so here.
  forgetFrame()
  // A new release a previous story announced would show its banner here too.
  appUpdate.reset()
  // The version a previous story chose would run here too.
  forgetChosenRevisions()
  installStableIds()
  const world = (parameters.world ?? buildStudioWorld)()
  for (const name of parameters.recentAgents ?? []) {
    // A name the world does not hold is a mistake of the story: it fails rather than skip it.
    const agent = required(
      world.agents.find((candidate) => candidate.name === name),
      `the agent ${name} of the story's world`,
    )
    rememberLastAgent(agent.id)
  }
  storyHandlers = [...(parameters.handlers?.(world) ?? []), ...studioHandlers(world)]
  return parameters.url?.(world) ?? appBasePath
}
