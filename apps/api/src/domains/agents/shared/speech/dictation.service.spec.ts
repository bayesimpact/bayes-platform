import { randomUUID } from "node:crypto"
import { BadGatewayException, NotFoundException, ServiceUnavailableException } from "@nestjs/common"
import type { SpeechToText } from "@/external/speech/speech.ports"
import { DictationService } from "./dictation.service"
import { fakeAgentVoice, fakeSpeechToText, InMemoryFileStorage } from "./speech.test-fakes"

const RECORDING = new Uint8Array([1, 2, 3, 4])

describe("DictationService", () => {
  const connectScope = { organizationId: randomUUID(), projectId: randomUUID() }
  const dictator = { connectScope, agentId: randomUUID(), userId: randomUUID() }

  const setup = (speechToText: SpeechToText | null) => {
    const storage = new InMemoryFileStorage()
    const service = new DictationService(storage.asFileStorage(), fakeAgentVoice({ speechToText }))
    /** Presigns a recording and uploads it where the URL points, as the browser does. */
    const uploadRecording = async (mimeType = "audio/webm") => {
      const { speechDocumentId } = await service.presign({
        ...dictator,
        mimeType,
        size: RECORDING.length,
      })
      const signedPath = storage.signedUploads.at(-1)?.storagePath ?? ""
      storage.upload(signedPath, RECORDING)
      return { speechDocumentId, signedPath }
    }
    return { storage, service, uploadRecording }
  }

  it("signs the upload of the recording under the agent and the person", async () => {
    const { storage, uploadRecording } = setup(fakeSpeechToText({ text: "Hello" }).speechToText)

    const { speechDocumentId, signedPath } = await uploadRecording("audio/ogg")

    expect(signedPath).toBe(
      `${connectScope.organizationId}/${connectScope.projectId}/dictations/${dictator.agentId}/${dictator.userId}/${speechDocumentId}.ogg`,
    )
    expect(storage.signedUploads[0]).toMatchObject({
      mimeType: "audio/ogg",
      contentLength: RECORDING.length,
    })
  })

  it("gives the text of the recording, in the person's language, then deletes it", async () => {
    const { speechToText, calls } = fakeSpeechToText({ text: "Which plan suits a team of five?" })
    const { storage, service, uploadRecording } = setup(speechToText)
    const { speechDocumentId, signedPath } = await uploadRecording("audio/mp4")

    const text = await service.transcribe({ ...dictator, speechDocumentId, language: "fr-FR" })

    expect(text).toBe("Which plan suits a team of five?")
    expect(calls).toEqual([
      expect.objectContaining({
        audio: Buffer.from(RECORDING),
        mimeType: "audio/mp4",
        language: "fr",
      }),
    ])
    expect(storage.files.has(signedPath)).toBe(false)
  })

  it("lets the model hear the language when the caller gives none", async () => {
    const { speechToText, calls } = fakeSpeechToText({ text: "Bonjour" })
    const { service, uploadRecording } = setup(speechToText)
    const { speechDocumentId } = await uploadRecording()

    await service.transcribe({ ...dictator, speechDocumentId })

    expect(calls).toEqual([expect.objectContaining({ language: undefined })])
  })

  it("answers 404 for the recording of another person or another agent", async () => {
    const { service, uploadRecording } = setup(fakeSpeechToText({ text: "Hello" }).speechToText)
    const { speechDocumentId } = await uploadRecording()

    for (const other of [
      { ...dictator, userId: randomUUID() },
      { ...dictator, agentId: randomUUID() },
    ]) {
      await expect(
        service.transcribe({ ...other, speechDocumentId, language: "en" }),
      ).rejects.toBeInstanceOf(NotFoundException)
    }
  })

  it("answers 502 when the server fails, and still deletes the recording", async () => {
    const { speechToText } = fakeSpeechToText({ error: new Error("Server down") })
    const { storage, service, uploadRecording } = setup(speechToText)
    const { speechDocumentId, signedPath } = await uploadRecording()

    await expect(
      service.transcribe({ ...dictator, speechDocumentId, language: "en" }),
    ).rejects.toBeInstanceOf(BadGatewayException)
    expect(storage.files.has(signedPath)).toBe(false)
  })

  it("answers 503 when the agent takes no dictation", async () => {
    const { service } = setup(null)

    await expect(
      service.presign({ ...dictator, mimeType: "audio/webm", size: 10 }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})
