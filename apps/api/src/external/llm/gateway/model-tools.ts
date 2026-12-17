import type { LanguageModelV3FunctionTool, LanguageModelV3ToolChoice } from "@ai-sdk/provider"
import { asSchema, jsonSchema } from "@ai-sdk/provider-utils"
import type { JsonSchema, ObjectSchema, ToolDefinition } from "@/external/llm/harness"

/** The JSON Schema the model is given: converted from zod as the AI SDK does, or as declared. */
export async function toJsonSchema(schema: ObjectSchema): Promise<JsonSchema> {
  const source =
    schema.source.kind === "zod" ? asSchema(schema.source.schema) : jsonSchema(schema.source.schema)
  return (await source.jsonSchema) as JsonSchema
}

/**
 * The tools as the model is told of them, and the choice left to it. `strict`
 * asks the provider to constrain the arguments to the schema (Vertex Gemini
 * then validates them).
 */
export async function toModelTools(
  tools: readonly ToolDefinition[] | undefined,
  { strict }: { strict: boolean },
): Promise<{ tools?: LanguageModelV3FunctionTool[]; toolChoice?: LanguageModelV3ToolChoice }> {
  if (!tools || tools.length === 0) return {}
  const modelTools = await Promise.all(
    tools.map(
      async (tool): Promise<LanguageModelV3FunctionTool> => ({
        type: "function",
        name: tool.name,
        description: tool.description,
        inputSchema: (await toJsonSchema(
          tool.inputSchema,
        )) as LanguageModelV3FunctionTool["inputSchema"],
        ...(strict ? { strict: true } : {}),
      }),
    ),
  )
  return { tools: modelTools, toolChoice: { type: "auto" } }
}
