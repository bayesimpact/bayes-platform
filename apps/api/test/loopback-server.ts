import type { Server } from "node:http"
import type { AddressInfo } from "node:net"

const baseUrls = new WeakMap<Server, Promise<string>>()

/**
 * Starts a test server on a free port of 127.0.0.1, once, and returns its URL. It then listens
 * until the spec closes it, which `app.close()` does.
 *
 * A test server never listens on the wildcard address, as `listen(0)` does: macOS can give it a
 * port that another local program holds on 127.0.0.1, and that program then answers the requests
 * of the test, often with a 404.
 */
export function startOnLoopback(server: Server): Promise<string> {
  const startedBaseUrl = baseUrls.get(server)
  if (startedBaseUrl) return startedBaseUrl

  const baseUrl = new Promise<string>((resolve, reject) => {
    server.once("error", reject)
    server.once("close", () => baseUrls.delete(server))
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject)
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
    })
  })
  baseUrls.set(server, baseUrl)
  return baseUrl
}
