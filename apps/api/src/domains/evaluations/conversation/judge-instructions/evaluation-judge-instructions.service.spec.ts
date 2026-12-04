import { AgentModel } from "@bayes-platform/api-contracts"
import { NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { clearTestDatabase } from "@/common/test/test-database"
import {
  setupTransactionalTestDatabase,
  teardownTestDatabase,
} from "@/common/test/test-transaction-manager"
import { createRunWithConversationDataset } from "@/domains/evaluations/conversation/runs/e2e-tests/conversation-dataset.helpers"
import { EvaluationsModule } from "@/domains/evaluations/evaluations.module"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { projectFactory } from "@/domains/projects/project.factory"
import { userFactory } from "@/domains/users/user.factory"
import type { EvaluationJudgeInstruction } from "./evaluation-judge-instruction.entity"
import { evaluationJudgeInstructionFactory } from "./evaluation-judge-instruction.factory"
import { EvaluationJudgeInstructionsService } from "./evaluation-judge-instructions.service"

describe("EvaluationJudgeInstructionsService", () => {
  let service: EvaluationJudgeInstructionsService
  let setup: Awaited<ReturnType<typeof setupTransactionalTestDatabase>>
  let repositories: ReturnType<
    Awaited<ReturnType<typeof setupTransactionalTestDatabase>>["getAllRepositories"]
  >

  beforeAll(async () => {
    setup = await setupTransactionalTestDatabase({ additionalImports: [EvaluationsModule] })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationJudgeInstructionsService)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  afterAll(async () => {
    await teardownTestDatabase(setup)
  })

  /** A project with a run that gave its judge the given instructions, and one of its users. */
  const createContext = async (judgeInstructions: string | null = "Only grade the facts.") => {
    const { organization, project, agent, agentSettings, user } = await createOrganizationWithAgent(
      repositories,
      {
        agent: { type: "conversation" },
        agentSettings: { model: AgentModel._Mock },
      },
    )
    const { run } = await createRunWithConversationDataset({
      getRepository: setup.getRepository,
      organization,
      project,
      agent,
      agentSettings,
    })
    await repositories.evaluationConversationRunRepository.update(run.id, { judgeInstructions })
    const connectScope: RequiredConnectScope = {
      organizationId: organization.id,
      projectId: project.id,
    }
    const saveInstruction = (
      content: string,
      overrides: Partial<EvaluationJudgeInstruction> = {},
      inProject = project,
    ) =>
      repositories.evaluationJudgeInstructionRepository.save(
        evaluationJudgeInstructionFactory
          .transient({ organization, project: inProject, createdByUser: user })
          .build({ content, ...overrides }),
      )
    const runOf = () =>
      repositories.evaluationConversationRunRepository.findOneByOrFail({ id: run.id })
    return {
      organization,
      connectScope,
      user,
      run: { ...run, judgeInstructions },
      saveInstruction,
      runOf,
    }
  }

  describe("listInstructions", () => {
    it("lists the project's instructions, newest first, with who saved them", async () => {
      const { organization, connectScope, user, saveInstruction } = await createContext()
      const otherProject = await repositories.projectRepository.save(
        projectFactory.transient({ organization }).build(),
      )
      await saveInstruction("Older", { createdAt: new Date(Date.now() - 86_400_000) })
      await saveInstruction("Newer")
      await saveInstruction("Of another project", {}, otherProject)

      const instructions = await service.listInstructions(connectScope)

      expect(instructions.map((instruction) => instruction.content)).toEqual(["Newer", "Older"])
      expect(instructions[0]?.createdByUser?.id).toBe(user.id)
    })
  })

  describe("getInstruction", () => {
    it("refuses instructions of another project", async () => {
      const { organization, connectScope, saveInstruction } = await createContext()
      const otherProject = await repositories.projectRepository.save(
        projectFactory.transient({ organization }).build(),
      )
      const other = await saveInstruction("Of another project", {}, otherProject)

      await expect(service.getInstruction(connectScope, other.id)).rejects.toThrow(
        NotFoundException,
      )
    })
  })

  describe("saveRunInstructions", () => {
    it("saves the run's instructions by the user, and points the run at them", async () => {
      const { connectScope, user, run, runOf } = await createContext()

      const saved = await service.saveRunInstructions({ connectScope, run, userId: user.id })

      expect(saved).toMatchObject({ content: "Only grade the facts.", createdByUserId: user.id })
      expect((await runOf()).judgeInstructionId).toBe(saved.id)
    })

    it("refuses a run that gave its judge no instructions", async () => {
      const { connectScope, user, run } = await createContext(null)

      await expect(
        service.saveRunInstructions({ connectScope, run, userId: user.id }),
      ).rejects.toThrow(UnprocessableEntityException)
      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(0)
    })

    it("refuses a run whose instructions are saved already", async () => {
      const { connectScope, user, run, saveInstruction } = await createContext()
      const saved = await saveInstruction("Only grade the facts.")

      await expect(
        service.saveRunInstructions({
          connectScope,
          run: { ...run, judgeInstructionId: saved.id },
          userId: user.id,
        }),
      ).rejects.toThrow(UnprocessableEntityException)
      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(1)
    })
  })

  describe("linkNewRun", () => {
    it("points the run at the instructions it started from when their text is the same", async () => {
      const { connectScope, user, run, saveInstruction, runOf } = await createContext()
      const startedFrom = await saveInstruction("Only grade the facts.")

      const linked = await service.linkNewRun({
        connectScope,
        runId: run.id,
        startedFrom,
        content: "Only grade the facts.",
        userId: user.id,
      })

      expect(linked).toBe(startedFrom.id)
      expect((await runOf()).judgeInstructionId).toBe(startedFrom.id)
      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(1)
    })

    it("saves a changed text as other instructions, by the user, and keeps the first ones", async () => {
      const { connectScope, run, saveInstruction, runOf } = await createContext()
      const startedFrom = await saveInstruction("Only grade the facts.")
      const editor = await repositories.userRepository.save(userFactory.build())

      const linked = await service.linkNewRun({
        connectScope,
        runId: run.id,
        startedFrom,
        content: "Only grade the facts, and the tone.",
        userId: editor.id,
      })

      expect(linked).not.toBe(startedFrom.id)
      expect(
        await repositories.evaluationJudgeInstructionRepository.findOneByOrFail({
          id: linked ?? "",
        }),
      ).toMatchObject({
        content: "Only grade the facts, and the tone.",
        createdByUserId: editor.id,
      })
      expect(
        await repositories.evaluationJudgeInstructionRepository.findOneByOrFail({
          id: startedFrom.id,
        }),
      ).toMatchObject({ content: "Only grade the facts." })
      expect((await runOf()).judgeInstructionId).toBe(linked)
    })

    it("links nothing when the run started from no saved instructions", async () => {
      const { connectScope, user, run, runOf } = await createContext()

      const linked = await service.linkNewRun({
        connectScope,
        runId: run.id,
        startedFrom: null,
        content: "Only grade the facts.",
        userId: user.id,
      })

      expect(linked).toBeNull()
      expect((await runOf()).judgeInstructionId).toBeNull()
      expect(await repositories.evaluationJudgeInstructionRepository.count()).toBe(0)
    })

    it("links nothing when the run gives its judge no instructions", async () => {
      const { connectScope, user, run, saveInstruction, runOf } = await createContext(null)
      const startedFrom = await saveInstruction("Only grade the facts.")

      const linked = await service.linkNewRun({
        connectScope,
        runId: run.id,
        startedFrom,
        content: null,
        userId: user.id,
      })

      expect(linked).toBeNull()
      expect((await runOf()).judgeInstructionId).toBeNull()
    })
  })
})
