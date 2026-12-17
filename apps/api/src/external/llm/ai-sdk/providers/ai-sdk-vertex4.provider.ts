import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import { type GeminiModel, GeminiProfile } from "@/external/llm/ai-sdk/providers/gemini.profile"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"
import {
  VERTEX_LOCATION_RESOLVER,
  type VertexLocationResolver,
} from "@/external/llm/workspace-models/vertex-location"

export const VERTEX4_MODELS: Record<AgentModelOf<AgentProvider.Vertex4>, GeminiModel> = {
  [AgentModel.Gemini4Argon]: {
    canSetTemperature: false,
    defaultLevel: "medium",
    levels: ["low", "medium", "high"],
    infos: {},
  },
  [AgentModel.Gemini4Carbon]: {
    canSetTemperature: false,
    defaultLevel: "low",
    levels: ["low", "medium"], //see later if better perf to add "high" (high is actually available but very slow : > 120s)
    infos: { servedOutsideEu: true },
  },
  [AgentModel.Gemini4Hydrogen]: {
    canSetTemperature: false,
    defaultLevel: "medium",
    levels: ["low", "medium", "high"],
    infos: {},
  },
}

/** Gemini 4 on Vertex AI. */
@Injectable()
export class AISDKVertex4Provider extends HarnessLlmProvider<AgentProvider.Vertex4> {
  constructor(
    @Optional()
    @Inject(VERTEX_LOCATION_RESOLVER)
    vertexLocationResolver?: VertexLocationResolver,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(
      new GeminiProfile(AgentProvider.Vertex4, VERTEX4_MODELS, vertexLocationResolver),
      llmUsageMeter,
    )
  }
}
