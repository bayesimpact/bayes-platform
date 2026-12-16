import type { Server } from "node:http"
import type { AddressInfo } from "node:net"
import { defineRoute } from "@bayes-platform/api-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { Controller, Get, type INestApplication, Query } from "@nestjs/common"
import { Test } from "@nestjs/testing"
import supertest from "supertest"
import type { App } from "supertest/types"
import { z } from "zod"
import { listenOnLoopback } from "../../../test/e2e.helpers"
import { testRequester } from "../../../test/request"
import { testSchemaRequester } from "../../../test/schema-request"

const pingRoute = defineRoute<{ data: string }>({ method: "get", path: "ping" })
const pingSchemaRoute = defineSchemaRoute({ method: "get", path: "ping", response: z.string() })

@Controller()
class PingController {
  @Get("ping")
  ping(@Query("page") page?: string) {
    return { data: "pong", page }
  }
}

// On another address than 127.0.0.1, macOS can give the server a port that a local program holds
// on 127.0.0.1. That program then answers the requests of the test.
describe("test servers", () => {
  let app: INestApplication<App>

  const serverAddress = () => (app.getHttpServer() as Server).address() as AddressInfo | null

  beforeEach(async () => {
    const module = await Test.createTestingModule({ controllers: [PingController] }).compile()
    app = module.createNestApplication()
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  it("listens on 127.0.0.1 for a direct supertest request", async () => {
    const response = await supertest(app.getHttpServer()).get("/ping").query({ page: "1" })

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ data: "pong", page: "1" })
    expect(serverAddress()).toMatchObject({ address: "127.0.0.1" })
  })

  it("listens on 127.0.0.1 for testRequester", async () => {
    const response = await testRequester(app)({ route: pingRoute })

    expect(response.status).toBe(200)
    expect(serverAddress()).toMatchObject({ address: "127.0.0.1" })
  })

  it("listens on 127.0.0.1 for testSchemaRequester", async () => {
    const response = await testSchemaRequester(app)({ route: pingSchemaRoute })

    expect(response.status).toBe(200)
    expect(serverAddress()).toMatchObject({ address: "127.0.0.1" })
  })

  it("starts one server for requests sent together", async () => {
    const server = app.getHttpServer()

    const responses = await Promise.all([
      supertest(server).get("/ping"),
      supertest(server).get("/ping"),
    ])

    expect(responses.map((response) => response.status)).toEqual([200, 200])
  })

  it("keeps the server that listenOnLoopback started", async () => {
    const baseUrl = await listenOnLoopback(app)

    const response = await supertest(app.getHttpServer()).get("/ping")

    expect(response.status).toBe(200)
    expect(baseUrl).toBe(`http://127.0.0.1:${serverAddress()?.port}`)
    expect(await listenOnLoopback(app)).toBe(baseUrl)
  })

  it("reports a server that cannot start", async () => {
    const server = app.getHttpServer() as Server
    jest.spyOn(server, "listen").mockImplementation(() => {
      server.emit("error", new Error("no free port"))
      return server
    })

    await expect(supertest(server).get("/ping")).rejects.toThrow("no free port")
  })
})
