import { Module } from "@nestjs/common"
import { AgentSettingsModule } from "@/domains/agents/settings/agent-settings.module"
import { StorageModule } from "@/domains/documents/storage/storage.module"
import { SpeechModule } from "@/external/speech/speech.module"
import { AgentMessageRepository } from "../agent-session-messages/agent-message.repository"
import { AgentVoiceService } from "./agent-voice.service"
import { DictationService } from "./dictation.service"
import { ReplySpeechService } from "./reply-speech.service"

/** The voice of the chat: the dictation of a message and the reading aloud of a reply. */
@Module({
  imports: [StorageModule, SpeechModule, AgentSettingsModule],
  providers: [AgentMessageRepository, AgentVoiceService, DictationService, ReplySpeechService],
  exports: [AgentVoiceService, DictationService, ReplySpeechService],
})
export class SpeechChatModule {}
