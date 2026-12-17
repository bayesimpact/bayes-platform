import { z } from "zod"
import {
  AnyOf,
  type CompletedStep,
  FireAndForgetOnly,
  MaxSteps,
  type StopPolicy,
  stopPolicyFor,
  TerminalToolRan,
} from "./stop-policy"
import { defineTool, type ToolRole } from "./tool"
import { ToolBox } from "./tool-box"

const step = ({ text = "", toolNames = [] }: Partial<CompletedStep> = {}): CompletedStep => ({
  text,
  toolNames,
})

const never: StopPolicy = { shouldStop: () => false }
const always: StopPolicy = { shouldStop: () => true }

describe("MaxSteps", () => {
  it("stops once the turn reaches the number of steps", () => {
    const policy = new MaxSteps(3)
    expect(policy.shouldStop([step(), step()])).toBe(false)
    expect(policy.shouldStop([step(), step(), step()])).toBe(true)
  })
})

describe("FireAndForgetOnly", () => {
  const policy = new FireAndForgetOnly(["sources", "surfaceResources"])

  it("stops when the step only calls fire-and-forget tools alongside a text answer", () => {
    expect(
      policy.shouldStop([step({ text: "You get 25 days of paid leave.", toolNames: ["sources"] })]),
    ).toBe(true)
  })

  it("stops when several fire-and-forget tools are called in the same step", () => {
    expect(
      policy.shouldStop([
        step({ text: "Here is what I found.", toolNames: ["sources", "surfaceResources"] }),
      ]),
    ).toBe(true)
  })

  it("stops when the text was produced in an earlier step", () => {
    expect(
      policy.shouldStop([
        step({ text: "Answer given earlier." }),
        step({ toolNames: ["sources"] }),
      ]),
    ).toBe(true)
  })

  it("goes on when there is no answer yet", () => {
    expect(policy.shouldStop([step({ toolNames: ["sources"] })])).toBe(false)
  })

  it("ignores whitespace-only text when looking for an answer", () => {
    expect(policy.shouldStop([step({ text: "  \n", toolNames: ["sources"] })])).toBe(false)
  })

  it("goes on when the step also calls a round-trip tool", () => {
    expect(
      policy.shouldStop([
        step({ text: "Looking it up.", toolNames: ["sources", "lookup_knowledge_base"] }),
      ]),
    ).toBe(false)
  })

  it("goes on when the step only calls round-trip tools", () => {
    expect(
      policy.shouldStop([step({ text: "Looking it up.", toolNames: ["lookup_knowledge_base"] })]),
    ).toBe(false)
  })

  it("goes on when the step calls no tool, or when there is no step", () => {
    expect(policy.shouldStop([step({ text: "Plain answer." })])).toBe(false)
    expect(policy.shouldStop([])).toBe(false)
  })
})

describe("TerminalToolRan", () => {
  const policy = new TerminalToolRan(["take_over_form"])

  it("goes on while no terminal tool ran", () => {
    expect(
      policy.shouldStop([step({ toolNames: ["lookup_knowledge_base"] }), step({ text: "Hi" })]),
    ).toBe(false)
  })

  it("stops on the hand-over step when it already carries the closing sentence", () => {
    expect(
      policy.shouldStop([step({ text: "I hand you over.", toolNames: ["take_over_form"] })]),
    ).toBe(true)
  })

  it("allows one more generation for the sentence, then stops", () => {
    const handOver = step({ toolNames: ["take_over_form"] })
    expect(policy.shouldStop([handOver])).toBe(false)
    expect(policy.shouldStop([handOver, step({ text: "I hand you over." })])).toBe(true)
  })

  it("stops after the extra generation even when the model called other tools instead", () => {
    expect(
      policy.shouldStop([
        step({ toolNames: ["take_over_form"] }),
        step({ toolNames: ["take_over_other"] }),
      ]),
    ).toBe(true)
  })
})

describe("AnyOf", () => {
  it("stops as soon as one of its policies does", () => {
    expect(new AnyOf(never, always).shouldStop([step()])).toBe(true)
    expect(new AnyOf(never, never).shouldStop([step()])).toBe(false)
    expect(new AnyOf().shouldStop([step()])).toBe(false)
  })
})

function toolNamed(name: string, role: ToolRole) {
  return defineTool({
    name,
    role,
    description: name,
    inputSchema: z.object({}),
    execute: async () => ({}),
  })
}

describe("stopPolicyFor", () => {
  const roundTrip = step({ toolNames: ["lookup_knowledge_base"] })

  it("keeps the 20 steps safety net without fire-and-forget nor terminal tools", () => {
    const policy = stopPolicyFor(new ToolBox())
    expect(policy.shouldStop(Array(19).fill(roundTrip))).toBe(false)
    expect(policy.shouldStop(Array(20).fill(roundTrip))).toBe(true)
  })

  it("adds the rules of the fire-and-forget and terminal tools", () => {
    const policy = stopPolicyFor(
      new ToolBox([
        toolNamed("sources", "fireAndForget"),
        toolNamed("take_over_form", "terminal"),
        toolNamed("lookup_knowledge_base", "roundTrip"),
      ]),
    )
    expect(policy.shouldStop([step({ text: "Hi", toolNames: ["sources"] })])).toBe(true)
    expect(
      policy.shouldStop([step({ text: "I hand you over.", toolNames: ["take_over_form"] })]),
    ).toBe(true)
    expect(policy.shouldStop([step({ text: "Hi", toolNames: ["lookup_knowledge_base"] })])).toBe(
      false,
    )
  })
})
