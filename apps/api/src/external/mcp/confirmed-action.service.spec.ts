import { randomUUID } from "node:crypto"
import { Redis } from "ioredis"
import { type ActionAdapter, ConfirmedActionService } from "./confirmed-action.service"

jest.mock("@/bullmq.config", () => ({
  getBullMqConnection: () => ({ path: process.env.ACTION_TEST_REDIS_SOCKET }),
}))

function fixture() {
  const scope = {
    tenant: "tenant",
    actor: randomUUID(),
    session: "session",
    provider: "calendar",
    operation: "book",
  }
  const proposal = {
    businessKey: "one-visit",
    revision: "r1",
    summary: "Visit on Tuesday at 10 am",
  }
  const adapter = {
    review: jest.fn(async () => proposal),
    submit: jest
      .fn<ReturnType<ActionAdapter["submit"]>, Parameters<ActionAdapter["submit"]>>()
      .mockResolvedValue({ status: "confirmed", reference: "receipt" }),
    lookup: jest.fn().mockResolvedValue({ status: "confirmed", reference: "receipt" }),
  }
  return { scope, adapter, proposal }
}

describe("ConfirmedActionService", () => {
  const service = new ConfirmedActionService()
  const prior = process.env.ACTION_CONFIRMATION_KEY
  beforeEach(() => {
    process.env.ACTION_CONFIRMATION_KEY = randomUUID()
  })
  afterEach(() => {
    jest.restoreAllMocks()
    if (prior === undefined) delete process.env.ACTION_CONFIRMATION_KEY
    else process.env.ACTION_CONFIRMATION_KEY = prior
  })
  afterAll(() => service.onModuleDestroy())

  it("fails closed without configuration", async () => {
    const { scope, adapter } = fixture()
    delete process.env.ACTION_CONFIRMATION_KEY
    await expect(service.prepare(scope, adapter)).rejects.toThrow("not configured")
  })
  it("does not accept an approval supplied in chat", async () => {
    const { scope, adapter } = fixture()
    expect(await service.confirm(scope, adapter, "yes")).toEqual({ status: "not_authorized" })
    expect(adapter.review).not.toHaveBeenCalled()
  })
  it("never submits when the store cannot claim the ticket", async () => {
    const { scope, adapter } = fixture()
    jest.spyOn(Redis.prototype, "exists").mockResolvedValue(1)
    jest.spyOn(Redis.prototype, "eval").mockRejectedValue(new Error("offline"))
    await expect(service.confirm(scope, adapter, randomUUID())).rejects.toThrow("offline")
    expect(adapter.submit).not.toHaveBeenCalled()
  })
  it.each([
    { status: "confirmed", reference: " " },
    { status: "accepted" },
    null,
  ])("does not infer success from %j", async (response) => {
    const { scope, adapter } = fixture()
    adapter.submit.mockResolvedValueOnce(response as never)
    jest.spyOn(Redis.prototype, "exists").mockResolvedValue(1)
    jest.spyOn(Redis.prototype, "eval").mockResolvedValueOnce(1).mockResolvedValueOnce("unknown")
    expect(await service.confirm(scope, adapter, randomUUID())).toEqual({ status: "unknown" })
  })

  const live = process.env.ACTION_TEST_REDIS_SOCKET ? describe : describe.skip
  live("Redis transitions", () => {
    it("binds the actor, session, destination, effect and immutable form revision", async () => {
      const { scope, adapter, proposal } = fixture()
      const review = await service.prepare(scope, adapter)
      if (!review) throw Error("missing preview")
      for (const field of Object.keys(scope)) {
        expect(
          (await service.confirm({ ...scope, [field]: "different" }, adapter, review.ticket))
            .status,
        ).toBe("not_authorized")
      }
      for (const field of Object.keys(proposal)) {
        const review = await service.prepare(scope, adapter)
        if (!review) throw Error("missing preview")
        adapter.review.mockResolvedValueOnce({ ...proposal, [field]: "different" })
        expect((await service.confirm(scope, adapter, review.ticket)).status).toBe("not_authorized")
      }
      expect(adapter.submit).not.toHaveBeenCalled()
    })
    it("rejects a ticket that expires while availability is being rechecked", async () => {
      const { scope, adapter, proposal } = fixture()
      const review = await service.prepare(scope, adapter)
      if (!review) throw Error("missing preview")
      const store = new Redis({ path: process.env.ACTION_TEST_REDIS_SOCKET })
      try {
        const [key] = await store.keys(`actions:*${review.ticket}`)
        if (!key) throw Error("missing ticket")
        expect(await store.ttl(key)).toBeLessThanOrEqual(300)
        expect(await store.get(key)).toMatch(/^[a-f0-9]{64}$/)
        adapter.review.mockImplementationOnce(async () => {
          await store.expire(key, 0)
          return proposal
        })
        expect(await service.confirm(scope, adapter, review.ticket)).toEqual({
          status: "not_authorized",
        })
        expect(adapter.submit).not.toHaveBeenCalled()
      } finally {
        store.disconnect()
      }
    })
    it("only lets one replica submit despite concurrent confirmations and new sessions", async () => {
      const { scope, adapter } = fixture()
      const other = new ConfirmedActionService()
      try {
        const first = await service.prepare(scope, adapter)
        const second = await other.prepare(scope, adapter)
        if (!first || !second) throw Error("missing previews")
        const results = await Promise.all([
          service.confirm(scope, adapter, first.ticket),
          other.confirm(scope, adapter, first.ticket),
          other.confirm(scope, adapter, second.ticket),
        ])
        expect(results.filter((result) => result.status === "confirmed")).toEqual([
          { status: "confirmed", reference: "receipt" },
        ])
        expect(await service.prepare({ ...scope, session: "other" }, adapter)).toBeNull()
        expect(adapter.submit).toHaveBeenCalledTimes(1)
      } finally {
        other.onModuleDestroy()
      }
    })
    it("reconciles an ambiguous outcome without submitting again", async () => {
      const { scope, adapter, proposal } = fixture()
      const review = await service.prepare(scope, adapter)
      if (!review) throw Error("missing preview")
      adapter.submit.mockRejectedValueOnce(Error("provider timeout"))
      expect(await service.confirm(scope, adapter, review.ticket)).toEqual({ status: "unknown" })
      expect(await service.prepare(scope, adapter)).toBeNull()
      expect(await service.reconcile(scope, proposal, adapter)).toEqual({
        status: "confirmed",
        reference: "receipt",
      })
      expect(adapter.lookup).toHaveBeenCalledWith(adapter.submit.mock.calls[0]?.[1])
      expect(adapter.submit).toHaveBeenCalledTimes(1)
    })
    it("revokes a ticket without affecting another session", async () => {
      const { scope, adapter } = fixture()
      const review = await service.prepare(scope, adapter)
      if (!review) throw Error("missing preview")
      expect(await service.dismiss({ ...scope, session: "wrong" }, review.ticket)).toBe(false)
      expect(await service.dismiss(scope, review.ticket)).toBe(true)
      expect((await service.confirm(scope, adapter, review.ticket)).status).toBe("not_authorized")
      expect(adapter.submit).not.toHaveBeenCalled()
    })
    it("limits preparation across sessions", async () => {
      const { scope, adapter } = fixture()
      for (let n = 0; n < 10; n++) expect(await service.prepare(scope, adapter)).not.toBeNull()
      expect(await service.prepare({ ...scope, session: "other" }, adapter)).toBeNull()
    })
  })
})
