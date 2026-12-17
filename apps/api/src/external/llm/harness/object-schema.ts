import type { ZodType } from "zod"

/** A JSON Schema object, as an MCP server declares a tool's input. */
export type JsonSchema = Record<string, unknown>

export type ObjectSchemaParseResult<Value> =
  | { success: true; value: Value }
  | { success: false; error: Error }

/**
 * The schema of an object the model writes: a tool's input, or a structured
 * output. Declared with zod, it also checks the object. Declared as a JSON
 * Schema (an MCP tool, a schema stored with an agent), it is sent to the model
 * as is and checks nothing.
 */
export class ObjectSchema<Value = unknown> {
  private constructor(
    readonly source: { kind: "zod"; schema: ZodType<Value> } | { kind: "json"; schema: JsonSchema },
  ) {}

  static zod<Value>(schema: ZodType<Value>): ObjectSchema<Value> {
    return new ObjectSchema<Value>({ kind: "zod", schema })
  }

  static json(schema: JsonSchema): ObjectSchema<unknown> {
    return new ObjectSchema<unknown>({ kind: "json", schema })
  }

  /** True for an object with no property: a tool that takes no argument. */
  get hasNoProperties(): boolean {
    if (this.source.kind === "json") {
      const properties = this.source.schema.properties
      return (
        typeof properties !== "object" ||
        properties === null ||
        Object.keys(properties).length === 0
      )
    }
    const shape = (this.source.schema as { shape?: unknown }).shape
    return typeof shape === "object" && shape !== null && Object.keys(shape).length === 0
  }

  parse(value: unknown): ObjectSchemaParseResult<Value> {
    if (this.source.kind === "json") return { success: true, value: value as Value }
    const parsed = this.source.schema.safeParse(value)
    return parsed.success
      ? { success: true, value: parsed.data }
      : { success: false, error: parsed.error }
  }
}
