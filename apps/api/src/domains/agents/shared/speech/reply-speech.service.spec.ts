import { randomUUID } from "node:crypto"
import { BadGatewayException, NotFoundException, ServiceUnavailableException } from "@nestjs/common"
import type { TextToSpeech } from "@/external/speech/speech.ports"
import type { AgentMessage } from "../agent-session-messages/agent-message.entity"
import type { AgentMessageRepository } from "../agent-session-messages/agent-message.repository"
import { ReplySpeechService } from "./reply-speech.service"
import { fakeAgentVoice, fakeTextToSpeech, InMemoryFileStorage } from "./speech.test-fakes"

const AUDIO = new Uint8Array([9, 8, 7])

describe("ReplySpeechService", () => {
  const connectScope = { organizationId: randomUUID(), projectId: randomUUID() }
  const userId = randomUUID()
  const agentId = randomUUID()
  const agentSessionId = randomUUID()
  const agentMessageId = randomUUID()
  const audioPath = `${connectScope.organizationId}/${connectScope.projectId}/reply-speech/${agentMessageId}.mp3`

  const replyOf = (overrides: Partial<AgentMessage> = {}, sessionUserId = userId) =>
    ({
      id: agentMessageId,
      sessionId: agentSessionId,
      role: "assistant",
      status: "completed",
      content: "The **Team** plan suits five people.",
      conversationAgentSession: { userId: sessionUserId },
      ...overrides,
    }) as AgentMessage

  const setup = (textToSpeech: TextToSpeech | null, message: AgentMessage | null = replyOf()) => {
    const storage = new InMemoryFileStorage()
    const agentMessageRepository = {
      findWithSession: async () => message,
    } as unknown as AgentMessageRepository
    const service = new ReplySpeechService(
      storage.asFileStorage(),
      agentMessageRepository,
      fakeAgentVoice({ textToSpeech }),
    )
    const getUrl = () =>
      service.getUrl({
        connectScope,
        agentId,
        userId,
        agentSessionId,
        agentMessageId,
        language: "fr-FR",
      })
    return { storage, getUrl }
  }

  it("reads the reply aloud once, keeps its audio, and signs its URL", async () => {
    const { textToSpeech, calls } = fakeTextToSpeech({ audio: AUDIO })
    const { storage, getUrl } = setup(textToSpeech)

    const firstUrl = await getUrl()
    const secondUrl = await getUrl()

    expect(firstUrl).toBe(`https://storage.example.com/read/${audioPath}`)
    expect(secondUrl).toBe(firstUrl)
    expect(calls).toEqual([{ text: "The Team plan suits five people.", language: "fr" }])
    expect(storage.files.get(audioPath)).toEqual(AUDIO)
  })

  it.each([
    ["no message", null],
    ["a message of the person", replyOf({ role: "user" })],
    ["a reply still streaming", replyOf({ status: "streaming" })],
    ["a reply of another conversation", replyOf({ sessionId: randomUUID() })],
    ["a reply of another person's conversation", replyOf({}, randomUUID())],
    ["a reply with no text", replyOf({ content: "```ts\nconst plan = 1\n```" })],
  ])("answers 404 for %s", async (_case, message) => {
    const { textToSpeech, calls } = fakeTextToSpeech({ audio: AUDIO })
    const { getUrl } = setup(textToSpeech, message)

    await expect(getUrl()).rejects.toBeInstanceOf(NotFoundException)
    expect(calls).toEqual([])
  })

  it("answers 502 when the server fails, and keeps no audio", async () => {
    const { textToSpeech } = fakeTextToSpeech({ error: new Error("Server down") })
    const { storage, getUrl } = setup(textToSpeech)

    await expect(getUrl()).rejects.toBeInstanceOf(BadGatewayException)
    expect(storage.files.size).toBe(0)
  })

  it("answers 503 when the agent reads no reply aloud", async () => {
    const { getUrl } = setup(null)

    await expect(getUrl()).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})
