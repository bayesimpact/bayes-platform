import type { TurnEvent } from "./turn-event"

/**
 * Drops a text block a model repeats after a tool result.
 *
 * Observed with Gemma: the model writes its message and calls a tool in the
 * same step (a hand-over, a conclusion, a form write), then, once the tool
 * result comes back, writes the very same message again in the next step.
 * Both steps stream to the user and are stored as one reply, so the user
 * reads it twice, word for word.
 *
 * Text of a step is held back while it matches the beginning of the previous
 * step's text; it is released as soon as it diverges, and dropped when the
 * step ends while still matching (an identical repeat, or a truncated one).
 * Only an exact repeat is dropped: a step that starts like the previous one
 * and then says something new is streamed whole, a little later.
 *
 * One filter per turn.
 */
export class RepeatedStepTextFilter {
  private previousStepText = ""
  private currentStepText = ""
  private held = ""
  private holding = false
  private readonly droppedBlocks: string[] = []

  /** Text to emit for this event: nothing for events without text, or while holding. */
  feed(event: TurnEvent): string {
    switch (event.type) {
      case "step-start":
        return this.startStep()
      case "step-end":
        return this.endStep()
      case "text":
        return this.text(event.text)
      default:
        return ""
    }
  }

  startStep(): string {
    this.currentStepText = ""
    this.held = ""
    this.holding = this.previousStepText.length > 0
    return ""
  }

  text(text: string): string {
    this.currentStepText += text
    if (!this.holding) return text
    this.held += text
    if (this.previousStepText.startsWith(this.held)) return ""
    this.holding = false
    const release = this.held
    this.held = ""
    return release
  }

  /** Text still held when the step ends: empty when it was a repeat. */
  endStep(): string {
    let emitted = ""
    if (this.holding && this.held.length > 0) {
      if (this.previousStepText.startsWith(this.held)) this.droppedBlocks.push(this.held)
      else emitted = this.held
    }
    if (this.currentStepText.length > 0) this.previousStepText = this.currentStepText
    this.currentStepText = ""
    this.held = ""
    this.holding = false
    return emitted
  }

  /** Text still held at the end of the turn, for a turn that ends without a step end. */
  flush(): string {
    return this.endStep()
  }

  /** The repeated blocks dropped so far, for logging. */
  dropped(): string[] {
    return [...this.droppedBlocks]
  }
}
