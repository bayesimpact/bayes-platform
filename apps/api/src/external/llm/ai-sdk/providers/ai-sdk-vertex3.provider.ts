import { AgentModel, type AgentModelOf, AgentProvider } from "@bayes-platform/api-contracts"
import { Inject, Injectable, Optional } from "@nestjs/common"
import { HarnessLlmProvider } from "@/external/llm/ai-sdk/harness-llm-provider"
import {
  GEMINI_THINKING_LEVELS,
  type GeminiModel,
  GeminiProfile,
} from "@/external/llm/ai-sdk/providers/gemini.profile"
import { LlmUsageMeter } from "@/external/llm/usage/llm-usage-meter"
import {
  VERTEX_LOCATION_RESOLVER,
  type VertexLocationResolver,
} from "@/external/llm/workspace-models/vertex-location"

/**
 * Gemini 3.x on Vertex AI. No model is served outside the EU since the
 * 2026-09-04 probe: every Gemini 3.x flash and flash-lite answers on "eu"
 * (3.6-flash was global-only at the 2026-07-30 probe). When a new model ships
 * global-only, set `servedOutsideEu` in its infos: the routing and the
 * "(non-EU)" label of the model pickers follow together.
 */
export const VERTEX3_MODELS: Record<AgentModelOf<AgentProvider.Vertex3>, GeminiModel> = {
  [AgentModel.Gemini31FlashLite]: {
    canSetTemperature: true,
    defaultLevel: "minimal",
    levels: [...GEMINI_THINKING_LEVELS],
    infos: {},
  },
  [AgentModel.Gemini35FlashLite]: {
    canSetTemperature: false,
    defaultLevel: "minimal",
    levels: [...GEMINI_THINKING_LEVELS],
    infos: {},
  },
  [AgentModel.Gemini35Flash]: {
    canSetTemperature: true,
    defaultLevel: "medium",
    levels: [...GEMINI_THINKING_LEVELS],
    infos: {},
  },
  // Retirement dates from the Vertex AI model versions page (2026-11-19).
  [AgentModel.Gemini36Flash]: {
    canSetTemperature: false,
    defaultLevel: "medium",
    levels: [...GEMINI_THINKING_LEVELS],
    infos: {
      deprecation: {
        deprecatedOn: "2026-11-19",
        recommendedReplacement: AgentModel.Gemini38Flash,
      },
    },
  },
  // Minimal was removed from 3.7 and up.
  [AgentModel.Gemini37Flash]: {
    canSetTemperature: false,
    defaultLevel: "medium",
    levels: ["low", "medium", "high"],
    infos: {
      deprecation: {
        deprecatedOn: "2027-01-28",
        recommendedReplacement: AgentModel.Gemini38Flash,
      },
    },
  },
  [AgentModel.Gemini38Flash]: {
    canSetTemperature: false,
    defaultLevel: "medium",
    levels: ["low", "medium", "high"],
    infos: {},
  },
}

/** Gemini 3.x on Vertex AI. */
@Injectable()
export class AISDKVertex3Provider extends HarnessLlmProvider<AgentProvider.Vertex3> {
  override getInternalCallModelOptions(model: AgentModel, purpose?: "title-and-suggestions") {
    if (purpose === "title-and-suggestions" && model === AgentModel.Gemini35Flash) {
      return {
        providerOptions: {
          vertex: { thinkingConfig: { thinkingLevel: "minimal", includeThoughts: true } },
        },
      }
    }
    return super.getInternalCallModelOptions(model, purpose)
  }

  constructor(
    @Optional()
    @Inject(VERTEX_LOCATION_RESOLVER)
    vertexLocationResolver?: VertexLocationResolver,
    @Optional() @Inject(LlmUsageMeter) llmUsageMeter?: LlmUsageMeter,
  ) {
    super(
      new GeminiProfile(AgentProvider.Vertex3, VERTEX3_MODELS, vertexLocationResolver),
      llmUsageMeter,
    )
  }
}
