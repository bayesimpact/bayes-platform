import { createHmac, randomUUID } from "node:crypto"
import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common"
import { Redis, type RedisOptions } from "ioredis"
import { getBullMqConnection } from "@/bullmq.config"

/** All identifiers come from the authenticated application, never from chat. */
export interface ActionScope {
  tenant: string
  actor: string
  session: string
  provider: string
  operation: string
}

/** The adapter loads the actual data from a dedicated form outside the model. */
export interface ActionProposal {
  /** Stable business key across sessions, proposals and equivalent retries. */
  businessKey: string
  /** Immutable revision of all submitted fields, including non-displayed data. */
  revision: string
  /** Exact, human-readable effect and destination to render as plain text. */
  summary: string
}

export type ActionOutcome =
  | { status: "confirmed"; reference: string }
  | { status: "rejected" | "unknown" }

export interface ActionAdapter {
  /** Read only. Revalidate access, availability and the immutable form revision. */
  review(): Promise<ActionProposal | null>
  /** Submit only this revision. The provider must enforce the supplied idempotency key. */
  submit(proposal: Readonly<ActionProposal>, idempotencyKey: string): Promise<ActionOutcome>
  /** Read only. Resolve an ambiguous response without repeating the write. */
  lookup(idempotencyKey: string): Promise<ActionOutcome>
}

const approvalSeconds = 300
const retentionSeconds = 86400

// Redis serializes the whole transition across API replicas. All keys share
// one actor's hash slot. No form field, credential or receipt is stored here.
const rateLimit = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('EXPIRE', KEYS[1], 60) end
  return count
`
const prepare = `
  if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
  redis.call('SET', KEYS[2], ARGV[1], 'EX', ARGV[2])
  return 1
`
const claim = `
  local binding = redis.call('GET', KEYS[1])
  redis.call('DEL', KEYS[1])
  if binding ~= ARGV[1] then return 0 end
  if not redis.call('SET', KEYS[2], 'pending', 'EX', ARGV[2], 'NX') then return 0 end
  return 1
`
const settle = `
  local value = redis.call('GET', KEYS[1])
  if value == 'pending' or value == 'unknown' then
    redis.call('SET', KEYS[1], ARGV[1], 'KEEPTTL')
    return ARGV[1]
  end
  return value
`

function checked(result: ActionOutcome): ActionOutcome {
  if (
    result?.status === "confirmed" &&
    typeof result.reference === "string" &&
    result.reference.trim()
  ) {
    return { status: "confirmed", reference: result.reference }
  }
  return { status: result?.status === "rejected" ? "rejected" : "unknown" }
}

@Injectable()
export class ConfirmedActionService implements OnModuleDestroy {
  private readonly logger = new Logger(ConfirmedActionService.name)
  private connection?: Redis

  private get redis() {
    this.connection ??= new Redis({
      ...(getBullMqConnection() as RedisOptions),
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      autoResendUnfulfilledCommands: false,
      commandTimeout: 3000,
    })
    return this.connection
  }

  onModuleDestroy() {
    this.connection?.disconnect()
  }

  private context(scope: ActionScope) {
    const secret = process.env.ACTION_CONFIRMATION_KEY
    if (!secret || secret.length < 32) throw Error("Action confirmation is not configured")
    const digest = (...parts: string[]) => {
      if (parts.some((part) => typeof part !== "string" || !part.trim()))
        throw Error("Missing action context")
      return createHmac("sha256", secret).update(JSON.stringify(parts)).digest("hex")
    }
    const actor = digest("actor", scope.tenant, scope.actor)
    const prefix = `actions:{${actor}}:`
    const session = digest("session", actor, scope.session, scope.provider, scope.operation)
    return { prefix, session, actor, digest, provider: scope.provider, operation: scope.operation }
  }

  private keys(context: ReturnType<ConfirmedActionService["context"]>, proposal: ActionProposal) {
    const { prefix, session, actor, digest, provider, operation } = context
    const key = digest("operation", actor, provider, operation, proposal.businessKey)
    const binding = digest("review", key, session, proposal.revision, proposal.summary)
    return { key, binding, record: prefix + key }
  }

  /** Return this preview only to the authenticated UI. Never expose it as a tool. */
  async prepare(scope: ActionScope, adapter: ActionAdapter) {
    const context = this.context(scope)
    const { prefix, session } = context
    const count = await this.redis.eval(rateLimit, 1, `${prefix}rate`)
    if (typeof count !== "number" || count > 10) return null
    const reviewed = await adapter.review()
    if (!reviewed) return null
    const proposal = { ...reviewed }
    const { key, binding, record } = this.keys(context, proposal)
    const ticket = randomUUID()
    const saved = await this.redis.eval(
      prepare,
      2,
      record,
      prefix + session + ticket,
      binding,
      approvalSeconds,
    )
    if (saved !== 1) return null
    this.logger.log("Action prepared", { action: key })
    return { ticket, summary: proposal.summary, expiresInSeconds: approvalSeconds }
  }

  /** Withdraw the outstanding approval without touching an already submitted action. */
  async dismiss(scope: ActionScope, ticket: string) {
    const { prefix, session } = this.context(scope)
    return (await this.redis.del(prefix + session + ticket)) === 1
  }

  /** Called only by the authenticated, CSRF-protected confirmation handler. */
  async confirm(
    scope: ActionScope,
    adapter: ActionAdapter,
    ticket: string,
  ): Promise<ActionOutcome | { status: "not_authorized" }> {
    if (!/^[a-f0-9-]{36}$/.test(ticket)) return { status: "not_authorized" }
    const context = this.context(scope)
    const { prefix, session } = context
    const ticketKey = prefix + session + ticket
    if (!(await this.redis.exists(ticketKey))) return { status: "not_authorized" }
    const reviewed = await adapter.review()
    if (!reviewed) {
      await this.redis.del(ticketKey)
      return { status: "not_authorized" }
    }
    const proposal = Object.freeze({ ...reviewed })
    const { key, binding, record } = this.keys(context, proposal)
    const accepted = await this.redis.eval(claim, 2, ticketKey, record, binding, retentionSeconds)
    if (accepted !== 1) return { status: "not_authorized" }
    this.logger.log("Action authorized", { action: key })
    return this.resolve(record, key, () => adapter.submit(proposal, key))
  }

  /** The caller must reload the original, authorized proposal even if the slot is now unavailable. */
  async reconcile(
    scope: ActionScope,
    proposal: ActionProposal,
    adapter: ActionAdapter,
  ): Promise<ActionOutcome> {
    const { key, record } = this.keys(this.context(scope), proposal)
    if (!(await this.redis.exists(record))) return { status: "unknown" }
    return this.resolve(record, key, () => adapter.lookup(key))
  }

  private async resolve(
    record: string,
    key: string,
    run: () => Promise<ActionOutcome>,
  ): Promise<ActionOutcome> {
    try {
      const result = checked(await run())
      const status = await this.redis.eval(settle, 1, record, result.status)
      if (status === result.status) {
        this.logger.log("Action result", { action: key, status })
        return result
      }
    } catch {
      // A transport error may occur after the provider committed the action.
      // Provider exceptions may contain the entire request. Never log them.
    }
    this.logger.warn("Action requires reconciliation", { action: key })
    return { status: "unknown" }
  }
}
