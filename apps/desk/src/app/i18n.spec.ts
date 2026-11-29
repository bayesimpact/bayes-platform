import { hasOwnKey } from "@caseai-connect/frontend-lib"
import { describe, expect, it } from "vitest"
import { LOCALES, SHARED_CATALOGS, SPEECH_LANGUAGES } from "./i18n"

describe("the Desk's languages", () => {
  it("are those that have a catalog, which `lingui extract` writes from lingui.config.ts", () => {
    const catalogs = Object.keys(import.meta.glob("../locales/*.po")).map((path) =>
      path.replace(/^.*\/([^/]+)\.po$/, "$1"),
    )

    expect(catalogs.sort()).toEqual([...LOCALES].sort())
  })

  it("each have a speech language of their own, which starts with their code", () => {
    for (const locale of LOCALES)
      expect(SPEECH_LANGUAGES[locale]).toMatch(new RegExp(`^${locale}-`))
  })

  it("has every one of its languages in the catalog of each shared package", () => {
    for (const catalog of SHARED_CATALOGS)
      expect([...catalog.locales].sort()).toEqual(expect.arrayContaining([...LOCALES].sort()))
  })

  it("gives one translation to a message that any two of the catalogs it loads both hold", async () => {
    for (const locale of LOCALES) {
      const { messages } = await import(`../locales/${locale}.po`)
      const shared = await Promise.all(
        SHARED_CATALOGS.map((catalog) => catalog.loadMessages(locale)),
      )
      const catalogs = [...shared, messages]
      for (const [index, first] of catalogs.entries())
        for (const second of catalogs.slice(index + 1))
          for (const id of Object.keys(first).filter((key) => hasOwnKey(second, key)))
            expect(first[id], `${locale}: ${id}`).toEqual(second[id])
    }
  })
})
