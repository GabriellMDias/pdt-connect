import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PoolClient } from "pg";
import { PgService } from "src/db/pg/pg.service";
import { PrismaService } from "src/db/prisma/prisma.service";
import { StockMovementService } from "src/stock-movement/stock-movement.service";
import { TransactionLogService } from "src/stock-movement/transaction-log.service";

export const STOCK_WRITE_OFFS = {
  breakage: {
    label: "Quebra",
    permission: "stock-breakage:lancar",
    eventType: "breakage.item.recorded",
    table: "quebra",
    reasonTable: "tipomotivoquebra",
    reasonColumn: "id_tipomotivoquebra",
    productFlag: "permitequebra",
    movementId: 29,
    formId: 18,
    retroactiveParameter: 322,
    verifyStockParameter: 155,
    invoiceStockParameter: 1003,
  },
  loss: {
    label: "Perda",
    permission: "stock-loss:lancar",
    eventType: "loss.item.recorded",
    table: "perda",
    reasonTable: "tipomotivoperda",
    reasonColumn: "id_tipomotivoperda",
    productFlag: "permiteperda",
    movementId: 20,
    formId: 8,
    retroactiveParameter: 319,
    verifyStockParameter: 154,
    invoiceStockParameter: 1002,
  },
} as const;

export type StockWriteOffRoutine = keyof typeof STOCK_WRITE_OFFS;

export type StockWriteOffKey = {
  storeId: number;
  productId: number;
  reasonId: number;
  movementDate: string;
};

type StockWriteOffEntry = StockWriteOffKey & {
  movementType: "add" | "remove";
  quantityInput: number;
  packageCount: number;
  observation: string;
  codigoUsuarioVrMaster: number;
};

export function isWriteOffMovementDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value + "T00:00:00.000Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

@Injectable()
export class StockWriteOffService {
  constructor(
    private readonly pg: PgService,
    private readonly prisma: PrismaService,
    private readonly stock: StockMovementService,
    private readonly transactionLog: TransactionLogService,
  ) {}

  async assertStorePermission(
    routine: StockWriteOffRoutine,
    userId: number,
    storeId: number,
  ): Promise<void> {
    if (userId === 0) return;
    const { permission, label } = STOCK_WRITE_OFFS[routine];
    const grant = await this.prisma.userPermission.findFirst({
      where: {
        userId,
        permission: { code: permission },
        OR: [{ storeId: null }, { storeId }],
      },
      select: { id: true },
    });
    if (!grant)
      throw new ForbiddenException(
        `Sem permissão para lançar ${label.toLowerCase()} nesta loja.`,
      );
  }

  async listReasonsForMobile(routine: StockWriteOffRoutine) {
    const result = await this.pg.query<{
      id: number;
      description: string;
      activeStatus: boolean;
    }>(`
      SELECT id, descricao AS description, id_situacaocadastro = 1 AS "activeStatus"
      FROM public.${STOCK_WRITE_OFFS[routine].reasonTable}
      ORDER BY descricao, id
    `);
    return result.rows;
  }

  async getBalance(routine: StockWriteOffRoutine, key: StockWriteOffKey) {
    const { table, reasonColumn, label } = STOCK_WRITE_OFFS[routine];
    const result = await this.pg.query<{ quantidade: number }>(
      `
      SELECT quantidade FROM public.${table}
      WHERE id_loja = $1 AND id_produto = $2 AND data = $3::date
        AND ${reasonColumn} = $4
      LIMIT 2
    `,
      [key.storeId, key.productId, key.movementDate, key.reasonId],
    );
    if (result.rows.length > 1) {
      throw new BadRequestException(
        `Há mais de um lançamento de ${label} para esta chave no VRMaster.`,
      );
    }
    return { quantity: Number(result.rows[0]?.quantidade ?? 0) };
  }

  async registerMobileEntry(
    routine: StockWriteOffRoutine,
    entry: StockWriteOffEntry,
    client: PoolClient,
  ) {
    const config = STOCK_WRITE_OFFS[routine];
    const { label, table, reasonColumn } = config;
    const {
      storeId,
      productId,
      reasonId,
      movementDate,
      movementType,
      observation,
    } = entry;
    const key: [number, number, string, number] = [
      storeId,
      productId,
      movementDate,
      reasonId,
    ];

    const validation = await client.query<{
      emits_invoice: boolean;
      scale: number;
      date_allowed: boolean;
      fiscal_closed: boolean;
      verify_stock: boolean;
      stock_only_on_invoice: boolean;
      uses_fifo: boolean;
      deduction_type: string;
    }>(
      `
      SELECT COALESCE(r.emitenota, false) AS emits_invoice,
        CASE WHEN p.id_tipoembalagem IN (4, 6, 9) THEN 3 ELSE 0 END AS scale,
        COALESCE($3::date <= dp.data AND (
          NULLIF(TRIM(retro.valor), '') IS NULL
          OR $3::date >= dp.data - NULLIF(TRIM(retro.valor), '')::integer
        ), false) AS date_allowed,
        EXISTS (SELECT 1 FROM contabilidade.integracao i WHERE i.data = $3::date AND i.fiscal) AS fiscal_closed,
        COALESCE(NULLIF(TRIM(verifica.valor), '')::boolean, false) AS verify_stock,
        COALESCE(NULLIF(TRIM(somente_nfe.valor), '')::boolean, false) AS stock_only_on_invoice,
        COALESCE(NULLIF(TRIM(peps.valor), '')::boolean, false) AS uses_fifo,
        COALESCE(NULLIF(TRIM(baixa.valor), ''), '1') AS deduction_type
      FROM public.produto p
      JOIN public.produtocomplemento pc ON pc.id_produto = p.id AND pc.id_loja = $1
      JOIN public.${config.reasonTable} r ON r.id = $4 AND r.id_situacaocadastro = 1
      LEFT JOIN public.dataprocessamento dp ON dp.id_loja = pc.id_loja
      LEFT JOIN public.parametrovalor retro ON retro.id_loja = pc.id_loja AND retro.id_parametro = ${config.retroactiveParameter}
      LEFT JOIN public.parametrovalor verifica ON verifica.id_loja = pc.id_loja AND verifica.id_parametro = ${config.verifyStockParameter}
      LEFT JOIN public.parametrovalor somente_nfe ON somente_nfe.id_loja = pc.id_loja AND somente_nfe.id_parametro = ${config.invoiceStockParameter}
      LEFT JOIN public.parametrovalor peps ON peps.id_loja = pc.id_loja AND peps.id_parametro = 129
      LEFT JOIN public.parametrovalor baixa ON baixa.id_loja = pc.id_loja AND baixa.id_parametro = 105
      WHERE p.id = $2 AND p.${config.productFlag} AND pc.id_situacaocadastro = 1
      LIMIT 2
    `,
      key,
    );
    const settings = validation.rows[0];
    if (validation.rows.length !== 1) {
      throw new BadRequestException(
        `Produto, motivo ou configuração da loja inválidos para ${label}.`,
      );
    }
    if (!settings.date_allowed) {
      throw new BadRequestException(
        `A data de ${label} está fora do período permitido para esta loja.`,
      );
    }
    if (settings.fiscal_closed) {
      throw new BadRequestException(
        `A integração fiscal da data de ${label} já foi encerrada.`,
      );
    }
    if (
      settings.stock_only_on_invoice ||
      settings.uses_fifo ||
      settings.deduction_type !== "1"
    ) {
      throw new BadRequestException(
        "A configuração de baixa desta loja exige lançamento pelo VRMaster.",
      );
    }

    const scale = 10 ** settings.scale;
    const scaledQuantity = Math.round(entry.quantityInput * scale);
    const totalScaled = scaledQuantity * entry.packageCount;
    if (
      !Number.isSafeInteger(totalScaled) ||
      totalScaled <= 0 ||
      Math.abs(entry.quantityInput - scaledQuantity / scale) > 1e-9 ||
      totalScaled / scale >= 1_000_000_000
    ) {
      throw new BadRequestException(
        "Quantidade ou precisão incompatível com a embalagem do produto.",
      );
    }
    const quantity = totalScaled / scale;
    const signedQuantity = movementType === "add" ? quantity : -quantity;

    // O VRMaster bloqueia o estoque antes de consultar e alterar o lançamento.
    // O bloqueio adicional serializa escritores mobile mesmo que o associado seja alterado.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `pdt-${routine}:${key.join(":")}`,
    ]);
    await this.assertStockPath(label, storeId, productId, client);
    const movement = await this.stock.applyMovement(
      {
        storeId,
        originalProductId: productId,
        codigoUsuarioVrMaster: entry.codigoUsuarioVrMaster,
        movementTypeId: config.movementId,
        quantity,
        stockEntryType: movementType === "add" ? 1 : 0,
        movementDate,
        updateCost: false,
        stockObservation: observation,
      },
      client,
    );
    if (movement.stockFrozen) {
      throw new ServiceUnavailableException(
        `Estoque congelado. Aguarde a liberação para transmitir a ${label}.`,
      );
    }
    if (!movement.stockApplied || movement.movedQuantity <= 0) {
      throw new BadRequestException(
        "O produto efetivamente movimentado está inativo ou tem conversão inválida.",
      );
    }
    if (movement.stockProductId !== productId) {
      await this.assertStockPath(
        label,
        storeId,
        movement.stockProductId,
        client,
      );
    }
    if (
      settings.verify_stock &&
      movementType === "add" &&
      (movement.stockAfter ?? 0) < 0
    ) {
      throw new BadRequestException(
        `Estoque insuficiente para lançar esta ${label}.`,
      );
    }

    const existing = await client.query<{
      id: number;
      quantidade: number;
      id_notasaida: string | null;
    }>(
      `
      SELECT entry.id, entry.quantidade, entry.id_notasaida
      FROM public.${table} entry
      WHERE entry.id_loja = $1 AND entry.id_produto = $2 AND entry.data = $3::date
        AND entry.${reasonColumn} = $4
      LIMIT 2 FOR UPDATE
    `,
      key,
    );
    const row = existing.rows[0];
    if (existing.rows.length > 1 || row?.id_notasaida != null) {
      throw new BadRequestException(
        `${label} duplicada ou vinculada a nota de saída. Confira o lançamento no VRMaster.`,
      );
    }
    if (routine === "loss" && row) {
      // A FK da nota adquire KEY SHARE na perda. Leia o vínculo depois do
      // FOR UPDATE para enxergar uma nota confirmada durante a espera.
      const fiscalized = await client.query<{ linked: boolean }>(
        `
        SELECT EXISTS (
          SELECT 1 FROM public.perdanotasaidaquantidadelancada WHERE id_perda = $1
        ) AS linked
      `,
        [row.id],
      );
      if (fiscalized.rows[0].linked) {
        throw new BadRequestException(
          "Perda vinculada a nota de saída. Confira o lançamento no VRMaster.",
        );
      }
    }
    if (routine === "loss" && row && Number(row.quantidade) < 0) {
      throw new BadRequestException(
        "Ajuste de Perda negativa deve ser feito no VRMaster.",
      );
    }
    const nextQuantity =
      Math.round(Number(row?.quantidade ?? 0) * 1000 + signedQuantity * 1000) /
      1000;
    if (movementType === "remove" && nextQuantity < 0) {
      throw new BadRequestException(
        `Quantidade removida maior que o saldo de ${label} confirmado no VRMaster.`,
      );
    }
    if (nextQuantity >= 1_000_000_000) {
      throw new BadRequestException(
        `O saldo de ${label} excede o limite de quantidade do VRMaster.`,
      );
    }

    let entryId = row?.id;
    if (entryId != null && !(routine === "loss" && movementType === "add")) {
      await client.query(
        `
        UPDATE public.${table} SET quantidade = $2, observacao = $3, emitenota = $4
        WHERE id = $1
      `,
        [entryId, nextQuantity, observation, settings.emits_invoice],
      );
    } else {
      entryId = await this.writeFiscalEntry(
        routine,
        key,
        nextQuantity,
        observation,
        settings.emits_invoice,
        client,
        entryId,
      );
    }

    await this.transactionLog.register(
      {
        storeId,
        productId,
        formId: config.formId,
        transactionTypeId: 1,
        referenceId: 0,
        codigoUsuarioVrMaster: entry.codigoUsuarioVrMaster,
        movementDate,
        ipTerminal: "MOBILE-SYNC",
      },
      client,
    );

    return {
      ...(routine === "breakage"
        ? { breakageId: entryId }
        : { lossId: entryId }),
      quantity: nextQuantity,
      signedQuantity,
      stockProductId: movement.stockProductId,
    };
  }

  private async assertStockPath(
    label: string,
    storeId: number,
    productId: number,
    client: PoolClient,
  ) {
    const result = await client.query<{ kit: boolean; frozen: boolean }>(
      `
      SELECT EXISTS (SELECT 1 FROM public.kit WHERE id_produto = $2) AS kit,
        EXISTS (SELECT 1 FROM public.produtocongelado WHERE id_loja = $1 AND id_produto = $2)
        OR EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name = 'VREstoqueCongelado')
        AS frozen
    `,
      [storeId, productId],
    );
    if (result.rows[0].frozen) {
      throw new ServiceUnavailableException(
        `Estoque congelado. Aguarde a liberação para transmitir a ${label}.`,
      );
    }
    if (result.rows[0].kit) {
      throw new BadRequestException(
        `A ${label} de produtos do tipo kit deve ser lançada no VRMaster.`,
      );
    }
  }

  private async writeFiscalEntry(
    routine: StockWriteOffRoutine,
    key: readonly [number, number, string, number],
    quantity: number,
    observation: string,
    emitsInvoice: boolean,
    client: PoolClient,
    existingId?: number,
  ): Promise<number> {
    const { table, reasonColumn, label } = STOCK_WRITE_OFFS[routine];
    const storedFiscalSource = `
      SELECT custocomimposto, custosemimposto, customediocomimposto,
        customediosemimposto, valoripi, valoricmssubstituicao,
        id_tipopiscofins AS pis_id, id_aliquota AS tax_id
      FROM public.${table}
      WHERE id = $8 AND id_loja = $1 AND id_produto = $2 AND data = $3::date AND ${reasonColumn} = $4
    `;
    const updateFiscal = `
      UPDATE public.${table} entry
      SET quantidade = $5, observacao = $6, emitenota = $7,
        valorbasepiscofins = t.fiscal_base, valorpis = t.pis_value, valorcofins = t.cofins_value
      FROM calculated_taxes t
      WHERE entry.id = $8 AND (SELECT count(*) FROM calculated_taxes) = 1
      RETURNING entry.id
    `;
    const insertFiscal = `
      INSERT INTO public.${table} (
        id_loja, id_produto, data, ${reasonColumn}, quantidade, observacao, emitenota,
        custocomimposto, custosemimposto, customediocomimposto, customediosemimposto,
        id_tipopiscofins, id_aliquota, valoripi, valoricmssubstituicao,
        valorbasepiscofins, valorpis, valorcofins
      )
      SELECT $1, $2, $3::date, $4, $5, $6, $7,
        custocomimposto, custosemimposto, customediocomimposto, customediosemimposto,
        pis_id, tax_id, valoripi, valoricmssubstituicao, fiscal_base, pis_value, cofins_value
      FROM calculated_taxes
      WHERE (SELECT count(*) FROM calculated_taxes) = 1
      RETURNING id
    `;
    const inserted = await client.query<{ id: number }>(
      `
      WITH tax_source AS (
        ${
          existingId != null
            ? storedFiscalSource
            : `
        SELECT pc.custocomimposto, pc.custosemimposto, pc.customediocomimposto,
          pc.customediosemimposto, pc.valoripi, pc.valoricmssubstituicao,
          COALESCE(ppc.id_piscofinscredito, pc.id_tipopiscofinscredito, p.id_tipopiscofinscredito) AS pis_id,
          COALESCE(pc.id_aliquotacredito,
            CASE WHEN COALESCE(NULLIF(TRIM(credito.valor), '')::boolean, false)
              THEN pa.id_aliquotacreditocusto ELSE pa.id_aliquotacredito END) AS tax_id
        FROM public.produto p
        JOIN public.produtocomplemento pc ON pc.id_produto = p.id AND pc.id_loja = $1
        JOIN public.loja l ON l.id = pc.id_loja
        JOIN public.fornecedor f ON f.id = l.id_fornecedor
        JOIN public.produtoaliquota pa ON pa.id_produto = p.id AND pa.id_estado = f.id_estado
        LEFT JOIN contabilidade.grupoeconomicoloja cgel ON cgel.id_loja = l.id
        LEFT JOIN public.produtopiscofins ppc
          ON ppc.id_produto = p.id AND ppc.id_grupoeconomico = cgel.id_grupoeconomico
        LEFT JOIN public.parametrovalor credito ON credito.id_loja = l.id AND credito.id_parametro = 547
        JOIN public.parametrovalor custo ON custo.id_loja = l.id AND custo.id_parametro = 217
        WHERE p.id = $2 AND NULLIF(TRIM(custo.valor), '')::boolean
        LIMIT 2
        `
        }
      ), tax_values AS (
        SELECT s.*, t.valorpis AS pis_rate, t.valorcofins AS cofins_rate,
          s.customediocomimposto * (1 - a.porcentagemfinal / 100) AS base_without_ipi
        FROM tax_source s
        JOIN public.aliquota a ON a.id = s.tax_id
        JOIN public.tipopiscofins t ON t.id = s.pis_id
        LEFT JOIN public.parametrovalor exclui_entrada ON exclui_entrada.id_loja = $1 AND exclui_entrada.id_parametro = 511
        LEFT JOIN public.parametrovalor exclui_saida ON exclui_saida.id_loja = $1 AND exclui_saida.id_parametro = 510
        LEFT JOIN public.parametrovalor inicio_entrada ON inicio_entrada.id_loja = $1 AND inicio_entrada.id_parametro = 712
        LEFT JOIN public.parametrovalor inicio_saida ON inicio_saida.id_loja = $1 AND inicio_saida.id_parametro = 711
        WHERE a.porcentagemfinal IS NOT NULL AND t.valorpis IS NOT NULL AND t.valorcofins IS NOT NULL
          AND (
            (a.porcentagemfinal = 0 AND s.valoricmssubstituicao = 0)
            OR (
              NULLIF(TRIM(exclui_entrada.valor), '')::boolean
              AND NULLIF(TRIM(exclui_saida.valor), '')::boolean
              AND $3::date >= to_date(NULLIF(TRIM(inicio_entrada.valor), ''), 'DD/MM/YYYY')
              AND $3::date >= to_date(NULLIF(TRIM(inicio_saida.valor), ''), 'DD/MM/YYYY')
            )
          )
        LIMIT 2
      ), calculated_taxes AS (
        SELECT *,
          round(base_without_ipi + valoripi, 4) AS fiscal_base,
          round((base_without_ipi - valoricmssubstituicao) * pis_rate / 100, 4) AS pis_value,
          round((base_without_ipi - valoricmssubstituicao) * cofins_rate / 100, 4) AS cofins_value
        FROM tax_values
        WHERE (SELECT count(*) FROM tax_source) = 1 AND (SELECT count(*) FROM tax_values) = 1
          AND base_without_ipi >= valoricmssubstituicao
      )
      ${existingId != null ? updateFiscal : insertFiscal}
    `,
      existingId == null
        ? [...key, quantity, observation, emitsInvoice]
        : [...key, quantity, observation, emitsInvoice, existingId],
    );
    const row = inserted.rows[0];
    if (!row) {
      throw new BadRequestException(
        `Configuração de custos ou tributos não suportada. Lance a ${label} no VRMaster.`,
      );
    }
    return row.id;
  }
}
