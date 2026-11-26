import type { ConfigService } from "@nestjs/config"
export function readIntEnv(
  configService: ConfigService,
  name: string,
  defaultValue: number,
): number {
  const rawValue = configService.get<string>(name)
  if (!rawValue) return defaultValue
  const parsed = Number.parseInt(rawValue, 10)
  return Number.isNaN(parsed) ? defaultValue : parsed
}
