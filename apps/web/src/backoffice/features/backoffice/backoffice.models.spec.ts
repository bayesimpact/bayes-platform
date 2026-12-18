import {
  AgentModel,
  AgentProvider,
  type BackofficeCustomModelDto,
  SpeechModel,
  SpeechTask,
  type TimeType,
} from "@bayes-platform/api-contracts"
import { describe, expect, it } from "vitest"
import { customModelFactory, customModelTypeFactory } from "./backoffice.factory"
import { filterCustomModels, toCustomModel, toProjectModels } from "./backoffice.models"

const customModelDto = (
  overrides: Partial<BackofficeCustomModelDto>,
): BackofficeCustomModelDto => ({
  id: "custom-model-1",
  name: "Sample model",
  baseModel: AgentModel.Gemma4_26B,
  provider: AgentProvider.Gemma,
  task: null,
  baseUrl: "https://server.example.org/v1",
  hasApiKey: false,
  servedModelName: null,
  agentCount: 0,
  createdAt: 0 as TimeType,
  ...overrides,
})

describe("toProjectModels", () => {
  it("keeps the speech models with the name and vendor the API sends", () => {
    const { speechModels } = toProjectModels({
      models: [],
      speechModels: [
        {
          model: SpeechModel.WhisperLargeV3Turbo,
          task: SpeechTask.Transcription,
          displayName: "Whisper Large v3 Turbo",
          vendor: "OpenAI",
          enabled: true,
          customized: true,
          hasPlatformServer: false,
        },
      ],
    })
    expect(speechModels).toEqual([
      {
        model: SpeechModel.WhisperLargeV3Turbo,
        name: "Whisper Large v3 Turbo",
        vendor: "OpenAI",
        task: SpeechTask.Transcription,
        enabled: true,
        customized: true,
        hasPlatformServer: false,
      },
    ])
  })
})

describe("toCustomModel", () => {
  it("takes the vendor of a speech model from the speech catalog", () => {
    const customModel = toCustomModel(
      customModelDto({
        baseModel: SpeechModel.WhisperLargeV3Turbo,
        provider: null,
        task: SpeechTask.Transcription,
      }),
    )
    expect(customModel).toMatchObject({ provider: null, task: "transcription", vendor: "OpenAI" })
  })

  it("takes the vendor of a text model from its provider", () => {
    expect(toCustomModel(customModelDto({})).vendor).toBe("Google")
  })
})

describe("filterCustomModels", () => {
  const textModel = customModelFactory.build({ baseModel: AgentModel.Gemma4_26B })
  const speechModel = customModelFactory.build({ baseModel: SpeechModel.WhisperLargeV3Turbo })
  const all = {
    customModels: [textModel, speechModel],
    types: [
      customModelTypeFactory.build({ model: AgentModel.Gemma4_26B }),
      customModelTypeFactory.build({ model: SpeechModel.WhisperLargeV3Turbo }),
    ],
  }

  it("keeps the text models and types for the text tab", () => {
    const text = filterCustomModels(all, "text")
    expect(text.customModels).toEqual([textModel])
    expect(text.types.map((type) => type.model)).toEqual([AgentModel.Gemma4_26B])
  })

  it("keeps the speech models and types for the speech tab", () => {
    const speech = filterCustomModels(all, "speech")
    expect(speech.customModels).toEqual([speechModel])
    expect(speech.types.map((type) => type.model)).toEqual([SpeechModel.WhisperLargeV3Turbo])
  })
})
