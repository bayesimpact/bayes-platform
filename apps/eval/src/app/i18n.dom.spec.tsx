import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import { HighlightedCodeBlock } from "@bayes-platform/chat"
import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { renderWithI18n } from "@/test/render-with-i18n"
import { activateLocale } from "./i18n"

describe("the texts of a shared package", () => {
  it("show in the accessible name of a component of the package", async () => {
    await activateLocale("fr")
    renderWithI18n(<ExternalLink href="https://example.com">Aide</ExternalLink>)

    expect(screen.getByRole("link", { name: /s'ouvre dans un nouvel onglet/ })).toBeInTheDocument()
  })

  it("show in French in a component of the chat package", async () => {
    await activateLocale("fr")
    renderWithI18n(<HighlightedCodeBlock code="const a = 1" language="typescript" />)

    expect(screen.getByRole("button", { name: "Copier le code" })).toBeInTheDocument()
  })
})
