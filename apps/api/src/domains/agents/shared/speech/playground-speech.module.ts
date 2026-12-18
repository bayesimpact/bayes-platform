import { Module } from "@nestjs/common"
import { ResourceContextModule } from "@/common/context/resource-context.module"
import { AuthModule } from "@/domains/auth/auth.module"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { UsersModule } from "@/domains/users/users.module"
import { PlaygroundSpeechController } from "./playground-speech.controller"
import { SpeechChatModule } from "./speech-chat.module"

/**
 * The voice of the Studio's playground conversations. A module of its own: the conversation
 * sessions' module is part of a cycle the settings' module would close again.
 */
@Module({
  imports: [AuthModule, UsersModule, RbacModule, ResourceContextModule, SpeechChatModule],
  controllers: [PlaygroundSpeechController],
})
export class PlaygroundSpeechModule {}
