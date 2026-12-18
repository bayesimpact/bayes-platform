import { setupServer } from "msw/node"
import { mockRoute } from "./mock-route"
import { testRoutes } from "./test-chat"

/**
 * The mocked API of the package's specs: `setup.ts` gives it a fresh world before each spec. The
 * platform offers the whole voice unless a spec says otherwise.
 */
export const server = setupServer(
  mockRoute(testRoutes.conversation.getSpeechAvailability, () => ({
    dictation: true,
    readAloud: true,
  })),
)
