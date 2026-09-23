import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { DatabaseConnection as DatabaseConnectionModel } from "@prisma/client";
import type { DatabaseConnection, DatabaseSslMode } from "@poc-report-builder/shared";
import { technicalErrorMessage, technicalErrorStack } from "../common/redact-sensitive";
import { PrismaService } from "../prisma/prisma.service";
import { CreateDatabaseConnectionDto } from "./dto/create-database-connection.dto";
import { UpdateDatabaseConnectionDto } from "./dto/update-database-connection.dto";
import { ConnectionSecretService } from "./connection-secret.service";
import { ExternalPostgresService } from "./external-postgres.service";

@Injectable()
export class DatabaseConnectionsService {
  private readonly logger = new Logger(DatabaseConnectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly externalPostgres: ExternalPostgresService,
    private readonly connectionSecrets: ConnectionSecretService
  ) {}

  async findAll(): Promise<DatabaseConnection[]> {
    const connections = await this.prisma.databaseConnection.findMany({
      orderBy: { createdAt: "desc" }
    });

    return connections.map((connection) => this.toPublicConnection(connection));
  }

  async findOne(id: string): Promise<DatabaseConnection> {
    return this.toPublicConnection(await this.findRawById(id));
  }

  async findRawById(id: string): Promise<DatabaseConnectionModel> {
    const connection = await this.prisma.databaseConnection.findUnique({ where: { id } });
    if (!connection) {
      throw new NotFoundException("Database connection not found");
    }

    return connection;
  }

  async create(dto: CreateDatabaseConnectionDto): Promise<DatabaseConnection> {
    const connection = await this.prisma.databaseConnection.create({
      data: {
        name: dto.name,
        host: dto.host,
        port: dto.port,
        database: dto.database,
        username: dto.username,
        password: this.connectionSecrets.protectForStorage(dto.password),
        sslMode: this.resolveSslMode(dto.sslMode, dto.ssl)
      }
    });

    return this.toPublicConnection(connection);
  }

  async update(id: string, dto: UpdateDatabaseConnectionDto): Promise<DatabaseConnection> {
    await this.findRawById(id);
    const { password, ssl, sslMode, ...rest } = dto;

    const connection = await this.prisma.databaseConnection.update({
      where: { id },
      data: {
        ...rest,
        ...(sslMode !== undefined || ssl !== undefined ? { sslMode: this.resolveSslMode(sslMode, ssl) } : {}),
        ...(password && password.trim().length > 0
          ? {
              password: this.connectionSecrets.protectForStorage(password)
            }
          : {})
      }
    });

    return this.toPublicConnection(connection);
  }

  async remove(id: string) {
    await this.findRawById(id);
    await this.prisma.databaseConnection.delete({ where: { id } });
    return { ok: true };
  }

  async testById(id: string) {
    const connection = await this.findRawById(id);
    return this.runConnectionTest(connection);
  }

  async test(dto: CreateDatabaseConnectionDto) {
    return this.runConnectionTest({
      host: dto.host,
      port: dto.port,
      database: dto.database,
      username: dto.username,
      password: dto.password,
      sslMode: this.resolveSslMode(dto.sslMode, dto.ssl)
    });
  }

  private async runConnectionTest(connection: {
    host: string;
    port: number;
    database: string;
    username: string;
    password: string;
    sslMode?: string | null;
  }) {
    const startedAt = Date.now();
    try {
      await this.externalPostgres.testConnection(connection);
      return { ok: true, elapsedMs: Date.now() - startedAt };
    } catch (error) {
      this.logger.error(
        `Falha técnica ao testar conexão PostgreSQL: ${technicalErrorMessage(error)}`,
        technicalErrorStack(error)
      );
      throw new ServiceUnavailableException(
        "Não foi possível conectar ao PostgreSQL. Verifique host, porta, banco, usuário, senha e SSL."
      );
    }
  }

  toPublicConnection(connection: DatabaseConnectionModel): DatabaseConnection {
    const sslMode = this.toPublicSslMode(connection.sslMode);
    return {
      id: connection.id,
      name: connection.name,
      host: connection.host,
      port: connection.port,
      database: connection.database,
      username: connection.username,
      sslMode,
      ssl: Boolean(sslMode && sslMode !== "disable"),
      passwordSet: this.connectionSecrets.isSet(connection.password),
      passwordMasked: this.connectionSecrets.maskedValue(connection.password),
      createdAt: connection.createdAt.toISOString(),
      updatedAt: connection.updatedAt.toISOString()
    };
  }

  private resolveSslMode(sslMode?: DatabaseSslMode | null, ssl?: boolean): DatabaseSslMode | null {
    if (sslMode !== undefined) {
      return sslMode;
    }

    if (ssl !== undefined) {
      return ssl ? "require" : null;
    }

    return null;
  }

  private toPublicSslMode(value: string | null): DatabaseSslMode | null {
    return value === "disable" || value === "prefer" || value === "require" ? value : null;
  }
}
