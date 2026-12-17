import type { AppConfig } from "@/config/app-config"
/**
 * Public URL of the web app, used to build the links put in emails.
 * `APP_PUBLIC_URL` when set, otherwise the first `FRONTEND_URL` entry (the
 * CORS origins, which the app is served from). No trailing slash.
 */
export function getAppPublicUrl(appConfig: AppConfig): string | null {
  const explicit = appConfig.getString("APP_PUBLIC_URL")
  const firstFrontendUrl = appConfig.getRawString("FRONTEND_URL")?.split(",")[0]?.trim()
  const url = explicit || firstFrontendUrl
  return url ? url.replace(/\/+$/, "") : null
}
