import { ConfigService, registerAs } from "@nestjs/config"
import type { TypeOrmModuleOptions } from "@nestjs/typeorm"
import { config as dotenvConfig } from "dotenv"
import { DataSource, type DataSourceOptions } from "typeorm"
import { databaseSslOptions } from "./database-ssl"

dotenvConfig({ path: ".env" })

// The TypeORM CLI loads this file outside Nest: this ConfigService reads the environment.
const configService = new ConfigService()
const databaseHost = configService.get<string>("DATABASE_HOST")
const databasePort = configService.get<string>("DATABASE_PORT")

let extra = {}
if (databaseHost?.startsWith("/cloudsql")) {
  extra = {
    socketPath: databaseHost,
  }
}

const databaseUrl = configService.get<string>("DATABASE_URL")

export const config: () => TypeOrmModuleOptions = () => ({
  type: "postgres",
  ...(databaseUrl
    ? { url: databaseUrl }
    : {
        host: databaseHost,
        port: databasePort ? Number(databasePort) : undefined,
        username: configService.get<string>("DATABASE_USERNAME"),
        password: configService.get<string>("DATABASE_PASSWORD"),
        database: configService.get<string>("DATABASE_NAME"),
      }),
  ...databaseSslOptions(configService),
  entities: [`${__dirname}/../**/*.entity.{js,ts}`],
  migrations: [`${__dirname}/../**/migrations/*.{js,ts}`],
  autoLoadEntities: true,
  synchronize: false,
  logging: configService.get<string>("DATABASE_LOGGING") === "true",
  extra,
})

// DataSource for the TypeORM CLI (migration:run, migration:generate...).
// The globs are relative to this file, so the same DataSource works from the
// sources with ts-node (`npm run migration:run`) and from the compiled `dist/`
// in the runtime image (`npm run migration:run:prod`, used by the Kubernetes
// migration job). From `src/` the pattern only matches `.ts` files, from
// `dist/` only `.js` files, so nothing is loaded twice.
const baseConfig = config()
const { autoLoadEntities, ...dataSourceConfig } = baseConfig
export const connectionSource = new DataSource({
  ...dataSourceConfig,
  entities: [`${__dirname}/../**/*.entity.{js,ts}`],
  migrations: [`${__dirname}/../**/migrations/*.{js,ts}`],
} as DataSourceOptions)

export default registerAs("typeorm", () => config)
