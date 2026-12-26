import { COUNTERS_ONLY_IDLE_MINUTES } from "@bayes-platform/api-contracts"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { TransactionService } from "@/common/transaction/transaction.service"
import type { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import { agentMessageFactory } from "@/domains/agents/shared/agent-session-messages/agent-messages.factory"
import { ConversationFormsService } from "@/domains/agents/shared/conversation-forms/conversation-forms.service"
import type { PdfPagesService } from "@/domains/documents/pdf-pages/pdf-pages.service"
import type { IFileStorage } from "@/domains/documents/storage/file-storage.interface"
import type { PublicAgentSession } from "@/domains/public-chat/public-agent-sessions/public-agent-session.entity"
import { createEmbedConfigWithSession } from "@/domains/public-chat/public-chat.factory"
import { ConversationAgentSessionPurgeService } from "./conversation-agent-session-purge.service"
import { CountersOnlySessionRepository } from "./counters-only-session.repository"
import { CountersOnlySweepService } from "./counters-only-sweep.service"

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60 * 1000)

describe("CountersOnlySweepService", () => {
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories
  let purgeService: ConversationAgentSessionPurgeService
  let service: CountersOnlySweepService

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({})
    repositories = setup.getAllRepositories()
    purgeService = new ConversationAgentSessionPurgeService(
      setup.dataSource,
      {
        deleteFile: async () => {},
        buildStorageRelativePath: () => "reply.mp3",
      } as unknown as IFileStorage,
      { deleteRenderedPages: async () => {} } as unknown as PdfPagesService,
      new ConversationFormsService(repositories.conversationFormRepository),
    )
    service = new CountersOnlySweepService(
      new CountersOnlySessionRepository(setup.module.get(TransactionService)),
      purgeService,
    )
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  afterEach(() => jest.restoreAllMocks())

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  const createConversation = async (
    updates: Pick<PublicAgentSession, "countersOnly" | "lastActivityAt">,
  ) => {
    const context = await createEmbedConfigWithSession(repositories)
    const { organization, project, agentSettings, session } = context
    await repositories.publicAgentSessionRepository.update(session.id, {
      title: "Sample title",
      ...updates,
    })
    await repositories.agentMessageRepository.save(
      agentMessageFactory
        .user()
        .transient({
          organization,
          project,
          session: session as unknown as ConversationAgentSession,
          agentSettings,
        })
        .build({ content: "A question with personal data" }),
    )
    return context
  }

  const read = async (sessionId: string) => ({
    session: await repositories.publicAgentSessionRepository.findOneByOrFail({ id: sessionId }),
    messages: await repositories.agentMessageRepository.findBy({ sessionId }),
  })

  it("erases the text of an idle counters-only conversation, and keeps what is counted", async () => {
    const { session } = await createConversation({
      countersOnly: true,
      lastActivityAt: minutesAgo(COUNTERS_ONLY_IDLE_MINUTES + 1),
    })

    expect(await service.eraseIdleConversations()).toEqual({ erasedCount: 1, failedCount: 0 })

    const erased = await read(session.id)
    expect(erased.session.title).toBeNull()
    expect(erased.session.purgedAt).not.toBeNull()
    expect(erased.messages.map(({ role, content }) => ({ role, content }))).toEqual([
      { role: "user", content: "" },
    ])
  })

  it("leaves a conversation in progress, and a conversation the workspace keeps", async () => {
    const inProgress = await createConversation({
      countersOnly: true,
      lastActivityAt: minutesAgo(COUNTERS_ONLY_IDLE_MINUTES - 1),
    })
    const kept = await createConversation({
      countersOnly: false,
      lastActivityAt: minutesAgo(COUNTERS_ONLY_IDLE_MINUTES * 10),
    })

    expect(await service.eraseIdleConversations()).toEqual({ erasedCount: 0, failedCount: 0 })

    for (const { session } of [inProgress, kept]) {
      const untouched = await read(session.id)
      expect(untouched.session.purgedAt).toBeNull()
      expect(untouched.messages[0]?.content).toBe("A question with personal data")
    }
  })

  it("leaves a conversation that got a message after it was selected", async () => {
    const { session } = await createConversation({
      countersOnly: true,
      lastActivityAt: new Date(),
    })

    const { purged } = await purgeService.purgePublicSessionContent(session.id, {
      idleSince: minutesAgo(COUNTERS_ONLY_IDLE_MINUTES),
    })

    expect(purged).toBe(false)
    expect((await read(session.id)).messages[0]?.content).toBe("A question with personal data")
  })

  it("goes on after a failure, and tries that conversation again on the next run", async () => {
    const lastActivityAt = minutesAgo(COUNTERS_ONLY_IDLE_MINUTES + 1)
    await createConversation({ countersOnly: true, lastActivityAt })
    await createConversation({ countersOnly: true, lastActivityAt })
    jest
      .spyOn(purgeService, "purgePublicSessionContent")
      .mockRejectedValueOnce(new Error("connection lost"))

    expect(await service.eraseIdleConversations()).toEqual({ erasedCount: 1, failedCount: 1 })
    expect(await service.eraseIdleConversations()).toEqual({ erasedCount: 1, failedCount: 0 })
  })
})
