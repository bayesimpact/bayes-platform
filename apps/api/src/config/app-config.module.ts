import { type DynamicModule, Global, Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { AppConfig } from "./app-config"

/**
 * Provides `AppConfig`. The root module (app, workers, test setups) imports `forRoot()`,
 * which also loads `.env`. A module that must stand alone imports `AppConfigModule`.
 */
@Global()
@Module({
  imports: [ConfigModule],
  providers: [AppConfig],
  exports: [AppConfig],
})
// biome-ignore lint/complexity/noStaticOnlyClass: a Nest module class carries its forRoot
export class AppConfigModule {
  static forRoot(): DynamicModule {
    return {
      module: AppConfigModule,
      global: true,
      imports: [ConfigModule.forRoot({ isGlobal: true })],
    }
  }
}
