import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, timingSafeEqual } from "crypto";
import { IntegrationAuthorizationDto } from "./integration.dto";

export const hashCredential = (value: string) =>
  createHash("sha256").update(value).digest("hex");

interface IntegrationClient {
  id: string;
  name: string;
  secretSha256: string;
  redirectUris: string[];
}

@Injectable()
export class IntegrationClientService {
  readonly issuer: string;
  private readonly clients: IntegrationClient[];

  get enabled() {
    return this.clients.length > 0;
  }

  constructor(config: ConfigService) {
    const raw = config.get<string>("PDT_IDENTITY_CLIENTS");
    this.issuer = config.get<string>("PDT_IDENTITY_ISSUER") ?? "";
    if (!raw) {
      this.clients = [];
      return;
    }
    try {
      const clients: unknown = JSON.parse(raw);
      if (!Array.isArray(clients) || clients.length > 100) throw new Error();
      this.requireHttps(this.issuer);
      const ids = new Set<string>();
      for (const client of clients as IntegrationClient[]) {
        if (
          !client ||
          typeof client.id !== "string" ||
          !/^[a-zA-Z0-9_-]{1,64}$/.test(client.id) ||
          ids.has(client.id) ||
          typeof client.name !== "string" ||
          !client.name.trim() ||
          typeof client.secretSha256 !== "string" ||
          !/^[a-f0-9]{64}$/.test(client.secretSha256) ||
          !Array.isArray(client.redirectUris) ||
          client.redirectUris.length === 0
        )
          throw new Error();
        client.redirectUris.forEach((uri) => this.requireHttps(uri));
        ids.add(client.id);
      }
      this.clients = clients as IntegrationClient[];
    } catch {
      // Não imprime configuração, hashes ou segredos nos diagnósticos.
      throw new Error(
        "Configuração PDT_IDENTITY_CLIENTS/PDT_IDENTITY_ISSUER inválida.",
      );
    }
  }

  private requireHttps(value: string) {
    if (typeof value !== "string" || value.length > 2048) throw new Error();
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash) {
      throw new Error();
    }
  }

  authorizeRequest(dto: IntegrationAuthorizationDto) {
    const client = this.clients.find((item) => item.id === dto.client_id);
    if (!client || !client.redirectUris.includes(dto.redirect_uri)) {
      throw new BadRequestException("Solicitação de integração inválida.");
    }
    return {
      clientId: client.id,
      clientName: client.name,
      issuer: this.issuer,
    };
  }

  /** Consumidor e callback cadastrados, comparados literalmente como em authorizeRequest. */
  isRegistered(clientId: string, redirectUri: string): boolean {
    return this.clients.some(
      (item) => item.id === clientId && item.redirectUris.includes(redirectUri),
    );
  }

  authenticate(id: unknown, secret: unknown): string {
    const client = this.clients.find((item) => item.id === id);
    if (
      typeof secret !== "string" ||
      secret.length < 32 ||
      secret.length > 256
    ) {
      throw new UnauthorizedException("Cliente de integração inválido.");
    }
    const digest = Buffer.from(hashCredential(secret), "hex");
    const expected = Buffer.from(client?.secretSha256 ?? "0".repeat(64), "hex");
    if (!timingSafeEqual(digest, expected) || !client) {
      throw new UnauthorizedException("Cliente de integração inválido.");
    }
    return client.id;
  }
}
