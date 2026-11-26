import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DiagnosticsController } from "./diagnostics.controller"

@Module({
  imports: [ConfigModule],
  controllers: [DiagnosticsController],
})
export class DiagnosticsModule {}
