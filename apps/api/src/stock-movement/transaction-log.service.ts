import { Injectable } from "@nestjs/common";
import { LogTransactionInput, QueryExecutor } from "./stock-movement.types";
import { TerminalIpResolverService } from "./terminal-ip-resolver.service";

@Injectable()
export class TransactionLogService {
  constructor(
    private readonly terminalIpResolver: TerminalIpResolverService = new TerminalIpResolverService(),
  ) {}

  async register(
    input: LogTransactionInput,
    client: QueryExecutor,
  ): Promise<void> {
    const ipTerminal = this.normalizeIpTerminal(input.ipTerminal);
    const referenceId = input.referenceId ?? input.productId;

    await client.query(
      `
        INSERT INTO logtransacao (
          id_loja,
          referencia,
          id_formulario,
          id_tipotransacao,
          observacao,
          datahora,
          id_usuario,
          datamovimento,
          ipterminal,
          versao,
          id_referencia,
          alteracao
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          CURRENT_TIMESTAMP,
          $6,
          COALESCE($11::date, CURRENT_DATE),
          $7,
          COALESCE($10, (SELECT versao FROM versao WHERE id_programa = 0 LIMIT 1), 'MOBILE'),
          $8,
          $9
        )
      `,
      [
        input.storeId,
        input.productId,
        input.formId,
        input.transactionTypeId,
        input.observation ?? "",
        input.codigoUsuarioVrMaster,
        ipTerminal,
        referenceId,
        input.alteracao === undefined ? "" : input.alteracao,
        input.version ?? null,
        input.movementDate ?? null,
      ],
    );
  }

  private normalizeIpTerminal(value?: string | null): string {
    const terminal = value?.trim();
    if (terminal) {
      return this.terminalIpResolver.formatIpTerminal(terminal);
    }

    return this.terminalIpResolver.resolve();
  }
}
