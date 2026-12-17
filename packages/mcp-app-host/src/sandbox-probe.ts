import { MCP_APP_SANDBOX_PATH, READY_TYPE } from "./sandbox-page"

/** How long the sandbox origin has to answer a probe. */
const PROBE_TIMEOUT_IN_MILLISECONDS = 5_000

/**
 * What answered at a sandbox origin, asked after its page failed to load in a frame:
 * - `sandbox_page`: the origin serves the sandbox page, so the network lets it through;
 * - `other_answer`: something answered that is not the sandbox page, or that the browser may
 *   not read, as a proxy does when it answers in place of a domain it blocks;
 * - `no_answer`: nothing answered: the name does not resolve, the connection is cut or refused,
 *   or an extension stops the request.
 */
export type McpAppSandboxProbe = "sandbox_page" | "other_answer" | "no_answer"

/**
 * Sends one request of the probe: no cookie, no cache, and an end if nothing answers. The timer
 * is a plain one: `AbortSignal.timeout` is missing from the older browsers some networks keep,
 * where the probe would then read every origin as one that does not answer.
 */
async function ask(url: string, mode: "cors" | "no-cors"): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_IN_MILLISECONDS)
  try {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      mode,
      signal: controller.signal,
    })
    // The body counts in the wait: a page that never ends is no answer either.
    return mode === "cors" ? new Response(await response.text(), response) : response
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Asks a sandbox origin for its page, to tell why a frame could not load it. A frame says
 * nothing of a page that fails to load, and a request does.
 *
 * The first request reads the answer, which the sandbox page allows from any origin. When the
 * browser may not read it, a second one asks only whether anything answers at all: a block page
 * does, and a name that does not resolve does not.
 *
 * It never throws.
 */
export async function probeMcpAppSandbox(sandboxOrigin: string): Promise<McpAppSandboxProbe> {
  const url = `${sandboxOrigin}${MCP_APP_SANDBOX_PATH}`
  try {
    const response = await ask(url, "cors")
    if (response.ok && (await response.text()).includes(READY_TYPE)) return "sandbox_page"
    return "other_answer"
  } catch {
    // Unreadable, or unreachable: the next request tells which.
  }
  try {
    await ask(url, "no-cors")
    return "other_answer"
  } catch {
    return "no_answer"
  }
}
