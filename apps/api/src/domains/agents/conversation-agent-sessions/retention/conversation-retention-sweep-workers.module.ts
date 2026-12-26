import { BullModule } from "@nestjs/bullmq"
import { Module } from "@nestjs/common"
import { TypeOrmModule } from "@nestjs/typeorm"
import { ALL_ENTITIES } from "@/common/all-entities"
import { AgentMemoriesStoreModule } from "@/domains/agents/memories/agent-memories-store.module"
import { PdfPagesModule } from "@/domains/documents/pdf-pages/pdf-pages.module"
import { StorageModule } from "@/domains/documents/storage/storage.module"
import { ConversationFormsModule } from "../../shared/conversation-forms/conversation-forms.module"
import { ConversationAgentSessionPurgeService } from "./conversation-agent-session-purge.service"
import { CONVERSATION_RETENTION_SWEEP_QUEUE_NAME } from "./conversation-retention.constants"
import { ConversationRetentionSweepService } from "./conversation-retention-sweep.service"
import { ConversationRetentionSweepWorker } from "./conversation-retention-sweep.worker"
import { ConversationRetentionSweepSchedulerService } from "./conversation-retention-sweep-scheduler.service"
import { CountersOnlySessionRepository } from "./counters-only-session.repository"
import { CountersOnlySweepService } from "./counters-only-sweep.service"

@Module({
  imports: [
    BullModule.registerQueue({
      name: CONVERSATION_RETENTION_SWEEP_QUEUE_NAME,
    }),
    TypeOrmModule.forFeature(ALL_ENTITIES),
    StorageModule,
    PdfPagesModule,
    ConversationFormsModule,
    AgentMemoriesStoreModule,
  ],
  providers: [
    ConversationRetentionSweepWorker,
    ConversationRetentionSweepService,
    ConversationRetentionSweepSchedulerService,
    ConversationAgentSessionPurgeService,
    CountersOnlySessionRepository,
    CountersOnlySweepService,
  ],
})
export class ConversationRetentionSweepWorkersModule {}
