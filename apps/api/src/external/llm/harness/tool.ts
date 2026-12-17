import type { ZodType } from "zod"
import type { ToolModelOutput } from "./message"
import { ObjectSchema } from "./object-schema"

/**
 * How a tool's call weighs on the turn:
 * - `roundTrip`: the model needs the result, so the turn goes on after it.
 * - `fireAndForget`: the model never needs the result (logging-style tools,
 *   such as the sources). A step that only calls such tools ends the turn
 *   once there is an answer.
 * - `terminal`: the call ends the turn (a hand-over), after at most one more
 *   generation for the closing sentence.
 */
export type ToolRole = "roundTrip" | "fireAndForget" | "terminal"

/** Something the model can call during a turn. */
export type Tool<Input = unknown, Output = unknown> = {
  readonly name: string
  readonly role: ToolRole
  readonly description: string
  readonly inputSchema: ObjectSchema<Input>
  execute(input: Input, context: ToolCallContext): Promise<Output>
  /** Shapes the output for the model. Without it, the model reads the output as text or JSON. */
  toModelOutput?(output: Output): ToolModelOutput | Promise<ToolModelOutput>
}

/** What a tool knows of the call it serves. */
export type ToolCallContext = {
  callId: string
}

/** What the model is told of a tool. */
export type ToolDefinition = Pick<Tool, "name" | "description" | "inputSchema">

/**
 * A tool as its author writes it: the input schema in zod (or an
 * {@link ObjectSchema}), and the role left out for a round trip.
 */
export type ToolDeclaration<Input, Output> = Omit<Tool<Input, Output>, "role" | "inputSchema"> & {
  readonly role?: ToolRole
  readonly inputSchema: ZodType<Input> | ObjectSchema<Input>
}

export function defineTool<Input, Output>(
  declaration: ToolDeclaration<Input, Output>,
): Tool<Input, Output> {
  const { inputSchema, role = "roundTrip" } = declaration
  return {
    ...declaration,
    role,
    inputSchema: inputSchema instanceof ObjectSchema ? inputSchema : ObjectSchema.zod(inputSchema),
  }
}
