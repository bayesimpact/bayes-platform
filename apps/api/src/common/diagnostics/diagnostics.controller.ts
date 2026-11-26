import { Controller, Get, NotFoundException, Param } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"

@Controller("diagnostics")
export class DiagnosticsController {
  constructor(private readonly configService: ConfigService) {}

  @Get(":secret/test-error")
  testError(@Param("secret") secret: string): never {
    const expectedSecret = this.configService.get<string>("DIAGNOSTICS_SECRET")
    if (!expectedSecret || secret !== expectedSecret) throw new NotFoundException()
    throw new Error("Diagnostics test error — verifying error reporting pipeline")
  }
}
