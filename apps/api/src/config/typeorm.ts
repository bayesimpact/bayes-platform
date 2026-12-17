import type { TypeOrmModuleOptions } from "@nestjs/typeorm"
import { config as dotenvConfig } from "dotenv"
import { DataSource, type DataSourceOptions } from "typeorm"
import { AppConfig } from "./app-config"
import { databaseSslOptions } from "./database-ssl"

dotenvConfig({ path: ".env" })

// The TypeORM CLI loads this file outside Nest: this AppConfig reads the environment.
const appConfig = AppConfig.fromEnvironment()
const databaseHost = appConfig.getRawString("DATABASE_HOST")
const databasePort = appConfig.getRawString("DATABASE_PORT")

let extra = {}
if (databaseHost?.startsWith("/cloudsql")) {
  extra = {
    socketPath: databaseHost,
  }
}

const databaseUrl = appConfig.getRawString("DATABASE_URL")

export const config: () => TypeOrmModuleOptions = () => ({
  type: "postgres",
  ...(databaseUrl
    ? { url: databaseUrl }
    : {
        host: databaseHost,
        port: databasePort ? Number(databasePort) : undefined,
        username: appConfig.getRawString("DATABASE_USERNAME"),
        password: appConfig.getRawString("DATABASE_PASSWORD"),
        database: appConfig.getRawString("DATABASE_NAME"),
      }),
  ...databaseSslOptions(appConfig),
  entities: [`${__dirname}/../**/*.entity.{js,ts}`],
  migrations: [`${__dirname}/../**/migrations/*.{js,ts}`],
  autoLoadEntities: true,
  synchronize: false,
  logging: appConfig.getBoolean("DATABASE_LOGGING", false),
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
