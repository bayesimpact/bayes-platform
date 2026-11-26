import type { ConfigService } from "@nestjs/config"
/** SMTP settings of the optional email delivery. Any standard SMTP server works. */
export type SmtpConfig = {
  host: string
  port: number
  /** TLS from the start (usually port 465). Otherwise the connection upgrades with STARTTLS. */
  secure: boolean
  auth?: { user: string; pass: string }
  /** Sender of the emails, e.g. `Platform <no-reply@example.org>`. */
  from: string
  /**
   * Name announced in EHLO. Defaults to the machine host name, which in a
   * cluster is the pod name. Some relays (Google Workspace) check it against the
   * sender's domain.
   */
  heloName?: string
}

/**
 * Reads the SMTP settings. Returns null when `SMTP_HOST` is not set: the
 * platform then sends no email. Throws on a half-done configuration so a typo
 * stops the API at start instead of silently dropping emails.
 */
export function getSmtpConfig(configService: ConfigService): SmtpConfig | null {
  const host = configService.get<string>("SMTP_HOST")?.trim()
  if (!host) return null

  const from = configService.get<string>("SMTP_FROM")?.trim()
  if (!from) throw new Error("SMTP_FROM is required when SMTP_HOST is set")

  const rawPort = configService.get<string>("SMTP_PORT")?.trim() || "587"
  const port = Number(rawPort)
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`SMTP_PORT must be a port number, got "${rawPort}"`)
  }

  const user = configService.get<string>("SMTP_USER")?.trim()
  const pass = configService.get<string>("SMTP_PASSWORD") ?? ""
  if (!user && pass) throw new Error("SMTP_USER is required when SMTP_PASSWORD is set")

  const rawSecure = configService.get<string>("SMTP_SECURE")?.trim().toLowerCase()
  const secure = rawSecure ? rawSecure === "true" : port === 465

  const heloName = configService.get<string>("SMTP_HELO_NAME")?.trim()

  return {
    host,
    port,
    secure,
    ...(user ? { auth: { user, pass } } : {}),
    from,
    ...(heloName ? { heloName } : {}),
  }
}
