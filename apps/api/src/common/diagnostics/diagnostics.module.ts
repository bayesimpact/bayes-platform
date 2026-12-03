import { Module } from "@nestjs/common"
import { AppConfigModule } from "@/config/app-config.module"
import { DiagnosticsController } from "./diagnostics.controller"

@Module({
  imports: [AppConfigModule],
  controllers: [DiagnosticsController],
})
export class DiagnosticsModule {}
