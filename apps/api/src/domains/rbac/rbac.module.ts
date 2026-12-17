import { Module } from "@nestjs/common"
import { TypeOrmModule } from "@nestjs/typeorm"
import { AppConfigModule } from "@/config/app-config.module"
import { CheckPermissionGuard } from "./check-permission.guard"
import { PermissionService } from "./permission.service"
import { PlatformRoleRepository } from "./platform-role.repository"
import { PlatformRoleService } from "./platform-role.service"
import { RbacService } from "./rbac.service"
import { Role } from "./role.entity"
import { RoleRepository } from "./role.repository"
import { RoleGrantRepository } from "./role-grant.repository"
import { RolePermission } from "./role-permission.entity"

@Module({
  imports: [AppConfigModule, TypeOrmModule.forFeature([Role, RolePermission])],
  providers: [
    RbacService,
    PermissionService,
    CheckPermissionGuard,
    PlatformRoleRepository,
    PlatformRoleService,
    RoleRepository,
    RoleGrantRepository,
  ],
  exports: [
    RbacService,
    PermissionService,
    CheckPermissionGuard,
    PlatformRoleService,
    RoleRepository,
    RoleGrantRepository,
  ],
})
export class RbacModule {}
