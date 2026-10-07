import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { IntegrationClientService } from "src/auth/integrations/integration-client.service";
import { ParametersService } from "src/config/parameters/parameters.service";

export type IaMnsHostConfig = {
  /** Origem exata do IA-MNS; a tela só troca mensagens com ela. */
  origin: string;
  /** Superfície do IA-MNS feita para ser exibida dentro do PDT Connect. */
  embedUrl: string;
  /** Cliente e callback fixos usados no código de autorização (nunca vindos do IA-MNS). */
  clientId: string;
  redirectUri: string;
};

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const NOT_CONFIGURED =
  "O IA-MNS ainda não foi configurado nos parâmetros do PDT Connect.";

/**
 * Configuração da tela IA-MNS, lida dos parâmetros do grupo IA-MNS. A tela apenas
 * hospeda o frontend do IA-MNS e responde ao pedido de identidade com o fluxo de
 * código existente (guides/integration-identity.md); nenhuma regra do IA-MNS fica aqui.
 */
@Injectable()
export class IaMnsService {
  constructor(
    private readonly parameters: ParametersService,
    private readonly clients: IntegrationClientService,
  ) {}

  async host(): Promise<IaMnsHostConfig> {
    const [url, clientId, redirectUri] = await Promise.all([
      this.text("IA_MNS_URL"),
      this.text("IA_MNS_CLIENT_ID"),
      this.text("IA_MNS_REDIRECT_URI"),
    ]);
    const origin = exactOrigin(url);
    if (!origin || !clientId || !redirectUri) {
      throw new ServiceUnavailableException(NOT_CONFIGURED);
    }
    if (!this.clients.isRegistered(clientId, redirectUri)) {
      throw new ServiceUnavailableException(
        "O cliente IA-MNS dos parâmetros não está cadastrado em PDT_IDENTITY_CLIENTS.",
      );
    }
    return { origin, embedUrl: `${origin}/embed/pdt`, clientId, redirectUri };
  }

  private async text(code: string): Promise<string> {
    try {
      const { value } = await this.parameters.getRawEffectiveByCode<string>(code);
      return typeof value === "string" ? value.trim() : "";
    } catch {
      return "";
    }
  }
}

/** HTTPS, ou HTTP somente em loopback para desenvolvimento local. */
export function exactOrigin(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const allowed =
    url.protocol === "https:" ||
    (url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname));
  return allowed && url.origin === value ? value : null;
}
