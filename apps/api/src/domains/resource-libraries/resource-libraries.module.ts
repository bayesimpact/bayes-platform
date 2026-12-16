import { forwardRef, Module } from "@nestjs/common"
import { TypeOrmModule } from "@nestjs/typeorm"
import { OrganizationContextResolver } from "@/common/context/resolvers/organization-context.resolver"
import { ProjectContextResolver } from "@/common/context/resolvers/project-context.resolver"
import { ResourceLibraryContextResolver } from "@/common/context/resolvers/resource-library-context.resolver"
import { ResourceContextGuard } from "@/common/context/resource-context.guard"
import { AuthModule } from "@/domains/auth/auth.module"
import { ResourceLibraryFilesModule } from "@/domains/documents/resource-library-files/resource-library-files.module"
import { StorageModule } from "@/domains/documents/storage/storage.module"
import { OrganizationsModule } from "@/domains/organizations/organizations.module"
import { Project } from "@/domains/projects/project.entity"
import { ProjectsModule } from "@/domains/projects/projects.module"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { UsersModule } from "@/domains/users/users.module"
import { ResourceLibrariesController } from "./resource-libraries.controller"
import { ResourceLibrariesService } from "./resource-libraries.service"
import { ResourceLibrary } from "./resource-library.entity"
import { ResourceLibraryRepository } from "./resource-library.repository"
import { ResourceLibraryFilesController } from "./resource-library-files.controller"
import { ResourceLibraryResource } from "./resource-library-resource.entity"
import { ResourceLibraryResourceRepository } from "./resource-library-resource.repository"

@Module({
  imports: [
    TypeOrmModule.forFeature([ResourceLibrary, ResourceLibraryResource, Project]),
    ResourceLibraryFilesModule,
    OrganizationsModule,
    forwardRef(() => ProjectsModule),
    UsersModule,
    AuthModule,
    StorageModule,
    RbacModule,
  ],
  providers: [
    ResourceLibrariesService,
    ResourceLibraryRepository,
    ResourceLibraryResourceRepository,
    ResourceContextGuard,
    OrganizationContextResolver,
    ProjectContextResolver,
    ResourceLibraryContextResolver,
  ],
  controllers: [ResourceLibrariesController, ResourceLibraryFilesController],
  exports: [ResourceLibrariesService],
})
export class ResourceLibrariesModule {}
