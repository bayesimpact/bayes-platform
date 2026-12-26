import { GoneException } from "@nestjs/common"

/**
 * The text of the conversation is erased: the client starts a new session. Same body as the answer
 * of PublicSessionTokenGuard, which is part of the public contract.
 */
export function sessionExpiredException(): GoneException {
  return new GoneException({
    statusCode: 410,
    message: "Session expired",
    error: "Gone",
    code: "SESSION_EXPIRED",
  })
}
