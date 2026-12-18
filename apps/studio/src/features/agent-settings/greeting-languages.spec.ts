import { describe, expect, it } from "vitest"
import {
  availableGreetingLanguages,
  isGreetingLocale,
  languageNameOf,
  normalizeGreetingLocale,
  withGreeting,
  withoutGreeting,
} from "./greeting-languages"

describe("the languages of a greeting", () => {
  it("stores a code in lowercase, with a hyphen", () => {
    expect(normalizeGreetingLocale(" fr_CG ")).toBe("fr-cg")
  })

  it("takes a language code and refuses a text that is none", () => {
    expect(isGreetingLocale("pt")).toBe(true)
    expect(isGreetingLocale("fr-CG")).toBe(true)
    expect(isGreetingLocale("french")).toBe(false)
  })

  it("names a language in the person's language, or keeps its code", () => {
    expect(languageNameOf("es", "en")).toBe("Spanish")
    expect(languageNameOf("es", "fr")).toBe("Espagnol")
    expect(languageNameOf("zz-not-a-code", "en")).toBe("zz-not-a-code")
  })

  it("offers the languages of the platform not used yet", () => {
    expect(availableGreetingLanguages(["en", "fr"], "en").map((language) => language.id)).toEqual([
      "de",
      "es",
      "it",
      "pl",
    ])
  })

  it("adds, changes and removes the greeting of a language, keeping the others in order", () => {
    const greetings = withGreeting({ en: "Hello" }, "es", "")
    expect(withGreeting(greetings, "es", "Hola")).toEqual({ en: "Hello", es: "Hola" })
    expect(Object.keys(withGreeting(greetings, "en", "Hi"))).toEqual(["en", "es"])
    expect(withoutGreeting(greetings, "en")).toEqual({ es: "" })
  })
})
