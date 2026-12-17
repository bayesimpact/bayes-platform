import type { JSONSchema7, JSONSchema7Definition } from "@ai-sdk/provider"
import { asSchema, jsonSchema } from "@ai-sdk/provider-utils"
import type { ObjectSchema, ToolDefinition } from "@/external/llm/harness"

/**
 * One line per tool, `- name: description` then its parameters, for the
 * models that read their tools in the system prompt (MedGemma).
 * Undefined when there is no tool.
 */
export function describeToolsForPrompt(
  tools: readonly ToolDefinition[] | undefined,
): string[] | undefined {
  if (!tools || tools.length === 0) return undefined
  return tools.map(
    (tool) =>
      `- ${tool.name}: ${tool.description}\n  Parameters: ${inputSchemaToArgumentString(tool.inputSchema)}`,
  )
}

/**
 * Renders the JSON Schema of a tool input, whether the tool declares it
 * with zod or as a JSON Schema (MCP tools).
 */
function inputSchemaToArgumentString(inputSchema: ObjectSchema): string {
  const { source } = inputSchema
  const schema = source.kind === "zod" ? asSchema(source.schema) : jsonSchema(source.schema)
  const jsonSchemaValue = schema.jsonSchema
  // A schema only available asynchronously cannot go into a synchronous prompt.
  if (typeof (jsonSchemaValue as PromiseLike<JSONSchema7>).then === "function") return "unknown"
  return jsonSchemaToArgumentString(jsonSchemaValue as JSONSchema7)
}

/**
 * A compact, TypeScript-like rendering of a JSON Schema, e.g.
 * `{ query: string; limit: number | null }`. In a union, the first member
 * is the intended type: the others (`null`, the lenient `string` of
 * `zNullableType`) only widen what is accepted, so only `| null` is kept.
 * A field that is not required reads `| null` too, unless it has a default.
 */
export function jsonSchemaToArgumentString(schema: JSONSchema7Definition | undefined): string {
  if (schema === undefined || typeof schema === "boolean") return "unknown"

  if (schema.default !== undefined) {
    const { default: defaultValue, ...withoutDefault } = schema
    return `${jsonSchemaToArgumentString(withoutDefault)} (default: ${formatDefault(defaultValue)})`
  }

  const members = schema.anyOf ?? schema.oneOf
  if (members) {
    const isNull = (member: JSONSchema7Definition) =>
      typeof member === "object" && member.type === "null"
    const intended = jsonSchemaToArgumentString(members.find((member) => !isNull(member)))
    return members.some(isNull) ? `${intended} | null` : intended
  }

  if (Array.isArray(schema.type)) {
    const intended = jsonSchemaToArgumentString({
      ...schema,
      type: schema.type.find((type) => type !== "null"),
    })
    return schema.type.includes("null") ? `${intended} | null` : intended
  }

  if (schema.enum) return schema.enum.map((value) => formatValue(value)).join(" | ")
  if (schema.const !== undefined) return formatValue(schema.const)

  switch (schema.type) {
    case "string":
      return "string"
    case "number":
    case "integer":
      return "number"
    case "boolean":
      return "boolean"
    case "array": {
      const items = Array.isArray(schema.items) ? schema.items[0] : schema.items
      const inner = jsonSchemaToArgumentString(items)
      return /\s/.test(inner) ? `Array<${inner}>` : `${inner}[]`
    }
    case "object": {
      if (!schema.properties) return "object"
      const required = new Set(schema.required ?? [])
      const fields = Object.entries(schema.properties).map(([key, value]) => {
        const rendered = jsonSchemaToArgumentString(value)
        const hasDefault = typeof value === "object" && value.default !== undefined
        const nullable =
          !required.has(key) && !hasDefault && !rendered.endsWith("| null") ? " | null" : ""
        return `${key}: ${rendered}${nullable}`
      })
      return `{ ${fields.join("; ")} }`
    }
    default:
      return "unknown"
  }
}

function formatValue(value: unknown): string {
  return typeof value === "string" ? `'${value}'` : String(value)
}

function formatDefault(value: unknown): string {
  if (typeof value === "string") return `'${value.replace(/'/g, "\\'")}'`
  if (typeof value === "object" && value !== null) return JSON.stringify(value)
  return String(value)
}
