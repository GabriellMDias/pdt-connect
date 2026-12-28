import { Logger, Module, OnModuleInit } from "@nestjs/common";
import { BackupCoordinationService } from "src/backup/backup-coordination.service";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { PrismaService } from "src/db/prisma/prisma.service";
import { registerMissingPermissions } from "src/permissions/permission-catalog";
import { PermissionsController } from "./permissions.controller";
import { PermissionsService } from "./permissions.service";

@Module({
  controllers: [PermissionsController],
  providers: [PermissionsService],
  imports: [PrismaModule],
})
export class PermissionsModule implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly coordination: BackupCoordinationService,
  ) {}

  async onModuleInit() {
    const inserted = await this.coordination.withShared(() =>
      registerMissingPermissions(this.prisma),
    );
    Logger.log(`Novas permissões cadastradas: ${inserted}`, PermissionsModule.name);
  }
}
