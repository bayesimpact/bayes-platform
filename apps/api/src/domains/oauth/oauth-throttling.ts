import { createHash, createHmac } from "node:crypto"
import { ThrottlerStorageRedisService } from "@nest-lab/throttler-storage-redis"
import type { ConfigService } from "@nestjs/config"
import type { ThrottlerModuleOptions } from "@nestjs/throttler"
import type { RedisOptions } from "ioredis"
import { getBullMqConnection } from "@/bullmq.config"
import { readClientIdForRateLimit } from "./oauth-client-authentication"
import { normalizePem } from "./oauth-crypto"

/** Named limits of the OAuth endpoints. Each route picks its own and skips the others. */
export const OAUTH_THROTTLERS = {
  ip: "ip",
  global: "global",
  client: "client",
  user: "user",
} as const

const HOUR_MS = 60 * 60 * 1000

/**
 * IPs are hashed before they become Redis keys: the counters work the same,
 * and no address is stored in clear. The key comes from the server's signing
 * key, so no new secret is needed.
 */
function buildIpHasher(configService: ConfigService): (ip: string) => string {
  const signingKey = configService.get<string>("OAUTH_SIGNING_PRIVATE_KEY")
  const secret = createHash("sha256")
    .update(signingKey ? normalizePem(signingKey) : "oauth-rate-limit")
    .digest()
  return (ip) => createHmac("sha256", secret).update(ip).digest("hex")
}

export function buildOAuthThrottlerOptions(configService: ConfigService): ThrottlerModuleOptions {
  const hashIp = buildIpHasher(configService)
  return {
    // Shared counters across API replicas. Tests count in memory.
    ...(configService.get<string>("NODE_ENV") !== "test" && {
      storage: new ThrottlerStorageRedisService(getBullMqConnection(configService) as RedisOptions),
    }),
    throttlers: [
      {
        name: OAUTH_THROTTLERS.ip,
        ttl: HOUR_MS,
        limit: 300,
        getTracker: (request) => hashIp(String(request.ip ?? "unknown")),
      },
      {
        name: OAUTH_THROTTLERS.global,
        ttl: 24 * HOUR_MS,
        limit: 1000,
        getTracker: () => "all",
      },
      {
        name: OAUTH_THROTTLERS.client,
        ttl: 60 * 1000,
        limit: 60,
        getTracker: (request) => readClientIdForRateLimit(request as never),
      },
      {
        name: OAUTH_THROTTLERS.user,
        ttl: HOUR_MS,
        limit: 120,
        getTracker: (request) => String(request.user?.id ?? request.user?.sub ?? "anonymous"),
      },
    ],
  }
}
