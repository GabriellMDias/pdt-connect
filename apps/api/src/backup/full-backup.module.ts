import { Module } from "@nestjs/common";
import { FullBackupService } from "./full-backup.service";
import { PrismaModule } from "../db/prisma/prisma.module";
import { BackupCoordinationModule } from "./backup-coordination.module";

@Module({
  imports: [PrismaModule, BackupCoordinationModule],
  providers: [FullBackupService],
  exports: [FullBackupService],
})
export class FullBackupModule {}
