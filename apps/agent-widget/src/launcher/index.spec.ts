// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest"

/** Runs the launcher as a page does, from a <script> tag, and gives the address of its frame. */
async function runLauncher(attributes: Record<string, string>): Promise<URL> {
  const script = document.createElement("script")
  // Set on the object only: happy-dom would otherwise load the file.
  Object.defineProperty(script, "src", { value: "https://widget.example.org/embed/launcher.js" })
  for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value)
  vi.spyOn(document, "currentScript", "get").mockReturnValue(script)
  // The widget stays out of the page: happy-dom loads no frame, and logs an error for each.
  const added = document.createElement("div")
  vi.spyOn(document.body, "appendChild").mockImplementation((node) => {
    added.append(node)
    return node
  })

  vi.resetModules()
  await import("./index")
  return new URL(added.querySelector("iframe")?.src ?? "")
}

describe("launcher", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("forwards data-suggestions to the chat page, one parameter per suggestion", async () => {
    const url = await runLauncher({
      "data-token": "token",
      "data-locale": "fr",
      "data-suggestions": "Nous écrire | Que faites-vous ?",
    })

    expect(url.pathname).toBe("/embed/index.html")
    expect(url.searchParams.get("embedToken")).toBe("token")
    expect(url.searchParams.get("locale")).toBe("fr")
    expect(url.searchParams.getAll("suggestion")).toEqual(["Nous écrire", "Que faites-vous ?"])
  })

  it("keeps the variables in the fragment, after the suggestions", async () => {
    const url = await runLauncher({
      "data-token": "token",
      "data-suggestions": "Contact us",
      "data-variables": '{"region":"Europe"}',
    })

    expect(url.searchParams.getAll("suggestion")).toEqual(["Contact us"])
    expect(url.hash).toContain("variables=")
  })

  it("adds no suggestion without the attribute", async () => {
    const url = await runLauncher({ "data-token": "token" })
    expect(url.searchParams.has("suggestion")).toBe(false)
  })
})
