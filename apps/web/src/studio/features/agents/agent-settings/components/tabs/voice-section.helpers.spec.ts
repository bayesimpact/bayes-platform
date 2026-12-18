import { SpeechModel, SpeechTask } from "@bayes-platform/api-contracts"
import { describe, expect, it } from "vitest"
import { agentModelsCatalogFactory } from "@/common/features/agents/agent.factory"
import { toVoiceOptionValue, voiceOptionsFor } from "./voice-section.helpers"

describe("voiceOptionsFor", () => {
  const catalog = agentModelsCatalogFactory.build({
    speechModels: [
      {
        model: SpeechModel.WhisperLargeV3Turbo,
        task: SpeechTask.Transcription,
        displayName: "Whisper Large v3 Turbo",
        vendor: "OpenAI",
        isAvailable: true,
      },
    ],
    speechCustomModels: [
      {
        id: "a1b2c3d4-0000-4000-8000-000000000001",
        name: "Our transcription server",
        baseModel: SpeechModel.WhisperLargeV3Turbo,
        task: SpeechTask.Transcription,
      },
    ],
  })

  it("offers the platform's models the workspace turned on, then the workspace's own", () => {
    expect(voiceOptionsFor(catalog, SpeechTask.Transcription)).toEqual([
      {
        value: `platform:${SpeechModel.WhisperLargeV3Turbo}`,
        label: "Whisper Large v3 Turbo",
        model: SpeechModel.WhisperLargeV3Turbo,
        customModelId: null,
        addedByWorkspace: false,
      },
      {
        value: "custom:a1b2c3d4-0000-4000-8000-000000000001",
        label: "Our transcription server",
        model: SpeechModel.WhisperLargeV3Turbo,
        customModelId: "a1b2c3d4-0000-4000-8000-000000000001",
        addedByWorkspace: true,
      },
    ])
  })

  it("offers nothing for a task no model does", () => {
    expect(voiceOptionsFor(catalog, SpeechTask.Synthesis)).toEqual([])
  })

  it("leaves out a platform model the workspace did not turn on", () => {
    const offCatalog = agentModelsCatalogFactory.build({
      speechModels: [{ ...catalog.speechModels[0]!, isAvailable: false }],
      speechCustomModels: [],
    })
    expect(voiceOptionsFor(offCatalog, SpeechTask.Transcription)).toEqual([])
  })
})

describe("toVoiceOptionValue", () => {
  it("is empty when the task is off", () => {
    expect(toVoiceOptionValue({ model: null, customModelId: null })).toBeNull()
  })

  it("names the workspace's model by its id", () => {
    expect(
      toVoiceOptionValue({ model: SpeechModel.WhisperLargeV3Turbo, customModelId: "model-id" }),
    ).toBe("custom:model-id")
  })
})
