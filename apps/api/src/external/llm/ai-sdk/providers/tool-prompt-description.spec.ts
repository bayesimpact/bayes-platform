import type { JSONSchema7Definition } from "@ai-sdk/provider"
import { z } from "zod"
import { zNullableType } from "@/common/zod-helper"
import {
  describeToolsForPrompt,
  jsonSchemaToArgumentString,
} from "@/external/llm/ai-sdk/providers/tool-prompt-description"
import { defineTool, ObjectSchema } from "@/external/llm/harness"

describe("describeToolsForPrompt", () => {
  it("describes a zod tool exactly as before (no prompt change for existing tools)", () => {
    const tools = [
      defineTool({
        name: "test",
        description: "A test tool",
        inputSchema: z.object({
          stringVal: zNullableType(z.string(), "String"),
          boolVal: zNullableType(z.boolean(), "Boolean"),
          intVal: zNullableType(z.int(), "Int"),
          numberVal: zNullableType(z.number(), "Number"),
        }),
        execute: async () => ({}),
      }),
    ]

    expect(describeToolsForPrompt(tools)).toEqual([
      "- test: A test tool\n  Parameters: { stringVal: string | null; boolVal: boolean | null; intVal: number | null; numberVal: number | null }",
    ])
  })

  it("describes nested objects, optional and default fields, enums and arrays as before", () => {
    const tools = [
      defineTool({
        name: "test",
        description: "A test tool",
        inputSchema: z.object({
          stringVal: zNullableType(z.string(), "String"),
          objVal: z.object({ boolVal: zNullableType(z.boolean(), "Boolean") }),
          optionalVal: z.string().optional(),
          language: z.string().default("fr"),
          severity: z.enum(["low", "high"]),
          tags: z.array(z.string()),
          items: z.array(z.object({ title: z.string() })),
        }),
        execute: async () => ({}),
      }),
    ]

    expect(describeToolsForPrompt(tools)?.[0]).toBe(
      "- test: A test tool\n  Parameters: { stringVal: string | null; objVal: { boolVal: boolean | null }; optionalVal: string | null; language: string (default: 'fr'); severity: 'low' | 'high'; tags: string[]; items: Array<{ title: string }> }",
    )
  })

  it("describes the parameters of an MCP tool declared as JSON Schema", () => {
    const tools = [
      defineTool({
        name: "search_documents",
        description: "Searches the documents.",
        inputSchema: ObjectSchema.json({
          type: "object",
          properties: { query: { type: "string" }, limit: { type: "integer" } },
          required: ["query"],
        }),
        execute: async () => ({}),
      }),
    ]

    expect(describeToolsForPrompt(tools)).toEqual([
      "- search_documents: Searches the documents.\n  Parameters: { query: string; limit: number | null }",
    ])
  })

  it("is undefined without tools", () => {
    expect(describeToolsForPrompt([])).toBeUndefined()
  })
})

describe("jsonSchemaToArgumentString", () => {
  it.each<[string, JSONSchema7Definition, string]>([
    ["a nullable type list", { type: ["string", "null"] }, "string | null"],
    ["a one-of union", { oneOf: [{ type: "number" }, { type: "null" }] }, "number | null"],
    ["a constant", { const: "summary" }, "'summary'"],
    ["a free-form object", { type: "object" }, "object"],
    ["an object without properties", { type: "object", properties: {} }, "{  }"],
    ["a boolean schema", true, "unknown"],
  ])("renders %s", (_case, schema, expected) => {
    expect(jsonSchemaToArgumentString(schema)).toBe(expected)
  })
})
