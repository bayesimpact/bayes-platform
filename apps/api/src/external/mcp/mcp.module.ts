import { Module } from "@nestjs/common"
import { ConfirmedActionService } from "./confirmed-action.service"
import { McpClientService } from "./mcp-client.service"

@Module({
  providers: [McpClientService, ConfirmedActionService],
  exports: [McpClientService, ConfirmedActionService],
})
export class McpModule {}
