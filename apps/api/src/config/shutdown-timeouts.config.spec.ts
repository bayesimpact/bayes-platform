import { ConfigService } from "@nestjs/config"
import { getApiShutdownTimeoutMs, getWorkerShutdownTimeoutMs } from "./shutdown-timeouts.config"

describe("shutdown timeouts", () => {
  // A real ConfigService reads process.env on every call, which these tests set.
  const configService = new ConfigService()
  const originalEnv = process.env

  beforeEach(() => {
    process.env = { ...originalEnv }
    delete process.env.API_SHUTDOWN_TIMEOUT_MS
    delete process.env.WORKER_SHUTDOWN_TIMEOUT_MS
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it("defaults the API to 25 s", () => {
    expect(getApiShutdownTimeoutMs(configService)).toBe(25_000)
  })

  it("defaults the workers to 100 s", () => {
    expect(getWorkerShutdownTimeoutMs(configService)).toBe(100_000)
  })

  it("reads the API override", () => {
    process.env.API_SHUTDOWN_TIMEOUT_MS = "9000"
    expect(getApiShutdownTimeoutMs(configService)).toBe(9000)
  })

  it("reads the workers override", () => {
    process.env.WORKER_SHUTDOWN_TIMEOUT_MS = "9000"
    expect(getWorkerShutdownTimeoutMs(configService)).toBe(9000)
  })

  it("rejects a value that is not a plain positive integer", () => {
    process.env.API_SHUTDOWN_TIMEOUT_MS = "25s"
    expect(() => getApiShutdownTimeoutMs(configService)).toThrow(
      /API_SHUTDOWN_TIMEOUT_MS must be a positive integer \(milliseconds\)\./,
    )
  })
})
