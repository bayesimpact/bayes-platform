import { vi } from "vitest"

/**
 * Gives the tests' browser a microphone, which it lacks: the message box shows its button only
 * where the browser can record. It records nothing. The returned function takes it away again.
 */
export function stubMicrophone(): () => void {
  vi.stubGlobal("MediaRecorder", class {})
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [] }) },
  })
  return () => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, "mediaDevices")
  }
}
