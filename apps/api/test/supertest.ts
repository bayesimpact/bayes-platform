import type { Server } from "node:http"
// The file and not the package: jest.config.js maps the package to this module.
import supertest from "supertest/index.js"
import { startOnLoopback } from "./loopback-server"

/**
 * Supertest whose servers listen on 127.0.0.1. Jest gives it to every spec that imports
 * `supertest`.
 *
 * Supertest calls `listen(0)`, on the wildcard address, and reads the port in the same tick.
 * Listening on 127.0.0.1 is asynchronous, so the port is only known when the request is sent.
 * `startOnLoopback` says why the address matters.
 *
 * The server keeps listening between two requests, so each request closes its connection: a
 * pooled one can fail with ECONNRESET when the server drops it.
 */
type SupertestRequest = {
  app: Server | string
  url: string
  set(header: string, value: string): void
  serverAddress(server: Server, path: string): string
  end(callback?: (error: unknown, response: unknown) => void): SupertestRequest
}

const requestPrototype = supertest.Test.prototype as unknown as SupertestRequest
const { serverAddress, end } = requestPrototype
const requestsWithoutServer = new WeakSet<SupertestRequest>()

requestPrototype.serverAddress = function (server, path) {
  this.set("Connection", "close")
  if (server.address()) return serverAddress.call(this, server, path)
  requestsWithoutServer.add(this)
  return path
}

requestPrototype.end = function (callback) {
  if (!requestsWithoutServer.delete(this)) return end.call(this, callback)

  startOnLoopback(this.app as Server).then(
    (baseUrl) => {
      this.url = `${baseUrl}${this.url}`
      end.call(this, callback)
    },
    (error) => callback?.(error, undefined),
  )
  return this
}

export default supertest
