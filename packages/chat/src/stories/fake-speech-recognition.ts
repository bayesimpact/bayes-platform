// A speech recognition of the stories' own, which the browser may not have: the dictation of the
// message box shows its microphone only where one exists. It hears a few words, one at a time, or
// is refused the microphone.

/** What the fake recognition does once started. */
export type FakeSpeechBehavior = "speaks" | "refused"

/** The words the fake recognition hears, as a person says them. */
const SPOKEN_WORDS = ["Which", "plan", "suits", "a", "team", "of", "five?"]

/** The pause between two words, in milliseconds. */
const WORD_INTERVAL_IN_MILLISECONDS = 400

/** A result event as the browser sends it, with only what the hook reads. */
function resultEvent(transcript: string, isFinal: boolean): Event {
  const event = new Event("result")
  const result = Object.assign([{ transcript, confidence: 1 }], { isFinal })
  return Object.assign(event, { resultIndex: 0, results: [result] })
}

/** An error event as the browser sends it. */
function errorEvent(error: string): Event {
  return Object.assign(new Event("error"), { error })
}

function fakeRecognitionOf(behavior: FakeSpeechBehavior) {
  return class FakeSpeechRecognition extends EventTarget {
    continuous = false
    interimResults = false
    lang = ""
    private timer: ReturnType<typeof setInterval> | null = null

    start() {
      if (behavior === "refused") {
        this.dispatchEvent(errorEvent("not-allowed"))
        this.dispatchEvent(new Event("end"))
        return
      }
      this.dispatchEvent(new Event("start"))
      let heard = 0
      this.timer = setInterval(() => {
        heard += 1
        const transcript = SPOKEN_WORDS.slice(0, heard).join(" ")
        this.dispatchEvent(resultEvent(transcript, false))
        if (heard >= SPOKEN_WORDS.length) this.stopTimer()
      }, WORD_INTERVAL_IN_MILLISECONDS)
    }

    stop() {
      this.stopTimer()
      this.dispatchEvent(new Event("end"))
    }

    private stopTimer() {
      if (this.timer !== null) clearInterval(this.timer)
      this.timer = null
    }
  }
}

/**
 * Gives the window a fake speech recognition, for a story's `beforeEach`: it returns what puts the
 * browser's own back once the story leaves.
 */
export function installFakeSpeechRecognition(behavior: FakeSpeechBehavior = "speaks") {
  const original = {
    SpeechRecognition: window.SpeechRecognition,
    webkitSpeechRecognition: window.webkitSpeechRecognition,
  }
  const Recognition = fakeRecognitionOf(behavior)
  // Safe: the fake has every member of SpeechRecognition the hook calls.
  window.SpeechRecognition = Recognition as unknown as new () => SpeechRecognition
  window.webkitSpeechRecognition = undefined
  return () => {
    window.SpeechRecognition = original.SpeechRecognition
    window.webkitSpeechRecognition = original.webkitSpeechRecognition
  }
}

/** Takes the browser's speech recognition away, for a story of a browser that has none. */
export function removeSpeechRecognition() {
  const original = {
    SpeechRecognition: window.SpeechRecognition,
    webkitSpeechRecognition: window.webkitSpeechRecognition,
  }
  window.SpeechRecognition = undefined
  window.webkitSpeechRecognition = undefined
  return () => {
    window.SpeechRecognition = original.SpeechRecognition
    window.webkitSpeechRecognition = original.webkitSpeechRecognition
  }
}
