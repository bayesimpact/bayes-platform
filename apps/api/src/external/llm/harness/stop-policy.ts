import type { ToolBox } from "./tool-box"

/** What a step of the turn did, as the stop policy sees it. */
export type CompletedStep = {
  text: string
  /** The names of the tools the step called, one per call. */
  toolNames: readonly string[]
}

/**
 * Decides whether the turn ends after a step that called tools. A step that
 * calls no tool always ends the turn: the policy is not asked.
 */
export interface StopPolicy {
  shouldStop(steps: readonly CompletedStep[]): boolean
}

const hasText = (step: CompletedStep): boolean => step.text.trim().length > 0

/** Ends the turn after a number of steps, so a model that keeps calling tools cannot loop. */
export class MaxSteps implements StopPolicy {
  constructor(private readonly maxSteps: number) {}

  shouldStop(steps: readonly CompletedStep[]): boolean {
    return steps.length >= this.maxSteps
  }
}

/**
 * Ends the turn once the last step only called fire-and-forget tools: another
 * generation would only produce an empty follow-up. The turn goes on when the
 * step also called a round-trip tool, and when there is no answer yet, so the
 * user is never left without one.
 */
export class FireAndForgetOnly implements StopPolicy {
  private readonly fireAndForgetToolNames: ReadonlySet<string>

  constructor(fireAndForgetToolNames: readonly string[]) {
    this.fireAndForgetToolNames = new Set(fireAndForgetToolNames)
  }

  shouldStop(steps: readonly CompletedStep[]): boolean {
    const lastStep = steps.at(-1)
    if (!lastStep || lastStep.toolNames.length === 0) return false
    const onlyFireAndForget = lastStep.toolNames.every((toolName) =>
      this.fireAndForgetToolNames.has(toolName),
    )
    return onlyFireAndForget && steps.some(hasText)
  }
}

/**
 * Ends the turn once a terminal tool ran (a hand-over). When the step that
 * called it carries no text, one more generation is allowed for the closing
 * sentence, then the turn ends whatever the model does. Without it, a model
 * that goes on after a hand-over calls other tools (a second hand-over that
 * overrides the first) or talks in the place of the next agent.
 */
export class TerminalToolRan implements StopPolicy {
  private readonly terminalToolNames: ReadonlySet<string>

  constructor(terminalToolNames: readonly string[]) {
    this.terminalToolNames = new Set(terminalToolNames)
  }

  shouldStop(steps: readonly CompletedStep[]): boolean {
    const terminalStepIndex = steps.findIndex((step) =>
      step.toolNames.some((toolName) => this.terminalToolNames.has(toolName)),
    )
    if (terminalStepIndex === -1) return false
    const lastStep = steps.at(-1)
    if (!lastStep) return false
    if (hasText(lastStep)) return true
    return steps.length > terminalStepIndex + 1
  }
}

/** Ends the turn as soon as one of its policies does. */
export class AnyOf implements StopPolicy {
  private readonly policies: readonly StopPolicy[]

  constructor(...policies: StopPolicy[]) {
    this.policies = policies
  }

  shouldStop(steps: readonly CompletedStep[]): boolean {
    return this.policies.some((policy) => policy.shouldStop(steps))
  }
}

/** The most steps of a turn. */
export const MAX_TURN_STEPS = 20

/**
 * The stop policy of a turn: at most {@link MAX_TURN_STEPS} steps, plus the
 * rules of its fire-and-forget and terminal tools when it has some.
 */
export function stopPolicyFor(toolBox: ToolBox): StopPolicy {
  const fireAndForgetToolNames = toolBox.namesWithRole("fireAndForget")
  const terminalToolNames = toolBox.namesWithRole("terminal")
  const policies: StopPolicy[] = [new MaxSteps(MAX_TURN_STEPS)]
  if (fireAndForgetToolNames.length > 0)
    policies.push(new FireAndForgetOnly(fireAndForgetToolNames))
  if (terminalToolNames.length > 0) policies.push(new TerminalToolRan(terminalToolNames))
  return new AnyOf(...policies)
}
