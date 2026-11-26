import type { ConfigService } from "@nestjs/config"

/**
 * Settings of the OpenID Connect provider that authenticates platform users.
 *
 * Any standard provider works (Keycloak, Dex, Auth0, Okta, ...). The API only
 * needs the issuer: the JWKS and userinfo endpoints come from the provider's
 * discovery document.
 *
 * Read lazily so that processes which never authenticate a user (workers,
 * scripts, tests) can boot without the OIDC_* variables.
 */

/** Must equal the `iss` claim of the access tokens, trailing slash included. */
export function getOidcIssuerUrl(configService: ConfigService): string {
  const issuerUrl = configService.get<string>("OIDC_ISSUER_URL")?.trim()
  if (!issuerUrl) {
    throw new Error("OIDC_ISSUER_URL is not configured")
  }
  return issuerUrl
}

/** Checked against the `aud` claim when set. Some providers (Keycloak by default) set none. */
export function getOidcAudience(configService: ConfigService): string | undefined {
  return configService.get<string>("OIDC_AUDIENCE")?.trim() || undefined
}

/**
 * Extra parameters added to the authorization request, as a JSON object of
 * strings, for example `{"organization":"org_123"}` to keep Auth0 users in
 * one organization, or `{"kc_idp_hint":"corporate"}` for Keycloak.
 * The web app sends them.
 */
export function getOidcAuthorizationParams(configService: ConfigService): Record<string, string> {
  return parseOidcAuthorizationParams(configService.get<string>("OIDC_AUTHORIZATION_PARAMS"))
}

export function parseOidcAuthorizationParams(raw: string | undefined): Record<string, string> {
  if (!raw?.trim()) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(
      'OIDC_AUTHORIZATION_PARAMS must be a JSON object, for example {"organization":"org_123"}',
    )
  }
  const isStringRecord =
    typeof parsed === "object" &&
    parsed !== null &&
    !Array.isArray(parsed) &&
    Object.values(parsed).every((value) => typeof value === "string")
  if (!isStringRecord) {
    throw new Error("OIDC_AUTHORIZATION_PARAMS must be a JSON object whose values are strings")
  }
  return parsed as Record<string, string>
}

export type OidcEmailLinkingPolicy = {
  /**
   * Links a first sign-in to the existing account that has the same email,
   * which is how people invited by email find their invitations. On by default.
   */
  allowEmailLinking: boolean
  /**
   * Accepts a first sign-in, linked by email or new, even when the provider
   * does not say the email is verified. Only for a single-tenant provider
   * fully controlled by the customer.
   */
  trustUnverifiedEmail: boolean
}

export function getOidcEmailLinkingPolicy(configService: ConfigService): OidcEmailLinkingPolicy {
  return {
    allowEmailLinking: parseBoolean(configService.get<string>("OIDC_ALLOW_EMAIL_LINKING"), true),
    trustUnverifiedEmail: parseBoolean(
      configService.get<string>("OIDC_TRUST_UNVERIFIED_EMAIL"),
      false,
    ),
  }
}

/** `https://idp.example.com/realms/acme/` → `https://idp.example.com/realms/acme/.well-known/openid-configuration` */
export function buildDiscoveryUrl(issuerUrl: string): string {
  return `${issuerUrl.replace(/\/+$/u, "")}/.well-known/openid-configuration`
}

function parseBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value.trim() === "") return defaultValue
  return value.trim().toLowerCase() === "true"
}
