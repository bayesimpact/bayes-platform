import { OpenAiCompatibleTextToSpeech } from "./openai-compatible-speech"

describe("OpenAiCompatibleTextToSpeech", () => {
  const audio = new Uint8Array([1, 2, 3])
  let fetchMock: jest.SpyInstance

  beforeEach(() => {
    fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(audio, { status: 200 }))
  })

  afterEach(() => fetchMock.mockRestore())

  const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body as string)

  it("asks for MP3 with the model, the voice and the key of the server", async () => {
    const speech = new OpenAiCompatibleTextToSpeech({
      url: "https://speech.example.org",
      apiKey: "secret",
      voice: "narrator",
      model: "speech-model",
    })

    const result = await speech.synthesize({ text: "Hello", language: "en" })

    expect(result).toEqual(audio)
    expect(fetchMock.mock.calls[0][0]).toBe("https://speech.example.org/v1/audio/speech")
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({ Authorization: "Bearer secret" })
    expect(sentBody()).toEqual({
      model: "speech-model",
      input: "Hello",
      response_format: "mp3",
      voice: "narrator",
    })
  })

  it("lets a server that reads the language hear it in each text", async () => {
    const speech = new OpenAiCompatibleTextToSpeech({
      url: "https://speech.example.org",
      apiKey: null,
      voice: null,
      model: "speech-model",
      autoLanguage: true,
    })

    await speech.synthesize({ text: "Bonjour", language: "fr" })

    expect(sentBody()).toEqual({
      model: "speech-model",
      input: "Bonjour",
      response_format: "mp3",
      language: "Auto",
    })
  })

  it("fails when the server answers an error", async () => {
    fetchMock.mockResolvedValue(new Response("busy", { status: 503 }))
    const speech = new OpenAiCompatibleTextToSpeech({
      url: "https://speech.example.org",
      apiKey: null,
      voice: null,
      model: "speech-model",
    })

    await expect(speech.synthesize({ text: "Hello", language: "en" })).rejects.toThrow("503")
  })
})
