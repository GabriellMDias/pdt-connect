import { Injectable, UnauthorizedException, Optional } from "@nestjs/common";
import { BackupCoordinationService } from '../../backup/backup-coordination.service';
import { randomBytes, createHash } from "crypto";
import { Interval } from "@nestjs/schedule";
import { PrismaService } from "../../db/prisma/prisma.service";
import {
  IntegrationClientService,
  hashCredential,
} from "./integration-client.service";
import {
  IntegrationAuthorizationDto,
  IntegrationTokenDto,
} from "./integration.dto";

export const INTEGRATION_CODE_SECONDS = 60;
export const INTEGRATION_TOKEN_SECONDS = 300;

@Injectable()
export class IntegrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: IntegrationClientService,
    @Optional() private readonly coordination?: BackupCoordinationService,
  ) {}

  private async activeUser(userId: number, credentialVersion?: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        identitySubject: true,
        name: true,
        email: true,
        activeStatus: true,
        mobileEnabled: true,
        codigoUsuarioVrMaster: true,
        credentialVersion: true,
        UserPermission: {
          where: { permission: { active: true } },
          select: {
            storeId: true,
            permission: { select: { code: true, useStorePermission: true } },
          },
        },
      },
    });
    if (
      !user ||
      !user.activeStatus ||
      user.codigoUsuarioVrMaster == null ||
      (credentialVersion !== undefined &&
        credentialVersion !== user.credentialVersion)
    ) {
      throw new UnauthorizedException("Identidade indisponível.");
    }
    return user;
  }

  async authorize(userId: number, dto: IntegrationAuthorizationDto) {
    this.clients.authorizeRequest(dto);
    const user = await this.activeUser(userId);
    const code = randomBytes(32).toString("base64url");
    await this.prisma.integrationSession.create({
      data: {
        codeHash: hashCredential(code),
        clientId: dto.client_id,
        redirectUri: dto.redirect_uri,
        codeChallenge: dto.code_challenge,
        userId: user.id,
        credentialVersion: user.credentialVersion,
        codeExpiresAt: new Date(Date.now() + INTEGRATION_CODE_SECONDS * 1000),
      },
    });
    const callback = new URL(dto.redirect_uri);
    callback.searchParams.set("code", code);
    callback.searchParams.set("state", dto.state);
    callback.searchParams.set("iss", this.clients.issuer);
    return { redirectUrl: callback.toString() };
  }

  async exchange(clientId: string, dto: IntegrationTokenDto) {
    const session = await this.prisma.integrationSession.findUnique({
      where: { codeHash: hashCredential(dto.code) },
    });
    const now = new Date();
    const challenge = createHash("sha256")
      .update(dto.code_verifier)
      .digest("base64url");
    if (
      !session ||
      session.clientId !== clientId ||
      session.redirectUri !== dto.redirect_uri ||
      session.codeChallenge !== challenge ||
      session.consumedAt ||
      session.codeExpiresAt <= now
    ) {
      throw new UnauthorizedException("Código de integração inválido.");
    }
    await this.activeUser(session.userId, session.credentialVersion);
    const accessToken = randomBytes(32).toString("base64url");
    const updated = await this.prisma.integrationSession.updateMany({
      where: {
        id: session.id,
        consumedAt: null,
        codeExpiresAt: { gt: new Date() },
      },
      data: {
        consumedAt: now,
        accessTokenHash: hashCredential(accessToken),
        tokenExpiresAt: new Date(Date.now() + INTEGRATION_TOKEN_SECONDS * 1000),
      },
    });
    if (updated.count !== 1)
      throw new UnauthorizedException("Código de integração inválido.");
    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: INTEGRATION_TOKEN_SECONDS,
      scope: "identity:read",
    };
  }

  private async tokenSession(clientId: string, authorization?: string) {
    const match = /^Bearer ([a-zA-Z0-9_-]{43})$/i.exec(authorization ?? "");
    if (!match)
      throw new UnauthorizedException("Token de integração inválido.");
    const session = await this.prisma.integrationSession.findUnique({
      where: { accessTokenHash: hashCredential(match[1]) },
    });
    if (
      !session ||
      session.clientId !== clientId ||
      !session.consumedAt ||
      !session.tokenExpiresAt ||
      session.tokenExpiresAt <= new Date()
    ) {
      throw new UnauthorizedException("Token de integração inválido.");
    }
    return session;
  }

  async identity(clientId: string, authorization?: string) {
    const session = await this.tokenSession(clientId, authorization);
    const user = await this.activeUser(
      session.userId,
      session.credentialVersion,
    );
    const grants = new Map<
      string,
      {
        code: string;
        global: boolean;
        stores: number[];
        useStorePermission: boolean;
      }
    >();
    for (const row of user.UserPermission) {
      const grant = grants.get(row.permission.code) ?? {
        code: row.permission.code,
        global: false,
        stores: [],
        useStorePermission: row.permission.useStorePermission,
      };
      if (row.storeId === null) grant.global = true;
      else if (!grant.stores.includes(row.storeId))
        grant.stores.push(row.storeId);
      grants.set(grant.code, grant);
    }
    return {
      contractVersion: 1,
      issuer: this.clients.issuer,
      subject: user.identitySubject,
      audience: clientId,
      authenticated: true,
      evaluatedAt: new Date().toISOString(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        activeStatus: user.activeStatus,
        mobileEnabled: user.mobileEnabled,
        codigoUsuarioVrMaster: user.codigoUsuarioVrMaster,
      },
      authorization: {
        superAdmin: user.id === 0,
        permissions:
          user.id === 0
            ? [
                {
                  code: "*",
                  global: true,
                  stores: [],
                  useStorePermission: false,
                },
              ]
            : Array.from(grants.values())
                .sort((a, b) => a.code.localeCompare(b.code))
                .map((grant) => ({
                  ...grant,
                  stores: grant.stores.sort((a, b) => a - b),
                })),
      },
    };
  }

  async revoke(clientId: string, authorization?: string) {
    const session = await this.tokenSession(clientId, authorization);
    await this.prisma.integrationSession.deleteMany({
      where: { id: session.id, clientId },
    });
    return { revoked: true };
  }

  @Interval(60 * 60 * 1000)
  async pruneExpiredSessions() {
    if (!this.clients.enabled) return;
    const action = () => this.deleteExpiredSessions();
    return this.coordination ? this.coordination.withShared(action) : action();
  }

  private async deleteExpiredSessions() {
    const now = new Date();
    await this.prisma.integrationSession.deleteMany({
      where: {
        OR: [
          { consumedAt: null, codeExpiresAt: { lt: now } },
          { tokenExpiresAt: { lt: now } },
        ],
      },
    });
  }
}
