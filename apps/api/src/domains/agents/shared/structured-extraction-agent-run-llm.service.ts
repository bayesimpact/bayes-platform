import { Inject, Injectable, UnprocessableEntityException } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import { v4 } from "uuid"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { LLMCallContext, LLMChatMessage } from "@/common/interfaces/llm-provider.interface"
import { todaysDatePromptLine } from "@/common/utils/todays-date-prompt-line"
import { LlmServiceBase } from "@/external/llm"
import { LLM_PROVIDERS, type LlmProviders } from "@/external/llm/llm.module"
import { telemetryAdditionalMetadata } from "@/external/llm/telemetry"
import type { AgentWithSettingsRunJobPayload } from "./agent-with-settings-run.types"

/**
 * The subset of a CSV column mapping needed to build the agent input text.
 * Structurally satisfied by both the Studio CSV extraction column schema and
 * the evaluation extraction dataset schema mapping.
 */
export type StructuredExtractionInputColumn = {
  id: string
  finalName: string
  role: string
  index: number
}

/**
 * Runs a structured-output extraction agent on one CSV row.
 *
 * Single source of truth shared by Studio CSV extraction runs and extraction
 * evaluation runs, so the evaluated agent receives the exact same system
 * prompt, input format and provider call as the Studio one.
 */
@Injectable()
export class StructuredExtractionAgentRunLlmService extends LlmServiceBase {
  constructor(
    configService: ConfigService,
    @Inject(LLM_PROVIDERS)
    llmProviders: LlmProviders,
  ) {
    super(configService, llmProviders)
  }

  /**
   * Serializes a row's input columns to the text prompt sent to the agent,
   * ordered by the original column position.
   */
  buildInputText({
    rowData,
    columnSchema,
  }: {
    rowData: Record<string, unknown>
    columnSchema: Record<string, StructuredExtractionInputColumn>
  }): string {
    const inputColumns = Object.values(columnSchema)
      .filter((column) => column.role === "input")
      .sort((columnA, columnB) => columnA.index - columnB.index)

    const lines: string[] = []
    for (const column of inputColumns) {
      const value = rowData[column.id]
      lines.push(`${column.finalName}: ${value ?? ""}`)
    }
    return lines.join("\n")
  }

  async invokeAgent({
    agentWithSettings,
    inputText,
    connectScope,
    runTag,
  }: {
    agentWithSettings: AgentWithSettingsRunJobPayload
    inputText: string
    connectScope: RequiredConnectScope
    runTag: string
  }): Promise<{ output: Record<string, unknown>; traceId: string }> {
    if (!agentWithSettings.settings.outputJsonSchema) {
      throw new UnprocessableEntityException(
        "Agent must have an outputJsonSchema for extraction runs",
      )
    }

    const traceId = v4()
    const llmMessage: LLMChatMessage = {
      role: "user",
      content: [{ type: "text", text: inputText }],
    }

    const systemPrompt = `${agentWithSettings.settings.instructions}\n\n${todaysDatePromptLine()}`

    const llmConfig = this.buildLLMConfig({
      systemPrompt,
      model: agentWithSettings.settings.model,
      modelOptions: agentWithSettings.settings.providerOptions,
      priorityCallsEnabled: agentWithSettings.settings.priorityCallsEnabled,
      llmFeatures: agentWithSettings.llmFeatures,
      isWorkerCall: true,
    })

    const callContext: LLMCallContext = {
      traceId,
      agentSessionId: traceId,
      currentTurn: 1,
      organizationId: connectScope.organizationId,
      agentId: agentWithSettings.settings.id,
      revision: agentWithSettings.settings.revision,
      projectId: connectScope.projectId,
    }
    const additionalMetadata = telemetryAdditionalMetadata({
      agent: agentWithSettings.settings,
      agentSettings: agentWithSettings.settings,
      runTag,
    })

    const output = await this.getProviderForModel(
      agentWithSettings.settings.model,
    ).generateStructuredOutput({
      message: llmMessage,
      schema: agentWithSettings.settings.outputJsonSchema,
      config: llmConfig,
      callContext: callContext,
      additionalMetadata,
    })

    return { output, traceId }
  }
}
