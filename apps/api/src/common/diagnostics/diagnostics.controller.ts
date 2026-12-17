import { Controller, Get, NotFoundException, Param } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AppConfig } from "@/config/app-config"

@Controller("diagnostics")
export class DiagnosticsController {
  constructor(private readonly appConfig: AppConfig) {}

  @Get(":secret/test-error")
  testError(@Param("secret") secret: string): never {
    const expectedSecret = this.appConfig.getRawString("DIAGNOSTICS_SECRET")
    if (!expectedSecret || secret !== expectedSecret) throw new NotFoundException()
    throw new Error("Diagnostics test error — verifying error reporting pipeline")
  }
}
