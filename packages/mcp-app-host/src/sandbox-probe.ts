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

/** The request both probes send: no cookie, no cache, and an end if nothing answers. */
const probeRequest = (): RequestInit => ({
  cache: "no-store",
  credentials: "omit",
  signal: AbortSignal.timeout(PROBE_TIMEOUT_IN_MILLISECONDS),
})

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
    const response = await fetch(url, { ...probeRequest(), mode: "cors" })
    if (response.ok && (await response.text()).includes(READY_TYPE)) return "sandbox_page"
    return "other_answer"
  } catch {
    // Unreadable, or unreachable: the next request tells which.
  }
  try {
    await fetch(url, { ...probeRequest(), mode: "no-cors" })
    return "other_answer"
  } catch {
    return "no_answer"
  }
}
