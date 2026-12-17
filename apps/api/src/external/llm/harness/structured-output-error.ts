/**
 * Why a structured output could not be read:
 * - `invalid_json`: the model did not write a JSON object.
 * - `schema_mismatch`: the object does not fit the requested schema.
 */
export type StructuredOutputErrorReason = "invalid_json" | "schema_mismatch"

/** A structured output call returned something that is not the requested object. */
export class StructuredOutputError extends Error {
  readonly name = "StructuredOutputError"

  constructor(
    readonly reason: StructuredOutputErrorReason,
    /** What the model wrote, for the logs. */
    readonly text: string,
    options?: { cause?: unknown },
  ) {
    super(
      reason === "invalid_json"
        ? "The model did not return a JSON object"
        : "The model returned an object that does not fit the schema",
      options,
    )
  }
}
