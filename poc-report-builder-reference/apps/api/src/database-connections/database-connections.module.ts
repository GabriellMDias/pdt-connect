import { Module } from "@nestjs/common";
import { DatabaseConnectionsController } from "./database-connections.controller";
import { DatabaseConnectionsService } from "./database-connections.service";
import { ConnectionSecretService } from "./connection-secret.service";
import { ExternalPostgresService } from "./external-postgres.service";
import { SqlSafetyService } from "./sql-safety.service";

@Module({
  controllers: [DatabaseConnectionsController],
  providers: [ConnectionSecretService, DatabaseConnectionsService, ExternalPostgresService, SqlSafetyService],
  exports: [ConnectionSecretService, DatabaseConnectionsService, ExternalPostgresService, SqlSafetyService]
})
export class DatabaseConnectionsModule {}
