import { AppConfig } from "@/config/app-config"
import { getApiShutdownTimeoutMs, getWorkerShutdownTimeoutMs } from "./shutdown-timeouts.config"

describe("shutdown timeouts", () => {
  // A real AppConfig reads process.env on every call, which these tests set.
  const appConfig = AppConfig.fromEnvironment()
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
    expect(getApiShutdownTimeoutMs(appConfig)).toBe(25_000)
  })

  it("defaults the workers to 100 s", () => {
    expect(getWorkerShutdownTimeoutMs(appConfig)).toBe(100_000)
  })

  it("reads the API override", () => {
    process.env.API_SHUTDOWN_TIMEOUT_MS = "9000"
    expect(getApiShutdownTimeoutMs(appConfig)).toBe(9000)
  })

  it("reads the workers override", () => {
    process.env.WORKER_SHUTDOWN_TIMEOUT_MS = "9000"
    expect(getWorkerShutdownTimeoutMs(appConfig)).toBe(9000)
  })

  it("rejects a value that is not a plain positive integer", () => {
    process.env.API_SHUTDOWN_TIMEOUT_MS = "25s"
    expect(() => getApiShutdownTimeoutMs(appConfig)).toThrow(
      /API_SHUTDOWN_TIMEOUT_MS must be a positive integer\./,
    )
  })
})
