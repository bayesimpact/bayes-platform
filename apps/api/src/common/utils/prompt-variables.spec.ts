import { BadRequestException } from "@nestjs/common"
import {
  extractPromptVariables,
  findMissingPromptVariables,
  MissingPromptVariablesError,
  missingPromptVariablesException,
  pickDeclaredPromptVariables,
  resolveSessionPromptVariables,
  resolveSessionStartPromptVariables,
  substitutePromptVariables,
  withDocumentTagFilter,
} from "./prompt-variables"

describe("extractPromptVariables", () => {
  it("returns the declared names in order of first appearance, without duplicates", () => {
    const instructions =
      "Apply {{inclusion_criteria}} to {{title}}. Ignore {{inclusion_criteria}} again."
    expect(extractPromptVariables(instructions)).toEqual(["inclusion_criteria", "title"])
  })

  it("accepts letters, digits, underscores and dashes", () => {
    expect(extractPromptVariables("{{a_b-c9}} {{x}}")).toEqual(["a_b-c9", "x"])
  })

  it("declares nothing for an instruction without placeholders", () => {
    expect(extractPromptVariables("You are a helpful assistant.")).toEqual([])
  })

  it("ignores single braces and unclosed placeholders", () => {
    expect(extractPromptVariables("{{not closed} {single} {{ spaced }} {{ok}}")).toEqual(["ok"])
  })
})

describe("findMissingPromptVariables", () => {
  it("lists the declared variables with no value and no default", () => {
    const declared = ["a", "b", "c"]
    expect(findMissingPromptVariables(declared, { b: "B" }, { a: "A" })).toEqual(["c"])
  })

  it("treats a blank string as missing", () => {
    expect(findMissingPromptVariables(["a"], { a: "  " })).toEqual(["a"])
    expect(findMissingPromptVariables(["a"], null, { a: "" })).toEqual(["a"])
  })

  it("finds nothing missing when every declared variable is covered", () => {
    expect(findMissingPromptVariables(["a", "b"], { a: "A" }, { b: "B" })).toEqual([])
    expect(findMissingPromptVariables([], { extra: "x" })).toEqual([])
  })
})

describe("pickDeclaredPromptVariables", () => {
  it("stores the caller's values over the defaults, restricted to the declared names", () => {
    const declared = ["a", "b", "c"]
    expect(
      pickDeclaredPromptVariables(
        declared,
        { b: "caller", c: "caller" },
        { a: "default", b: "default" },
      ),
    ).toEqual({ a: "default", b: "caller", c: "caller" })
  })

  it("stores the default when the caller's value is blank", () => {
    expect(pickDeclaredPromptVariables(["a"], { a: "  " }, { a: "default" })).toEqual({
      a: "default",
    })
  })

  it("drops values for undeclared variables", () => {
    expect(pickDeclaredPromptVariables(["a"], { a: "A", extra: "x" })).toEqual({ a: "A" })
  })

  it("is null when the instructions declare nothing, even if the caller sent values", () => {
    expect(pickDeclaredPromptVariables([], { a: "A" })).toBeNull()
  })
})

describe("substitutePromptVariables", () => {
  it("substitutes every placeholder with its resolved value", () => {
    const instructions = "Criteria: {{inclusion_criteria}}. Title: {{title}}."
    expect(
      substitutePromptVariables(instructions, { inclusion_criteria: "REC only", title: "T1" }),
    ).toBe("Criteria: REC only. Title: T1.")
  })

  it("replaces an unresolved placeholder with an empty string", () => {
    expect(substitutePromptVariables("{{a}} and {{b}}", { a: "A" })).toBe("A and ")
  })

  it("leaves the instructions untouched when nothing is resolved", () => {
    expect(substitutePromptVariables("no placeholders", { a: "A" })).toBe("no placeholders")
  })
})

describe("resolveSessionPromptVariables", () => {
  const settings = { instructions: "Apply {{criteria}} to {{scope}}", model: "gpt" }

  it("returns the settings untouched when the instructions declare nothing", () => {
    expect(resolveSessionPromptVariables({ instructions: "plain" }, {})).toEqual({
      instructions: "plain",
    })
  })

  it("substitutes the session's stored values, which win over the defaults", () => {
    const resolved = resolveSessionPromptVariables(settings, {
      variables: { criteria: "C", scope: "S" },
    })
    expect(resolved.instructions).toBe("Apply C to S")
    const withDefaults = resolveSessionPromptVariables(settings, {
      variables: { criteria: "C" },
      variableDefaults: { criteria: "D", scope: "S" },
    })
    expect(withDefaults.instructions).toBe("Apply C to S")
  })

  it("forces a value from the defaults into a variable declared after the session was created", () => {
    const resolved = resolveSessionPromptVariables(
      { instructions: "Apply {{criteria}} to {{scope}}" },
      { variables: { criteria: "C" }, variableDefaults: { scope: "new-scope" } },
    )
    expect(resolved.instructions).toBe("Apply C to new-scope")
  })

  it("refuses the turn when a declared variable has neither value nor default", () => {
    expect(() => resolveSessionPromptVariables(settings, { variables: { criteria: "C" } })).toThrow(
      new MissingPromptVariablesError(["scope"]),
    )
    expect(() => resolveSessionPromptVariables(settings, {})).toThrow(
      "Missing prompt variables: criteria, scope",
    )
  })

  it("keeps the rest of the settings", () => {
    const resolved = resolveSessionPromptVariables(settings, {
      variables: { criteria: "C", scope: "S" },
    })
    expect(resolved.model).toBe("gpt")
  })
})

describe("resolveSessionStartPromptVariables", () => {
  const settings = {
    instructions: "Apply {{criteria}} to {{scope}}",
    variables: { criteria: "default-c", scope: "default-s" },
  }

  const thrownBy = (fn: () => unknown) => {
    try {
      fn()
      return null
    } catch (error) {
      return error
    }
  }

  it("returns the caller's values over the settings' defaults, restricted to the declared names", () => {
    expect(
      resolveSessionStartPromptVariables(settings, { criteria: "C", scope: "S", extra: "x" }),
    ).toEqual({ criteria: "C", scope: "S" })
  })

  it("falls back to the settings' defaults for the variables the caller left blank", () => {
    expect(resolveSessionStartPromptVariables(settings, { scope: "  " })).toEqual({
      criteria: "default-c",
      scope: "default-s",
    })
  })

  it("returns null when the instructions declare nothing, even if the caller sent values", () => {
    expect(resolveSessionStartPromptVariables({ instructions: "plain" }, { a: "A" })).toBeNull()
  })

  it("refuses the session with the 400 when a declared variable has neither value nor default", () => {
    const noScopeDefault = { ...settings, variables: { criteria: "default-c" } }
    const thrown = thrownBy(() => resolveSessionStartPromptVariables(noScopeDefault, undefined))
    expect(thrown).toBeInstanceOf(BadRequestException)
    expect((thrown as BadRequestException).getResponse()).toMatchObject({
      statusCode: 400,
      code: "MISSING_PROMPT_VARIABLES",
      missing: ["scope"],
    })
  })
})

describe("missingPromptVariablesException", () => {
  it("is a 400 with the machine-readable code and the missing list", () => {
    const exception = missingPromptVariablesException(["a", "b"])
    expect(exception.getStatus()).toBe(400)
    expect(exception.getResponse()).toEqual({
      statusCode: 400,
      message: "Missing prompt variables: a, b",
      error: "Bad Request",
      code: "MISSING_PROMPT_VARIABLES",
      missing: ["a", "b"],
    })
  })
})

describe("the variable of a document tag filter", () => {
  const EUROPE = "7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a01"
  const AFRICA = "7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a02"
  const OTHER = "7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a09"
  const filter = { tagIds: [EUROPE, AFRICA] }
  const tagsMode = { documentsRagMode: "tags" }

  it("is required at session start, though the instructions do not show it", () => {
    expect(() =>
      resolveSessionStartPromptVariables(
        { instructions: "Answer.", ...tagsMode, documentTagFilter: filter },
        {},
      ),
    ).toThrow("Missing prompt variables: document_tag_filter")
  })

  it("is not asked outside the 'tags' mode", () => {
    expect(
      resolveSessionStartPromptVariables(
        { instructions: "Answer.", documentsRagMode: "all", documentTagFilter: filter },
        { document_tag_filter: EUROPE },
      ),
    ).toBeNull()
  })

  it("is stored with the id of the tag the caller picked", () => {
    expect(
      resolveSessionStartPromptVariables(
        { instructions: "Answer.", ...tagsMode, documentTagFilter: filter },
        { document_tag_filter: ` ${EUROPE} `, other: "dropped" },
      ),
    ).toEqual({ document_tag_filter: EUROPE })
  })

  it("refuses a tag the filter does not offer, even with a default", () => {
    expect(() =>
      resolveSessionStartPromptVariables(
        {
          instructions: "Answer.",
          ...tagsMode,
          documentTagFilter: { ...filter, defaultTagId: EUROPE },
        },
        { document_tag_filter: OTHER },
      ),
    ).toThrow("Missing prompt variables: document_tag_filter")
    // A tag's name is no pick: only its id is.
    expect(() =>
      resolveSessionStartPromptVariables(
        { instructions: "Answer.", ...tagsMode, documentTagFilter: filter },
        { document_tag_filter: "Europe" },
      ),
    ).toThrow("Missing prompt variables: document_tag_filter")
  })

  it("takes the filter's default tag, whatever the settings' variable defaults say", () => {
    const settings = {
      instructions: "Answer about {{document_tag_filter}}, for {{audience}}.",
      ...tagsMode,
      documentTagFilter: { ...filter, defaultTagId: EUROPE },
      variables: { audience: "teams" },
    }
    expect(resolveSessionStartPromptVariables(settings, {})).toEqual({
      audience: "teams",
      document_tag_filter: EUROPE,
    })
    // Neither a default of the settings' variables nor a blank one replaces the filter's default.
    for (const value of [AFRICA, "  "]) {
      expect(
        resolveSessionStartPromptVariables(
          { ...settings, variables: { audience: "teams", document_tag_filter: value } },
          {},
        ),
      ).toEqual({ audience: "teams", document_tag_filter: EUROPE })
    }
  })

  it("refuses a default that is not one of the filter's tags", () => {
    expect(() =>
      resolveSessionStartPromptVariables(
        {
          instructions: "Answer.",
          ...tagsMode,
          documentTagFilter: { ...filter, defaultTagId: OTHER },
        },
        {},
      ),
    ).toThrow("Missing prompt variables: document_tag_filter")
  })

  it("shows the tag's name in the instructions, never its id", () => {
    const settings = {
      instructions: "Answer about {{document_tag_filter}}.",
      ...tagsMode,
      documentTagFilter: filter,
    }
    expect(
      resolveSessionPromptVariables(
        settings,
        { variables: { document_tag_filter: EUROPE } },
        "Europe",
      ).instructions,
    ).toBe("Answer about Europe.")
  })

  it("never refuses a turn: a session older than the filter keeps answering", () => {
    const settings = {
      instructions: "Answer about {{document_tag_filter}}.",
      ...tagsMode,
      documentTagFilter: filter,
    }
    expect(resolveSessionPromptVariables(settings, { variables: null }).instructions).toBe(
      "Answer about .",
    )
    expect(
      resolveSessionPromptVariables(
        { ...settings, instructions: "Answer." },
        { variables: null },
        null,
      ).instructions,
    ).toBe("Answer.")
  })

  it("still refuses a turn for another declared variable with no value", () => {
    expect(() =>
      resolveSessionPromptVariables(
        { instructions: "For {{audience}}.", ...tagsMode, documentTagFilter: filter },
        { variables: { document_tag_filter: EUROPE } },
        "Europe",
      ),
    ).toThrow(MissingPromptVariablesError)
  })

  it("is a usual variable for settings without a filter", () => {
    const settings = { instructions: "Answer about {{document_tag_filter}}." }
    expect(() => resolveSessionStartPromptVariables(settings, {})).toThrow(
      "Missing prompt variables: document_tag_filter",
    )
    expect(
      resolveSessionPromptVariables(settings, { variables: { document_tag_filter: "Europe" } })
        .instructions,
    ).toBe("Answer about Europe.")
  })

  it("receives the pick an app sends on its own", () => {
    expect(
      withDocumentTagFilter(
        { ...tagsMode, documentTagFilter: filter },
        { other: "kept" },
        ` ${EUROPE} `,
      ),
    ).toEqual({ other: "kept", document_tag_filter: EUROPE })
    expect(
      withDocumentTagFilter({ ...tagsMode, documentTagFilter: null }, { other: "kept" }, EUROPE),
    ).toEqual({ other: "kept" })
    expect(
      withDocumentTagFilter(
        { documentsRagMode: "all", documentTagFilter: filter },
        undefined,
        EUROPE,
      ),
    ).toBeUndefined()
    expect(
      withDocumentTagFilter({ ...tagsMode, documentTagFilter: filter }, undefined, undefined),
    ).toBeUndefined()
  })
})
