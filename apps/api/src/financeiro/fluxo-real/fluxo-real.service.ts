import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { PgService } from "src/db/pg/pg.service";
import { PrismaService } from "src/db/prisma/prisma.service";
import { parseIsoDateOnly } from "../fluxo-mensal/fluxo-mensal.transform";
import { loadPayments } from "./fluxo-real.payments";
import { loadReceipts } from "./fluxo-real.receipts";
import { buildFlow } from "./fluxo-real.transform";
import type {
  FluxoFilters,
  FluxoRealResponse,
  OpeningAccount,
} from "./fluxo-real.types";

// Mesmo corte do Fluxo Mensal, preservando as contas sem histórico e a
// situação individual para que a abertura parcial não pareça definitiva.
const OPENING_QUERY = `
SELECT bc.id::text AS id, bc.id_loja AS "storeId",
       lpad(b.id::text, 3, '0') || ' - ' || b.descricao AS bank,
       to_char(cb.data, 'YYYY-MM-DD') AS date,
       coalesce(cb.id_situacaoconciliacaobancaria = 1, false) AS finalized,
       (cb.saldo * 100)::bigint AS balance
FROM bancoconta bc
JOIN banco b ON b.id = bc.id_banco
LEFT JOIN LATERAL (
  SELECT c.data, c.saldo, c.id_situacaoconciliacaobancaria
  FROM conciliacaobancaria c
  WHERE c.id_banco = bc.id_banco AND c.agencia = bc.agencia AND c.conta = bc.conta
    AND c.data < $1::date
  ORDER BY c.data DESC LIMIT 1
) cb ON true
WHERE bc.fluxocaixa AND bc.id_loja = ANY($2::int[])
ORDER BY bc.id_loja, bc.id_banco, bc.id
`;

const saoPaulo = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
});

@Injectable()
export class FluxoRealService {
  private readonly logger = new Logger(FluxoRealService.name);

  constructor(
    private readonly pg: PgService,
    private readonly prisma: PrismaService,
  ) {}

  async run(userId: number, input: FluxoFilters): Promise<FluxoRealResponse> {
    const start = parseIsoDateOnly(input.initialDate);
    const end = parseIsoDateOnly(input.finalDate);
    const now = new Date();
    const today = saoPaulo.format(now);
    if (!start || !end || start > end || input.finalDate > today) {
      throw new BadRequestException(
        "Informe um período válido, sem datas futuras.",
      );
    }
    if (end.getTime() - start.getTime() >= 93 * 86400000) {
      throw new BadRequestException("Consulte até 93 dias por vez.");
    }
    const storeIds = [...new Set(input.storeIds)].sort((a, b) => a - b);
    if (!storeIds.length)
      throw new BadRequestException("Informe pelo menos uma loja.");
    const stores = await this.authorize(userId, storeIds);
    const { initialDate, finalDate } = input;
    const params: [string, string, number[]] = [
      initialDate,
      finalDate,
      storeIds,
    ];

    try {
      const movements = await this.pg.transaction(async (client) => {
        await client.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY",
        );
        await client.query("SET LOCAL statement_timeout = '30s'");
        await client.query("SET LOCAL TIME ZONE 'America/Sao_Paulo'");
        const { rows: accounts } = await client.query<OpeningAccount>(
          OPENING_QUERY,
          [initialDate, storeIds],
        );
        const payments = await loadPayments(client, params);
        const receipts = await loadReceipts(client, params);
        return { accounts, payments, receipts };
      });
      return buildFlow(
        {
          filters: { initialDate, finalDate, storeIds },
          queriedAt: now.toISOString(),
          stores,
          ...movements,
        },
        today,
      );
    } catch {
      // Não propagar SQL, parâmetros ou dados do ERP para logs e respostas.
      this.logger.error("Falha na leitura do Fluxo de Caixa Real.");
      throw new InternalServerErrorException(
        "Não foi possível consultar o fluxo de caixa. Tente novamente.",
      );
    }
  }

  private async authorize(userId: number, storeIds: number[]) {
    if (!Number.isSafeInteger(userId) || userId < 0)
      throw new ForbiddenException();
    if (userId !== 0) {
      const grants = await this.prisma.userPermission.findMany({
        where: {
          userId,
          permission: { code: "fluxo-real:consultar", active: true },
        },
        select: { storeId: true },
      });
      const allowed = new Set(grants.map((row) => row.storeId));
      if (!allowed.has(null) && storeIds.some((id) => !allowed.has(id))) {
        throw new ForbiddenException(
          "Sem acesso a todas as lojas selecionadas.",
        );
      }
    }
    const stores = await this.prisma.store.findMany({
      where: { id: { in: storeIds }, activeStatus: true },
      select: { id: true, storeName: true, description: true },
      orderBy: { id: "asc" },
    });
    if (stores.length !== storeIds.length)
      throw new BadRequestException(
        "Selecione apenas lojas ativas cadastradas.",
      );
    return stores.map(({ id, storeName, description }) => ({
      id,
      name: storeName?.trim() || description?.trim() || "Loja " + id,
    }));
  }
}
