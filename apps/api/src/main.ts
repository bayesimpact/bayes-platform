import "./external/llm/open-telemetry-init" // must be first — patches http/pg before they are imported
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Logger, ValidationPipe } from "@nestjs/common"
import { NestFactory } from "@nestjs/core"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS
import { NestExpressApplication } from "@nestjs/platform-express"
import { AppConfig } from "@/config/app-config"
import { AppModule } from "./app.module"
import { StackTraceLoggingExceptionFilter } from "./common/filters/stack-trace-logging-exception.filter"
import { registerGracefulShutdown } from "./common/lifecycle/graceful-shutdown"
import { getLogLevels, StructuredLogger } from "./common/logger/structured-logger"
import { enableDbListeners } from "./common/sse/postgres-status-stream.service"
import { registerWebApp } from "./common/web-app/web-app.middleware"
import { configureGlobalPrefix } from "./config/api-prefix"
import { buildCorsOptionsDelegate, parseFrontendUrls } from "./config/cors"
import { withOpenProtocolCors } from "./config/protocol-cors"
import { getApiShutdownTimeoutMs } from "./config/shutdown-timeouts.config"
import { StreamingLlmService } from "./domains/agents/shared/agent-session-messages/streaming/streaming-llm.service"
import { BuiltInMcpServersService } from "./domains/mcp-servers/built-in/built-in-mcp-servers.service"
import { AgentEmbedConfigsService } from "./domains/public-chat/agent-embed-configs/agent-embed-configs.service"
import {
  getAgentWidgetAppSettings,
  registerAgentWidgetApp,
} from "./domains/public-chat/widget-app/widget-app.middleware"

// Nest is not up yet: this AppConfig reads the environment, as the app's will.
const isProduction = AppConfig.fromEnvironment().getRawString("NODE_ENV") === "production"
const logger = new Logger("Bootstrap")

async function bootstrap() {
  enableDbListeners()
  const httpsOptions = loadHttpsCertificates()
  const logLevels = getLogLevels()
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: isProduction ? new StructuredLogger(logLevels) : logLevels,
    ...(httpsOptions && { httpsOptions }),
  })
  const appConfig = app.get(AppConfig)
  const frontendUrls = parseFrontendUrls(appConfig.getRawString("FRONTEND_URL"), isProduction)
  if (isProduction) {
    // Behind Cloud Run/reverse proxies, trust X-Forwarded-* so OIDC/cookies see HTTPS correctly.
    app.set("trust proxy", true)
  }
  // Private API under /api, public chat API at /public (see config/api-prefix).
  configureGlobalPrefix(app)
  // Chat widget served on its own host from this process in the app-runtime image (no-op
  // otherwise). Ahead of the web front, which would answer the widget's page with the Studio.
  registerAgentWidgetApp(app, getAgentWidgetAppSettings(), (embedToken) =>
    app.get(AgentEmbedConfigsService, { strict: false }).findByEmbedToken(embedToken),
  )
  // Web front served at / from this process in the app-runtime image (no-op otherwise).
  registerWebApp(app, appConfig)
  app.useBodyParser("json", { limit: "500kb" })
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  app.useGlobalFilters(new StackTraceLoggingExceptionFilter(app.getHttpAdapter()))
  // Two CORS policies, split by path — see buildCorsOptionsDelegate (#366),
  // plus the open OAuth and MCP protocol endpoints (withOpenProtocolCors).
  app.enableCors(withOpenProtocolCors(buildCorsOptionsDelegate(frontendUrls)))
  // Platform-provided MCP servers are rows in mcp_server, kept in sync with
  // the environment here rather than by a migration or a lifecycle hook (which
  // would also run in the workers and in tests).
  try {
    await app.get(BuiltInMcpServersService).syncFromEnvironment()
  } catch (error) {
    // The built-in servers are an optional add-on: failing to sync them must
    // not stop the API from serving every other route.
    logger.error(
      `Could not sync the built-in MCP servers: ${error instanceof Error ? error.message : String(error)}`,
      error instanceof Error ? error.stack : undefined,
    )
  }
  // Streams (SSE) hold the HTTP server open, so the wait for the requests in
  // flight is bounded: past the timeout the process exits and the clients
  // reconnect. The replies still being written are settled as aborted first,
  // so a reload shows them interrupted instead of a spinner.
  const streamingLlmService = app.get(StreamingLlmService, { strict: false })
  registerGracefulShutdown({
    close: () => app.close(),
    timeoutMs: getApiShutdownTimeoutMs(appConfig),
    context: "Bootstrap",
    workLabel: "the requests in flight",
    onTimeout: async () => {
      const aborted = await streamingLlmService.abortRepliesInFlight()
      logger.warn(`Settled ${aborted} streaming replies as aborted`)
    },
  })
  const port = appConfig.getInt("PORT", 3000)
  await app.listen(port)
}

/**
 * Loads HTTPS certificates from the .certs directory if they exist.
 * Returns undefined if certificates are not found (falls back to HTTP).
 */
function loadHttpsCertificates(): { key: Buffer; cert: Buffer } | undefined {
  try {
    const certsDir = join(__dirname, "..", ".certs")
    return {
      key: readFileSync(join(certsDir, "key.pem")),
      cert: readFileSync(join(certsDir, "cert.pem")),
    }
  } catch {
    return undefined
  }
}

void bootstrap()
