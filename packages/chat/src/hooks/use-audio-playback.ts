import { useEffect, useState } from "react"

/** The audio playing in the page: a reply that starts stops the one before. */
let playingAudio: HTMLAudioElement | null = null

/** Plays an audio from where it stopped, after it stops any other the page plays. */
async function playAlone(audio: HTMLAudioElement): Promise<void> {
  if (playingAudio !== null && playingAudio !== audio) playingAudio.pause()
  playingAudio = audio
  await audio.play()
}

/**
 * The audio of one reply, played by the browser: it plays, pauses and resumes where it stopped,
 * and one reply plays at a time. The audio runs outside React, which an effect stops when the
 * reply leaves.
 */
export function useAudioPlayback() {
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)

  // The audio is the browser's, outside React: a reply that leaves the page goes quiet.
  useEffect(() => {
    if (audio === null) return
    return () => {
      audio.pause()
      if (playingAudio === audio) playingAudio = null
    }
  }, [audio])

  /** Plays the audio at a URL, from its start. Rejects when the browser refuses to play it. */
  const play = (url: string) => {
    const loaded = new Audio(url)
    loaded.addEventListener("play", () => setIsPlaying(true))
    loaded.addEventListener("pause", () => setIsPlaying(false))
    loaded.addEventListener("ended", () => setIsPlaying(false))
    setAudio(loaded)
    return playAlone(loaded)
  }

  /** Resumes the audio where it stopped. Rejects when the browser refuses to play it. */
  const resume = () => (audio === null ? Promise.resolve() : playAlone(audio))

  const pause = () => audio?.pause()

  return { isPlaying, hasAudio: audio !== null, play, resume, pause }
}
