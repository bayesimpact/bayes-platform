// A microphone and a recorder of the stories' own: the dictation records with the browser's
// MediaRecorder, which a story replaces so it needs no real microphone. The fake records a few
// bytes of WebM once stopped, or the browser refuses the microphone.

/** What the fake microphone does when the box asks for it. */
export type FakeMicrophoneBehavior = "records" | "refused"

/** A recorder that gives a small WebM recording once stopped, as the browser's does. */
class FakeMediaRecorder extends EventTarget {
  state: RecordingState = "inactive"
  readonly mimeType = "audio/webm;codecs=opus"

  start() {
    this.state = "recording"
    this.dispatchEvent(new Event("start"))
  }

  stop() {
    if (this.state === "inactive") return
    this.state = "inactive"
    const data = new Blob([new Uint8Array(2048)], { type: this.mimeType })
    this.dispatchEvent(Object.assign(new Event("dataavailable"), { data }))
    this.dispatchEvent(new Event("stop"))
  }
}

/** A stream with one track, which the recorder stops once it is done. */
function fakeStream(): MediaStream {
  const track = { stop: () => {} }
  // Safe: the recorder of the stories reads only `getTracks` and each track's `stop`.
  return { getTracks: () => [track] } as unknown as MediaStream
}

/**
 * Gives the window a fake microphone and recorder, for a story's `beforeEach`: it returns what
 * puts the browser's own back once the story leaves.
 */
export function installFakeMicrophone(behavior: FakeMicrophoneBehavior = "records") {
  const originalRecorder = window.MediaRecorder
  const originalDevices = navigator.mediaDevices
  // Safe: the fake has every member of MediaRecorder the recorder hook calls.
  window.MediaRecorder = FakeMediaRecorder as unknown as typeof MediaRecorder
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async () => {
        if (behavior === "refused") throw new DOMException("Permission denied", "NotAllowedError")
        return fakeStream()
      },
    },
  })
  return () => {
    window.MediaRecorder = originalRecorder
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: originalDevices })
  }
}

/** Takes the browser's recorder away, for a story of a browser that cannot record. */
export function removeMicrophone() {
  const originalRecorder = window.MediaRecorder
  // Safe: the hook checks the recorder's type before it uses it, as an old browser has none.
  window.MediaRecorder = undefined as unknown as typeof MediaRecorder
  return () => {
    window.MediaRecorder = originalRecorder
  }
}
