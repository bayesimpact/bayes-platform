import { afterEach, describe, expect, it, vi } from "vitest"
import { activateLocale, i18n, LOCALES, SPEECH_LANGUAGES } from "@/app/i18n"
import { chat } from "./chat"

describe("the Desk's chat", () => {
  it.each(LOCALES)("dictates in the speech language of %s", (locale) => {
    expect(chat.speechLanguageOf(locale)).toBe(SPEECH_LANGUAGES[locale])
  })

  it("dictates in the default language's speech language for a language the Desk does not speak", () => {
    expect(chat.speechLanguageOf("ja")).toBe(SPEECH_LANGUAGES.en)
  })

  it("names the Desk to the MCP Apps it hosts", () => {
    expect(chat.host.name).toBe("caseai-connect-desk")
  })

  describe("the sandbox origin of MCP Apps", () => {
    afterEach(() => {
      vi.unstubAllEnvs()
    })

    it("is the one the Desk's configuration sets", async () => {
      const mcpAppSandboxOrigin = "https://{label}.usercontent.example"
      vi.stubEnv("VITE_MCP_APP_SANDBOX_ORIGIN", mcpAppSandboxOrigin)
      // The configuration is read once, when its module loads: this chat loads afresh.
      vi.resetModules()
      const { chat: configuredChat } = await import("./chat")

      expect(configuredChat.mcpAppSandboxOrigin()).toBe(mcpAppSandboxOrigin)
    })
  })

  describe("its texts", () => {
    afterEach(async () => {
      await activateLocale("en")
    })

    const texts = [
      ["agentUnreachable", chat.texts.agentUnreachable],
      ["newVersion", chat.texts.newVersion],
      ["microphoneRefused", chat.texts.microphoneRefused],
    ] as const

    it.each(
      LOCALES.flatMap((locale) => texts.map(([name, text]) => [locale, name, text] as const)),
    )("have a translation in %s for %s", async (locale, _name, text) => {
      await activateLocale(locale)

      expect(i18n._(text)).not.toBe(text.id)
      // A message with no translation shows its English source.
      if (locale !== "en") expect(i18n._(text)).not.toBe(text.message)
    })

    it.each(texts)("name the Desk in English: %s", (_name, text) => {
      expect(i18n._(text)).toContain("Desk")
    })

    it("are the sentences of the French catalog", async () => {
      await activateLocale("fr")

      expect(i18n._(chat.texts.agentUnreachable)).toBe(
        "Le Desk n'a pas pu joindre l'agent. Vérifiez votre connexion.",
      )
      expect(i18n._(chat.texts.newVersion)).toBe(
        "Une nouvelle version du Desk est disponible. Rechargez la page.",
      )
      expect(i18n._(chat.texts.microphoneRefused)).toBe(
        "Le Desk n’a pas accès à votre micro. Autorisez-le dans votre navigateur, puis réessayez.",
      )
    })
  })
})
