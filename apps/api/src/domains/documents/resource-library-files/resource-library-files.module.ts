import { Module } from "@nestjs/common"
import { TypeOrmModule } from "@nestjs/typeorm"
import { Document } from "../document.entity"
import { StorageModule } from "../storage/storage.module"
import { ResourceLibraryFileRepository } from "./resource-library-file.repository"
import { ResourceLibraryFilesService } from "./resource-library-files.service"

/** Kept apart from `DocumentsModule`, which the resource libraries module cannot import without a cycle. */
@Module({
  imports: [TypeOrmModule.forFeature([Document]), StorageModule],
  providers: [ResourceLibraryFilesService, ResourceLibraryFileRepository],
  exports: [ResourceLibraryFilesService],
})
export class ResourceLibraryFilesModule {}
