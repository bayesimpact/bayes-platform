import { ConfigService } from "@nestjs/config"
import { readIntEnv } from "@/common/utils/read-int-env"

describe("readIntEnv", () => {
  // A real ConfigService reads process.env on every call, which these tests set.
  const configService = new ConfigService()
  const testKey = "KEY_FOR_TEST_USE"
  afterEach(() => {
    delete process.env[testKey]
  })

  it("reads an integer", () => {
    process.env[testKey] = "3"
    expect(readIntEnv(configService, testKey, 0)).toBe(3)
  })

  it.each([
    ["unset", undefined],
    ["empty", ""],
    ["not a number", "three"],
  ])("falls back to the default when the variable is %s", (_case, value) => {
    if (value !== undefined) process.env[testKey] = value
    expect(readIntEnv(configService, testKey, 2)).toBe(2)
  })
})
