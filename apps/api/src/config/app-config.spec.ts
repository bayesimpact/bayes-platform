import { AppConfig } from "./app-config"

describe("AppConfig", () => {
  const key = "APP_CONFIG_SPEC_VALUE"
  const configWith = (value: string | undefined) => AppConfig.fromValues({ [key]: value })

  describe("fromEnvironment", () => {
    afterEach(() => {
      delete process.env[key]
    })

    it("reads the environment on every call", () => {
      const appConfig = AppConfig.fromEnvironment()
      expect(appConfig.getString(key)).toBeUndefined()
      process.env[key] = "set later"
      expect(appConfig.getString(key)).toBe("set later")
    })
  })

  describe("getRawString", () => {
    it("keeps the value exactly as set", () => {
      expect(configWith("  a value  ").getRawString(key)).toBe("  a value  ")
      expect(configWith("").getRawString(key)).toBe("")
      expect(configWith(undefined).getRawString(key)).toBeUndefined()
    })
  })

  describe("getString", () => {
    it("removes surrounding spaces", () => {
      expect(configWith("  a value  ").getString(key)).toBe("a value")
    })

    it.each([
      ["unset", undefined],
      ["empty", ""],
      ["blank", "   "],
    ])("gives the default when the value is %s", (_case, value) => {
      expect(configWith(value).getString(key)).toBeUndefined()
      expect(configWith(value).getString(key, "fallback")).toBe("fallback")
    })
  })

  describe("getRequiredString", () => {
    it("gives the value", () => {
      expect(configWith(" a value ").getRequiredString(key)).toBe("a value")
    })

    it.each([
      ["unset", undefined],
      ["blank", "  "],
    ])("throws when the value is %s", (_case, value) => {
      expect(() => configWith(value).getRequiredString(key)).toThrow(`${key} must be set.`)
    })
  })

  describe("getBoolean", () => {
    it.each([
      ["true", true],
      [" TRUE ", true],
      ["false", false],
      ["yes", false],
    ])("reads %j as %s", (value, expected) => {
      expect(configWith(value).getBoolean(key, !expected)).toBe(expected)
    })

    it.each([
      ["unset", undefined],
      ["blank", " "],
    ])("gives the default when the value is %s", (_case, value) => {
      expect(configWith(value).getBoolean(key, true)).toBe(true)
      expect(configWith(value).getBoolean(key, false)).toBe(false)
    })
  })

  describe("getInt", () => {
    it("reads an integer", () => {
      expect(configWith("3").getInt(key, 0)).toBe(3)
    })

    it.each([
      ["unset", undefined],
      ["empty", ""],
      ["not a number", "three"],
    ])("gives the default when the value is %s", (_case, value) => {
      expect(configWith(value).getInt(key, 2)).toBe(2)
    })
  })

  describe("getPositiveInt", () => {
    it("reads a plain positive integer", () => {
      expect(configWith("42").getPositiveInt(key)).toBe(42)
    })

    it.each([
      ["unset", undefined],
      ["empty", ""],
    ])("gives the default when the value is %s", (_case, value) => {
      expect(configWith(value).getPositiveInt(key, 7)).toBe(7)
    })

    it("throws when unset without a default", () => {
      expect(() => configWith(undefined).getPositiveInt(key)).toThrow(
        /APP_CONFIG_SPEC_VALUE must be set\./,
      )
    })

    it.each([
      ["zero", "0"],
      ["negative", "-5"],
      ["a trailing unit", "15m"],
      ["a decimal", "1.5"],
      ["a leading plus sign", "+15"],
      ["surrounding whitespace", " 15 "],
      ["text", "not-a-number"],
    ])("rejects %s even when a default is set", (_case, value) => {
      expect(() => configWith(value).getPositiveInt(key, 7)).toThrow(
        /APP_CONFIG_SPEC_VALUE must be a positive integer\./,
      )
    })
  })
})
