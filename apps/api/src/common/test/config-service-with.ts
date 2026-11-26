import type { ConfigService } from "@nestjs/config"

/**
 * A ConfigService that reads only the given values. A real ConfigService falls back to
 * process.env, where `.env.test` would leak into a test of an unset variable.
 */
export function configServiceWith(values: Record<string, string | undefined>): ConfigService {
  const get = (key: string, defaultValue?: unknown) => values[key] ?? defaultValue
  const getOrThrow = (key: string, defaultValue?: unknown) => {
    const value = get(key, defaultValue)
    if (value === undefined) throw new TypeError(`Configuration key "${key}" does not exist`)
    return value
  }
  return { get, getOrThrow } as unknown as ConfigService
}
