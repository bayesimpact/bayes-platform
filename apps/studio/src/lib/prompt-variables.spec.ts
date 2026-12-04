import { describe, expect, it } from "vitest"
import { extractPromptVariables } from "./prompt-variables"

describe("extractPromptVariables", () => {
  it("names the variables in the order they first appear, once each", () => {
    expect(
      extractPromptVariables(
        "You help {{customer_name}}, on the {{plan}} plan. Greet {{customer_name}} by name.",
      ),
    ).toEqual(["customer_name", "plan"])
  })

  it("reads letters, digits, dashes and underscores, and nothing else, as a name", () => {
    expect(extractPromptVariables("{{plan-2}} {{ spaced }} {{}} {single} {{né}}")).toEqual([
      "plan-2",
    ])
  })

  it("finds none in instructions without a placeholder", () => {
    expect(extractPromptVariables("You are a helpful assistant.")).toEqual([])
  })
})
