import { Injectable } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"

const POSITIVE_INT_PATTERN = /^\d+$/

@Injectable()
export class AppConfig {
  constructor(private readonly configService: ConfigService) {}

  static fromEnvironment(): AppConfig {
    return new AppConfig(new ConfigService())
  }

  static fromValues(values: Record<string, string | undefined>): AppConfig {
    const reader = { get: (key: string) => values[key] }
    return new AppConfig(reader as unknown as ConfigService)
  }

  getRawString(key: string): string | undefined {
    return this.configService.get<string>(key)
  }

  getString(key: string): string | undefined
  getString(key: string, defaultValue: string): string
  getString(key: string, defaultValue?: string): string | undefined {
    const value = this.getRawString(key)?.trim()
    return value ? value : defaultValue
  }

  getRequiredString(key: string): string {
    const value = this.getString(key)
    if (value === undefined) throw new Error(`${key} must be set.`)
    return value
  }

  getBoolean(key: string, defaultValue: boolean): boolean {
    const value = this.getString(key)
    if (value === undefined) return defaultValue
    return value.toLowerCase() === "true"
  }

  getInt(key: string, defaultValue: number): number {
    const value = this.getString(key)
    if (value === undefined) return defaultValue
    const parsed = Number.parseInt(value, 10)
    return Number.isNaN(parsed) ? defaultValue : parsed
  }

  getPositiveInt(key: string, defaultValue?: number): number {
    const rawValue = this.getRawString(key)

    if (rawValue === undefined || rawValue === "") {
      if (defaultValue === undefined) {
        throw new Error(`${key} must be set.`)
      }
      return defaultValue
    }

    const parsed = Number.parseInt(rawValue, 10)
    if (!POSITIVE_INT_PATTERN.test(rawValue) || !Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new Error(`${key} must be a positive integer.`)
    }
    return parsed
  }
}
