import { Logger, Module, type Provider } from "@nestjs/common"
import { isEmpty } from "lodash"
import { AppConfig } from "@/config/app-config"
import { AppConfigModule } from "@/config/app-config.module"
import { FILE_STORAGE_SERVICE } from "./file-storage.interface"
import { LocalStorageService } from "./local-storage.service"
import { S3StorageService } from "./s3-storage.service"

export type StorageBackend = "s3" | "local"

/** `STORAGE_BACKEND` when set, otherwise `local`. */
export function resolveStorageBackend(appConfig: AppConfig): StorageBackend {
  const backend = appConfig.getRawString("STORAGE_BACKEND")
  if (backend === "s3" || backend === "local") return backend
  if (!isEmpty(backend)) {
    throw new Error(`Invalid STORAGE_BACKEND: ${backend}. Use s3 or local.`)
  }
  // A setup from before the S3 backend would otherwise lose its bucket for the local disk.
  if (!isEmpty(appConfig.getRawString("GCS_STORAGE_BUCKET_NAME"))) {
    throw new Error(
      "GCS_STORAGE_BUCKET_NAME is no longer read. Set STORAGE_BACKEND=s3 and S3_* (the bucket through the Cloud Storage S3 API, with HMAC keys).",
    )
  }
  return "local"
}

const storageProvider: Provider = {
  provide: FILE_STORAGE_SERVICE,
  useFactory: (appConfig: AppConfig) => {
    const backend = resolveStorageBackend(appConfig)
    Logger.log(`Use the ${backend} backend for file storage.`, "StorageModule")
    if (backend === "s3") {
      if (isEmpty(appConfig.getRawString("S3_BUCKET"))) {
        throw new Error("S3_BUCKET is required when STORAGE_BACKEND is s3.")
      }
      return new S3StorageService(appConfig)
    }
    return new LocalStorageService(appConfig)
  },
  inject: [AppConfig],
}

@Module({
  imports: [AppConfigModule],
  providers: [storageProvider],
  exports: [storageProvider],
})
export class StorageModule {}
