import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { PgService } from "src/db/pg/pg.service";
import { PrismaService } from "src/db/prisma/prisma.service";
import { FluxoMensalQueryDto } from "./dto/fluxo-mensal.query.dto";
import {
  CASH_SALE_FORECAST_QUERY,
  CONVENIADO_FECHAMENTO_CONFIG_QUERY,
  FLUXO_CAIXA_CONFIG_QUERY,
  INITIAL_BALANCE_ACCOUNTS_QUERY,
  MONTHLY_FLOW_DETAIL_QUERY,
} from "./fluxo-mensal.queries";
import {
  buildFluxoMensalResponse,
  parseIsoDateOnly,
} from "./fluxo-mensal.transform";
import {
  FluxoMensalForecastRawRow,
  FluxoMensalInitialBalanceRawRow,
  FluxoMensalRawRow,
} from "./fluxo-mensal.types";

const PERMISSION_CODE = "fluxo-mensal:consultar";

@Injectable()
export class FinanceiroFluxoMensalService {
  private readonly logger = new Logger(FinanceiroFluxoMensalService.name);

  constructor(
    private readonly pg: PgService,
    private readonly prisma: PrismaService,
  ) {}

  async run(userId: number, dto: FluxoMensalQueryDto) {
    this.validateDateRange(dto.initialDate, dto.finalDate);
    const storeIds = this.normalizeStoreIds(
      dto.storeIds?.length ? dto.storeIds : dto.storeId ? [dto.storeId] : [],
    );
    await this.assertStorePermission(userId, storeIds);

    try {
      const [, , initialBalanceResult, flowResult, forecastResult] =
        await Promise.all([
          // Consultas preservadas para manter paridade com a abertura do relatório
          // nativo do VRMaster. O SQL capturado não usa essas configurações para
          // adicionar filtros em convênios/contratos, portanto o relatório abaixo
          // mantém essa mesma regra.
          this.pg.query(CONVENIADO_FECHAMENTO_CONFIG_QUERY),
          this.pg.query(FLUXO_CAIXA_CONFIG_QUERY),
          this.pg.query<FluxoMensalInitialBalanceRawRow, [string, number[]]>(
            INITIAL_BALANCE_ACCOUNTS_QUERY,
            [dto.initialDate, storeIds],
          ),
          this.pg.query<FluxoMensalRawRow, [string, string, number[]]>(
            MONTHLY_FLOW_DETAIL_QUERY,
            [dto.initialDate, dto.finalDate, storeIds],
          ),
          this.pg.query<FluxoMensalForecastRawRow, [string, number[]]>(
            CASH_SALE_FORECAST_QUERY,
            [dto.initialDate, storeIds],
          ),
        ]);

      return buildFluxoMensalResponse({
        storeIds,
        initialDate: dto.initialDate,
        finalDate: dto.finalDate,
        initialBalanceRows: initialBalanceResult.rows,
        flowRows: flowResult.rows,
        forecastRows: forecastResult.rows,
      });
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }

      this.logger.error(
        "Database query failed at fluxo mensal report",
        error instanceof Error ? error.stack : String(error),
      );
      throw new InternalServerErrorException(
        "Falha ao gerar relatorio Fluxo Mensal. Tente novamente mais tarde.",
      );
    }
  }

  private validateDateRange(initialDate: string, finalDate: string) {
    const start = parseIsoDateOnly(initialDate);
    const end = parseIsoDateOnly(finalDate);

    if (!start || !end) {
      throw new BadRequestException("Data invalida. Use o formato YYYY-MM-DD.");
    }

    if (start.getTime() > end.getTime()) {
      throw new BadRequestException(
        "finalDate deve ser maior ou igual a initialDate.",
      );
    }
  }

  private normalizeStoreIds(storeIds: number[]) {
    const normalized = [...new Set(storeIds)].sort(
      (left, right) => left - right,
    );

    if (normalized.length === 0) {
      throw new BadRequestException("Informe pelo menos uma loja.");
    }

    return normalized;
  }

  private async assertStorePermission(userId: number, storeIds: number[]) {
    if (userId === 0) {
      return;
    }

    if (!Number.isInteger(userId) || userId < 0) {
      throw new ForbiddenException("Usuario invalido.");
    }

    const grants = await this.prisma.userPermission.findMany({
      where: {
        userId,
        permission: { code: PERMISSION_CODE },
      },
      select: { storeId: true },
    });

    if (grants.some((grant) => grant.storeId === null)) {
      return;
    }

    const allowedStores = new Set(
      grants
        .map((grant) => grant.storeId)
        .filter(
          (grantedStoreId): grantedStoreId is number =>
            typeof grantedStoreId === "number",
        ),
    );

    const deniedStores = storeIds.filter(
      (storeId) => !allowedStores.has(storeId),
    );

    if (deniedStores.length > 0) {
      throw new ForbiddenException(
        `Voce nao tem permissao para consultar as lojas: ${deniedStores.join(", ")}.`,
      );
    }
  }
}
