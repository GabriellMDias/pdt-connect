import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PoolClient } from "pg";
import { PgService } from "src/db/pg/pg.service";
import { PrismaService } from "src/db/prisma/prisma.service";
import { FiscalIntegrationStatusService } from "src/fiscal/integration/fiscal-integration-status.service";
import { StockMovementService } from "src/stock-movement/stock-movement.service";
import { TransactionLogService } from "src/stock-movement/transaction-log.service";
import {
  STOCK_CONSUMPTION_REVERSE_PERMISSION,
  STOCK_CONSUMPTION_VIEW_PERMISSION,
} from "./consumo.permissions";
import { ListConsumptionProductsQueryDto } from "./dto/list-consumption-products.query.dto";
import { ListConsumptionTypesQueryDto } from "./dto/list-consumption-types.query.dto";
import { ListConsumptionsQueryDto } from "./dto/list-consumptions.query.dto";

export type MobileConsumptionReasonItem = {
  id: number;
  description: string;
  activeStatus: boolean;
};

export type ConsumptionLookupItem = {
  id: number;
  description: string;
};

export type ConsumptionRow = {
  id: number;
  productId: number;
  productDescription: string;
  productStoreStatusId: number;
  type: string;
  date: string;
  quantity: number;
  averageCostWithTax: number;
  totalCost: number;
  storeId: number;
  observation: string;
  invoiceOutId: number | null;
};

export type PaginatedConsumptionRows = {
  items: ConsumptionRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type ReverseConsumptionSuccess = {
  consumptionId: number;
  productId: number;
  productDescription: string;
  storeId: number;
  date: string;
  quantity: number;
};

export type ReverseConsumptionError = {
  consumptionId: number;
  productId?: number;
  productDescription?: string;
  storeId?: number;
  date?: string;
  message: string;
};

export type ReverseConsumptionResponse = {
  total: number;
  successCount: number;
  errorCount: number;
  successes: ReverseConsumptionSuccess[];
  errors: ReverseConsumptionError[];
};

export type ReverseConsumptionsInput = {
  userId: number;
  codigoUsuarioVrMaster: number;
  consumptionIds: number[];
};

export type RegisterMobileConsumptionEntryInput = {
  storeId: number;
  productId: number;
  reasonId: number;
  signedQuantity: number;
  totalQuantity: number;
  quantityInput: number;
  packageCount: number;
  codigoUsuarioVrMaster: number;
};

type QueryExecutor = Pick<PoolClient, "query"> | PgService;

type ConsumptionReasonRow = {
  id: number;
  descricao: string;
  emitenota: boolean | null;
};

type ConsumptionProductRow = {
  id: number;
  description: string;
  barcode: string | null;
  active_status: boolean;
  stock_quantity: number | null;
  cost_without_tax: number | null;
  cost_with_tax: number | null;
  average_cost_without_tax: number | null;
  average_cost_with_tax: number | null;
  credit_tax_id: number | null;
  credit_pis_cofins_type_id: number | null;
  piscofins: number | null;
  ipi_value: number | null;
  icms_substitution_value: number | null;
  pis_cofins_base_value: number | null;
  pis_value: number | null;
  cofins_value: number | null;
};

type ConsumptionListRow = {
  id: number;
  product_id: number;
  product_description: string;
  product_store_status_id: number;
  type: string;
  date: string;
  quantity: number | null;
  average_cost_with_tax: number | null;
  total_cost: number | null;
  store_id: number;
  observation: string | null;
  invoice_out_id: number | null;
};

type ReverseConsumptionRow = {
  id: number;
  store_id: number;
  product_id: number;
  product_description: string;
  date: string;
  quantity: number | null;
  consumption_type_id: number;
  consumption_type_description: string;
  invoice_out_id: number | null;
};

type ProductComplementForReverseRow = {
  id: number;
  product_store_status_id: number | null;
  stock_quantity: number | null;
  cost_without_tax: number | null;
  cost_with_tax: number | null;
  average_cost_without_tax: number | null;
  average_cost_with_tax: number | null;
};

class ReverseConsumptionItemError extends Error {
  constructor(
    message: string,
    readonly details: Omit<ReverseConsumptionError, "message">,
  ) {
    super(message);
  }
}

@Injectable()
export class ConsumoService {
  constructor(
    private readonly pg: PgService,
    private readonly prisma: PrismaService,
    private readonly fiscalIntegrationStatusService: FiscalIntegrationStatusService,
    private readonly stockMovementService: StockMovementService,
    private readonly transactionLogService: TransactionLogService,
  ) {}

  async listConsumptionTypes(
    dto: ListConsumptionTypesQueryDto,
    client: QueryExecutor = this.pg,
  ): Promise<ConsumptionLookupItem[]> {
    const search = dto.search?.trim() || null;
    const numericSearch = search && /^\d+$/.test(search) ? Number(search) : null;
    const likeSearch = search ? `%${search}%` : null;

    const response = await client.query<ConsumptionLookupItem>(
      `
        SELECT
          tc.id,
          tc.descricao AS description
        FROM tipoconsumo tc
        WHERE tc.id_situacaocadastro = 1
          AND (
            $1::text IS NULL
            OR tc.id = $2::int
            OR tc.descricao ILIKE $3::text
          )
        ORDER BY
          CASE WHEN $2::int IS NOT NULL AND tc.id = $2::int THEN 0 ELSE 1 END,
          tc.descricao ASC,
          tc.id ASC
        LIMIT $4::int
      `,
      [search, numericSearch, likeSearch, dto.limit],
    );

    return response.rows.map((row) => ({
      id: Number(row.id),
      description: row.description,
    }));
  }

  async listConsumptionProducts(
    dto: ListConsumptionProductsQueryDto,
    client: QueryExecutor = this.pg,
  ): Promise<ConsumptionLookupItem[]> {
    const search = dto.search?.trim() || null;
    const numericSearch = search && /^\d+$/.test(search) ? Number(search) : null;
    const likeSearch = search ? `%${search}%` : null;

    const response = await client.query<ConsumptionLookupItem>(
      `
        SELECT
          p.id,
          p.descricaocompleta AS description
        FROM produto p
        WHERE (
          $1::text IS NULL
          OR p.id = $2::int
          OR p.descricaocompleta ILIKE $3::text
        )
        ORDER BY
          CASE WHEN $2::int IS NOT NULL AND p.id = $2::int THEN 0 ELSE 1 END,
          p.descricaocompleta ASC,
          p.id ASC
        LIMIT $4::int
      `,
      [search, numericSearch, likeSearch, dto.limit],
    );

    return response.rows.map((row) => ({
      id: Number(row.id),
      description: row.description,
    }));
  }

  async listConsumptions(
    userId: number,
    dto: ListConsumptionsQueryDto,
  ): Promise<PaginatedConsumptionRows> {
    this.validateDateRange(dto.initialDate, dto.finalDate);

    const storeIds = await this.resolveAllowedStoreIds(
      userId,
      this.normalizeIds(dto.storeIds),
      STOCK_CONSUMPTION_VIEW_PERMISSION,
    );

    const params: unknown[] = [dto.initialDate, dto.finalDate];
    const where = [
      "c.data BETWEEN $1::date AND $2::date",
      "c.quantidade > 0",
    ];

    if (storeIds) {
      params.push(storeIds);
      where.push(`c.id_loja = ANY($${params.length}::int[])`);
    }

    if (dto.consumptionTypeId) {
      params.push(dto.consumptionTypeId);
      where.push(`c.id_tipoconsumo = $${params.length}::int`);
    }

    if (dto.productId) {
      params.push(dto.productId);
      where.push(`c.id_produto = $${params.length}::int`);
    }

    const whereSql = where.join("\n          AND ");
    const countResponse = await this.pg.query<{ total: number }>(
      `
        SELECT COUNT(*)::int AS total
        FROM consumo c
        JOIN tipoconsumo tc ON tc.id = c.id_tipoconsumo
        JOIN produto p ON p.id = c.id_produto
        JOIN produtocomplemento pc
          ON pc.id_produto = p.id
         AND pc.id_loja = c.id_loja
        WHERE ${whereSql}
      `,
      params,
    );

    const page = dto.page;
    const pageSize = dto.pageSize;
    const offset = (page - 1) * pageSize;
    const dataParams = [...params, pageSize, offset];

    const response = await this.pg.query<ConsumptionListRow>(
      `
        SELECT
          c.id,
          c.id_produto AS product_id,
          p.descricaocompleta AS product_description,
          pc.id_situacaocadastro AS product_store_status_id,
          tc.descricao AS type,
          to_char(c.data::date, 'YYYY-MM-DD') AS date,
          c.quantidade AS quantity,
          c.customediocomimposto AS average_cost_with_tax,
          (c.quantidade * c.customediocomimposto) AS total_cost,
          c.id_loja AS store_id,
          c.observacao AS observation,
          c.id_notasaida AS invoice_out_id
        FROM consumo c
        JOIN tipoconsumo tc ON tc.id = c.id_tipoconsumo
        JOIN produto p ON p.id = c.id_produto
        JOIN produtocomplemento pc
          ON pc.id_produto = p.id
         AND pc.id_loja = c.id_loja
        WHERE ${whereSql}
        ORDER BY c.data DESC, c.id DESC
        LIMIT $${dataParams.length - 1}::int
        OFFSET $${dataParams.length}::int
      `,
      dataParams,
    );

    return {
      items: response.rows.map((row) => this.mapConsumptionListRow(row)),
      total: Number(countResponse.rows[0]?.total ?? 0),
      page,
      pageSize,
    };
  }

  async reverseConsumptions(
    input: ReverseConsumptionsInput,
  ): Promise<ReverseConsumptionResponse> {
    if (
      !Number.isInteger(input.codigoUsuarioVrMaster) ||
      input.codigoUsuarioVrMaster <= 0
    ) {
      throw new BadRequestException(
        "Usuario autenticado sem codigo Usuario VRMaster vinculado.",
      );
    }

    const successes: ReverseConsumptionSuccess[] = [];
    const errors: ReverseConsumptionError[] = [];

    for (const consumptionId of input.consumptionIds) {
      try {
        const success = await this.pg.transaction((client) =>
          this.reverseSingleConsumption(
            consumptionId,
            input.userId,
            input.codigoUsuarioVrMaster,
            client,
          ),
        );
        successes.push(success);
      } catch (error) {
        errors.push(this.toReverseConsumptionError(consumptionId, error));
      }
    }

    return {
      total: input.consumptionIds.length,
      successCount: successes.length,
      errorCount: errors.length,
      successes,
      errors,
    };
  }

  async listReasonsForMobile(
    client: QueryExecutor = this.pg,
  ): Promise<MobileConsumptionReasonItem[]> {
    const query = `
      SELECT
        tc.id,
        tc.descricao AS description,
        case when tc.id_situacaocadastro = 1 then true else false end AS "activeStatus"
      FROM tipoconsumo tc
      ORDER BY tc.descricao ASC, tc.id ASC
    `;

    const response = await client.query<MobileConsumptionReasonItem>(query);
    return response.rows.map((row) => ({
      id: Number(row.id),
      description: row.description,
      activeStatus: Boolean(row.activeStatus),
    }));
  }

  async registerMobileEntry(
    input: RegisterMobileConsumptionEntryInput,
    client: QueryExecutor = this.pg,
  ): Promise<{
    productId: number;
    reasonId: number;
    description: string;
    signedQuantity: number;
  }> {
    if (!Number.isFinite(input.signedQuantity) || input.signedQuantity === 0) {
      throw new BadRequestException(
        "Quantidade assinada invalida para o consumo.",
      );
    }

    if (!Number.isFinite(input.totalQuantity) || input.totalQuantity <= 0) {
      throw new BadRequestException(
        "Quantidade total invalida para o consumo.",
      );
    }

    const reasonResponse = await client.query<ConsumptionReasonRow>(
      `
        SELECT
          id,
          descricao,
          COALESCE(emitenota, false) AS emitenota
        FROM tipoconsumo
        WHERE id = $1
        LIMIT 1
      `,
      [input.reasonId],
    );
    const reason = reasonResponse.rows[0];

    if (!reason) {
      throw new NotFoundException(
        `Tipo de consumo ${input.reasonId} nao encontrado para processamento mobile.`,
      );
    }

    const productResponse = await client.query<ConsumptionProductRow>(
      `
        SELECT
          p.id,
          p.descricaocompleta AS description,
          pa.codigobarras::text AS barcode,
          (pc.id_situacaocadastro = 1) AS active_status,
          pc.estoque AS stock_quantity,
          pc.custosemimposto AS cost_without_tax,
          pc.custocomimposto AS cost_with_tax,
          pc.customediosemimposto AS average_cost_without_tax,
          pc.customediocomimposto AS average_cost_with_tax,
          prod_aliq.id_aliquotacreditocusto AS credit_tax_id,
          p.id_tipopiscofinscredito AS credit_pis_cofins_type_id,
          (tpc.valorpis + tpc.valorcofins)::numeric(11,2) AS piscofins,
          pc.valoripi AS ipi_value,
          pc.valoricmssubstituicao AS icms_substitution_value,
          (
            pc.customediocomimposto -
            ((pc.customediocomimposto * a.porcentagemfinal) / 100) +
            pc.valoripi
          )::numeric(11,4) AS pis_cofins_base_value,
          (
            (
              tpc.valorpis * (
                pc.customediocomimposto -
                ((pc.customediocomimposto * a.porcentagemfinal) / 100) +
                pc.valoripi
              )
            ) / 100
          )::numeric(11,4) AS pis_value,
          (
            (
              tpc.valorcofins * (
                pc.customediocomimposto -
                ((pc.customediocomimposto * a.porcentagemfinal) / 100) +
                pc.valoripi
              )
            ) / 100
          )::numeric(11,4) AS cofins_value
        FROM produto p
        JOIN produtocomplemento pc
          ON pc.id_produto = p.id
         AND pc.id_loja = $2
        LEFT JOIN produtoautomacao pa
          ON pa.id_produto = p.id
        JOIN produtoaliquota prod_aliq
          ON prod_aliq.id_produto = p.id
        JOIN aliquota a
          ON a.id = prod_aliq.id_aliquotacreditocusto
        JOIN tipopiscofins tpc
          ON tpc.id = p.id_tipopiscofinscredito
        WHERE p.id = $1
        ORDER BY pa.codigobarras NULLS LAST
        LIMIT 1
      `,
      [input.productId, input.storeId],
    );
    const product = productResponse.rows[0];

    if (!product || !product.active_status) {
      throw new NotFoundException(
        `Produto ${input.productId} nao encontrado ou inativo para a loja ${input.storeId}.`,
      );
    }

    const movementType = input.signedQuantity > 0 ? "add" : "remove";
    const absoluteQuantity = Math.abs(input.signedQuantity);
    await this.stockMovementService.applyMovement(
      {
        storeId: input.storeId,
        originalProductId: input.productId,
        codigoUsuarioVrMaster: input.codigoUsuarioVrMaster,
        movementTypeId: 11,
        quantity: absoluteQuantity,
        stockEntryType: movementType === "add" ? 1 : 0,
        updateCost: false,
        stockObservation: "PDT MOBILE CONSUMO",
      },
      client,
    );

    await this.transactionLogService.register(
      {
        storeId: input.storeId,
        productId: input.productId,
        formId: 9,
        transactionTypeId: 1,
        codigoUsuarioVrMaster: input.codigoUsuarioVrMaster,
        ipTerminal: "MOBILE-SYNC",
      },
      client,
    );

    const existingConsumption = await client.query<{ quantity: number | null }>(
      `
        SELECT quantidade AS quantity
        FROM consumo
        WHERE id_loja = $1
          AND id_produto = $2
          AND data = CURRENT_DATE
          AND id_tipoconsumo = $3
        LIMIT 1
      `,
      [input.storeId, input.productId, input.reasonId],
    );
    const currentConsumption = Number(
      existingConsumption.rows[0]?.quantity ?? 0,
    );
    const nextConsumption = currentConsumption + input.signedQuantity;

    if (existingConsumption.rows.length > 0) {
      await client.query(
        `
          UPDATE consumo
          SET
            quantidade = $4,
            custocomimposto = $5,
            custosemimposto = $6,
            id_aliquotacredito = $7,
            piscofins = $8,
            id_tipopiscofins = $9,
            customediocomimposto = $10,
            customediosemimposto = $11,
            valoripi = $12,
            valoricmssubstituicao = $13,
            valorbasepiscofins = $14,
            valorpis = $15,
            valorcofins = $16,
            emitenota = $17
          WHERE id_loja = $1
            AND id_produto = $2
            AND data = CURRENT_DATE
            AND id_tipoconsumo = $3
        `,
        [
          input.storeId,
          input.productId,
          input.reasonId,
          nextConsumption,
          product.cost_with_tax != null ? Number(product.cost_with_tax) : 0,
          product.cost_without_tax != null
            ? Number(product.cost_without_tax)
            : 0,
          product.credit_tax_id,
          product.piscofins != null ? Number(product.piscofins) : 0,
          product.credit_pis_cofins_type_id,
          product.average_cost_with_tax != null
            ? Number(product.average_cost_with_tax)
            : 0,
          product.average_cost_without_tax != null
            ? Number(product.average_cost_without_tax)
            : 0,
          product.ipi_value != null ? Number(product.ipi_value) : 0,
          product.icms_substitution_value != null
            ? Number(product.icms_substitution_value)
            : 0,
          product.pis_cofins_base_value != null
            ? Number(product.pis_cofins_base_value)
            : 0,
          product.pis_value != null ? Number(product.pis_value) : 0,
          product.cofins_value != null ? Number(product.cofins_value) : 0,
          Boolean(reason.emitenota),
        ],
      );
    } else {
      await client.query(
        `
          INSERT INTO consumo (
            id_loja,
            id_produto,
            data,
            id_tipoconsumo,
            quantidade,
            custocomimposto,
            custosemimposto,
            id_aliquotacredito,
            piscofins,
            id_tipopiscofins,
            observacao,
            customediocomimposto,
            customediosemimposto,
            valoripi,
            valoricmssubstituicao,
            id_notasaida,
            valorbasepiscofins,
            valorpis,
            valorcofins,
            emitenota
          )
          VALUES (
            $1,
            $2,
            CURRENT_DATE,
            $3,
            $4,
            $5,
            $6,
            $7,
            $8,
            $9,
            '',
            $10,
            $11,
            $12,
            $13,
            NULL,
            $14,
            $15,
            $16,
            $17
          )
        `,
        [
          input.storeId,
          input.productId,
          input.reasonId,
          input.signedQuantity,
          product.cost_with_tax != null ? Number(product.cost_with_tax) : 0,
          product.cost_without_tax != null
            ? Number(product.cost_without_tax)
            : 0,
          product.credit_tax_id,
          product.piscofins != null ? Number(product.piscofins) : 0,
          product.credit_pis_cofins_type_id,
          product.average_cost_with_tax != null
            ? Number(product.average_cost_with_tax)
            : 0,
          product.average_cost_without_tax != null
            ? Number(product.average_cost_without_tax)
            : 0,
          product.ipi_value != null ? Number(product.ipi_value) : 0,
          product.icms_substitution_value != null
            ? Number(product.icms_substitution_value)
            : 0,
          product.pis_cofins_base_value != null
            ? Number(product.pis_cofins_base_value)
            : 0,
          product.pis_value != null ? Number(product.pis_value) : 0,
          product.cofins_value != null ? Number(product.cofins_value) : 0,
          Boolean(reason.emitenota),
        ],
      );
    }

    return {
      productId: input.productId,
      reasonId: input.reasonId,
      description: product.description,
      signedQuantity: input.signedQuantity,
    };
  }

  private mapConsumptionListRow(row: ConsumptionListRow): ConsumptionRow {
    const quantity = Number(row.quantity ?? 0);
    const averageCostWithTax = Number(row.average_cost_with_tax ?? 0);

    return {
      id: Number(row.id),
      productId: Number(row.product_id),
      productDescription: row.product_description,
      productStoreStatusId: Number(row.product_store_status_id),
      type: row.type,
      date: row.date,
      quantity,
      averageCostWithTax,
      totalCost: Number(row.total_cost ?? quantity * averageCostWithTax),
      storeId: Number(row.store_id),
      observation: row.observation ?? "",
      invoiceOutId:
        row.invoice_out_id == null ? null : Number(row.invoice_out_id),
    };
  }

  private async reverseSingleConsumption(
    consumptionId: number,
    userId: number,
    codigoUsuarioVrMaster: number,
    client: QueryExecutor,
  ): Promise<ReverseConsumptionSuccess> {
    const consumption = await this.findConsumptionForReverse(
      consumptionId,
      client,
    );

    if (!consumption) {
      throw new ReverseConsumptionItemError("Consumo nao encontrado.", {
        consumptionId,
      });
    }

    const details = this.buildReverseDetails(consumption);

    try {
      await this.assertUserCanAccessStore(
        userId,
        Number(consumption.store_id),
        STOCK_CONSUMPTION_REVERSE_PERMISSION,
      );
    } catch (error) {
      throw new ReverseConsumptionItemError(
        this.getExceptionMessage(error),
        details,
      );
    }

    const quantity = Number(consumption.quantity ?? 0);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new ReverseConsumptionItemError(
        "Consumo já estornado ou sem quantidade para retornar ao estoque.",
        details,
      );
    }

    if (consumption.invoice_out_id != null) {
      throw new ReverseConsumptionItemError(
        "Nota fiscal de Uso e Consumo já emitida para o produto nesta data",
        details,
      );
    }

    try {
      await this.fiscalIntegrationStatusService.assertFiscalIntegrationOpenForDate(
        consumption.date,
      );
    } catch (error) {
      throw new ReverseConsumptionItemError(
        this.getExceptionMessage(error),
        details,
      );
    }

    const productComplement = await this.findProductComplementForReverse(
      Number(consumption.store_id),
      Number(consumption.product_id),
      client,
    );

    if (!productComplement) {
      throw new ReverseConsumptionItemError(
        `Produto ${consumption.product_description} nao possui complemento na loja ${consumption.store_id}.`,
        details,
      );
    }

    if (Number(productComplement.product_store_status_id) !== 1) {
      throw new ReverseConsumptionItemError(
        `Produto ${consumption.product_description} está excluído na loja ${consumption.store_id}`,
        details,
      );
    }

    const stockBefore = Number(productComplement.stock_quantity ?? 0);
    const stockAfter = this.round3(stockBefore + quantity);
    const observation = this.truncate(
      `ESTORNO DE CONSUMO - Consumo: ${consumption.id} - Tipo consumo: ${consumption.consumption_type_id} - Data: ${this.formatDateBR(consumption.date)}`,
      200,
    );

    await client.query(
      `
        UPDATE produtocomplemento
        SET estoque = $3
        WHERE id_loja = $1
          AND id_produto = $2
      `,
      [consumption.store_id, consumption.product_id, stockAfter],
    );

    await client.query(
      `
        INSERT INTO logestoque (
          id_loja,
          id_produto,
          quantidade,
          id_tipomovimentacao,
          datahora,
          id_usuario,
          observacao,
          estoqueanterior,
          estoqueatual,
          id_tipoentradasaida,
          custosemimposto,
          custocomimposto,
          datamovimento,
          customediocomimposto,
          customediosemimposto,
          id_venda
        )
        VALUES (
          $1,
          $2,
          $3,
          11,
          CURRENT_TIMESTAMP,
          $4,
          $5,
          $6,
          $7,
          0,
          $8,
          $9,
          CURRENT_DATE,
          $10,
          $11,
          NULL
        )
      `,
      [
        consumption.store_id,
        consumption.product_id,
        quantity,
        codigoUsuarioVrMaster,
        observation,
        stockBefore,
        stockAfter,
        Number(productComplement.cost_without_tax ?? 0),
        Number(productComplement.cost_with_tax ?? 0),
        Number(productComplement.average_cost_with_tax ?? 0),
        Number(productComplement.average_cost_without_tax ?? 0),
      ],
    );

    await client.query(
      `
        UPDATE consumo
        SET quantidade = 0
        WHERE id = $1
      `,
      [consumption.id],
    );

    await this.transactionLogService.register(
      {
        storeId: Number(consumption.store_id),
        productId: Number(consumption.product_id),
        formId: 9,
        transactionTypeId: 1,
        codigoUsuarioVrMaster,
        referenceId: Number(consumption.product_id),
        observation: "",
        alteracao: "",
      },
      client,
    );

    return {
      consumptionId: Number(consumption.id),
      productId: Number(consumption.product_id),
      productDescription: consumption.product_description,
      storeId: Number(consumption.store_id),
      date: consumption.date,
      quantity,
    };
  }

  private async findConsumptionForReverse(
    consumptionId: number,
    client: QueryExecutor,
  ): Promise<ReverseConsumptionRow | null> {
    const response = await client.query<ReverseConsumptionRow>(
      `
        SELECT
          c.id,
          c.id_loja AS store_id,
          c.id_produto AS product_id,
          p.descricaocompleta AS product_description,
          to_char(c.data::date, 'YYYY-MM-DD') AS date,
          c.quantidade AS quantity,
          c.id_tipoconsumo AS consumption_type_id,
          tc.descricao AS consumption_type_description,
          c.id_notasaida AS invoice_out_id
        FROM consumo c
        JOIN tipoconsumo tc ON tc.id = c.id_tipoconsumo
        JOIN produto p ON p.id = c.id_produto
        WHERE c.id = $1
        FOR UPDATE OF c
      `,
      [consumptionId],
    );

    return response.rows[0] ?? null;
  }

  private async findProductComplementForReverse(
    storeId: number,
    productId: number,
    client: QueryExecutor,
  ): Promise<ProductComplementForReverseRow | null> {
    const response = await client.query<ProductComplementForReverseRow>(
      `
        SELECT
          pc.id,
          pc.id_situacaocadastro AS product_store_status_id,
          pc.estoque AS stock_quantity,
          pc.custosemimposto AS cost_without_tax,
          pc.custocomimposto AS cost_with_tax,
          pc.customediosemimposto AS average_cost_without_tax,
          pc.customediocomimposto AS average_cost_with_tax
        FROM produtocomplemento pc
        WHERE pc.id_loja = $1
          AND pc.id_produto = $2
        FOR UPDATE
      `,
      [storeId, productId],
    );

    return response.rows[0] ?? null;
  }

  private buildReverseDetails(
    row: ReverseConsumptionRow,
  ): Omit<ReverseConsumptionError, "message"> {
    return {
      consumptionId: Number(row.id),
      productId: Number(row.product_id),
      productDescription: row.product_description,
      storeId: Number(row.store_id),
      date: row.date,
    };
  }

  private toReverseConsumptionError(
    consumptionId: number,
    error: unknown,
  ): ReverseConsumptionError {
    if (error instanceof ReverseConsumptionItemError) {
      return {
        ...error.details,
        consumptionId: error.details.consumptionId ?? consumptionId,
        message: error.message,
      };
    }

    return {
      consumptionId,
      message: this.getExceptionMessage(error),
    };
  }

  private async resolveAllowedStoreIds(
    userId: number,
    requestedStoreIds: number[] | null,
    permissionCode: string,
  ): Promise<number[] | null> {
    if (userId === 0) {
      return requestedStoreIds;
    }

    if (!Number.isInteger(userId) || userId < 0) {
      throw new ForbiddenException("Usuario invalido.");
    }

    const grants = await this.prisma.userPermission.findMany({
      where: {
        userId,
        permission: { code: permissionCode },
      },
      select: { storeId: true },
    });

    if (grants.some((grant) => grant.storeId === null)) {
      return requestedStoreIds;
    }

    const allowedStoreIds = new Set(
      grants
        .map((grant) => grant.storeId)
        .filter((storeId): storeId is number => typeof storeId === "number"),
    );

    if (!requestedStoreIds) {
      const allowed = Array.from(allowedStoreIds).sort((a, b) => a - b);
      if (allowed.length === 0) {
        throw new ForbiddenException(
          "Voce nao tem permissao para consultar lojas.",
        );
      }

      return allowed;
    }

    const denied = requestedStoreIds.filter(
      (storeId) => !allowedStoreIds.has(storeId),
    );
    if (denied.length > 0) {
      throw new ForbiddenException(
        `Voce nao tem permissao para consultar as lojas: ${denied.join(", ")}.`,
      );
    }

    return requestedStoreIds;
  }

  private async assertUserCanAccessStore(
    userId: number,
    storeId: number,
    permissionCode: string,
  ): Promise<void> {
    if (userId === 0) return;

    const grant = await this.prisma.userPermission.findFirst({
      where: {
        userId,
        permission: { code: permissionCode },
        OR: [{ storeId: null }, { storeId }],
      },
      select: { id: true },
    });

    if (!grant) {
      throw new ForbiddenException(
        `Voce nao tem permissao para estornar consumos da loja ${storeId}.`,
      );
    }
  }

  private normalizeIds(ids?: number[]): number[] | null {
    if (!ids?.length) return null;
    return [...new Set(ids)].sort((a, b) => a - b);
  }

  private validateDateRange(initialDate: string, finalDate: string): void {
    const start = this.parseDateOnly(initialDate);
    const end = this.parseDateOnly(finalDate);

    if (start.getTime() > end.getTime()) {
      throw new BadRequestException(
        "initialDate nao pode ser maior que finalDate.",
      );
    }
  }

  private parseDateOnly(value: string): Date {
    const datePart = String(value).slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
    if (!match) {
      throw new BadRequestException("Datas devem estar no formato YYYY-MM-DD.");
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));

    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new BadRequestException("Data invalida.");
    }

    return parsed;
  }

  private getExceptionMessage(error: unknown): string {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      if (typeof response === "string") return response;
      if (response && typeof response === "object") {
        const message = (response as { message?: unknown }).message;
        if (Array.isArray(message)) return message.join("; ");
        if (typeof message === "string") return message;
      }
    }

    if (error instanceof Error) return error.message;
    return String(error);
  }

  private formatDateBR(date: string): string {
    const [year, month, day] = date.split("-");
    return `${day}/${month}/${year}`;
  }

  private truncate(value: string, maxLength: number): string {
    return value.length <= maxLength ? value : value.slice(0, maxLength);
  }

  private round3(value: number): number {
    return Math.round((value + Number.EPSILON) * 1000) / 1000;
  }
}
