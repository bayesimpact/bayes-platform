// The audio a story plays as the spoken version of a reply: a few soft notes, made in the
// browser, so the stories carry no sound file.

/** How many samples a second the sample audio holds. */
const SAMPLE_RATE = 16_000

/** The notes of the sample, in hertz, each played twice: six seconds in all. */
const NOTES = [440, 494, 523, 587, 659, 587, 523, 494].flatMap((frequency) => [
  frequency,
  frequency,
])

/** One note's length, in seconds. */
const NOTE_SECONDS = 0.375

/** A WAV file of 16-bit mono samples. */
function wavOf(samples: Int16Array<ArrayBuffer>): Blob {
  const header = new DataView(new ArrayBuffer(44))
  const writeText = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      header.setUint8(offset + index, text.charCodeAt(index))
    }
  }
  writeText(0, "RIFF")
  header.setUint32(4, 36 + samples.byteLength, true)
  writeText(8, "WAVE")
  writeText(12, "fmt ")
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, SAMPLE_RATE, true)
  header.setUint32(28, SAMPLE_RATE * 2, true)
  header.setUint16(32, 2, true)
  header.setUint16(34, 16, true)
  writeText(36, "data")
  header.setUint32(40, samples.byteLength, true)
  return new Blob([header, samples], { type: "audio/wav" })
}

let sampleSpeechUrl: string | null = null

/** The URL of the sample audio, made once per page. */
export function sampleSpeechUrlOf(): string {
  if (sampleSpeechUrl !== null) return sampleSpeechUrl
  const noteLength = Math.round(SAMPLE_RATE * NOTE_SECONDS)
  const samples = new Int16Array(noteLength * NOTES.length)
  NOTES.forEach((frequency, noteIndex) => {
    for (let sampleIndex = 0; sampleIndex < noteLength; sampleIndex += 1) {
      const time = sampleIndex / SAMPLE_RATE
      // Each note fades in and out, so the notes do not click.
      const envelope = Math.sin((Math.PI * sampleIndex) / noteLength)
      const value = Math.sin(2 * Math.PI * frequency * time) * envelope * 0.25
      samples[noteIndex * noteLength + sampleIndex] = Math.round(value * 32_767)
    }
  })
  sampleSpeechUrl = URL.createObjectURL(wavOf(samples))
  return sampleSpeechUrl
}
