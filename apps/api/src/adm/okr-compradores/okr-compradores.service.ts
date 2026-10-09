import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { PgService } from "src/db/pg/pg.service";
import { PrismaService } from "src/db/prisma/prisma.service";
import { UpsertOkrTargetDto } from "./dto/upsert-okr-target.dto";
import { classificarCurvaAbc } from "../shared/abc-classification";

type OkrBuyerConfig = { pdtUserId: number; salesBuyerIds: number[]; mercadologicoIds: number[]; active: boolean };
const OKR_VIEWER_USER_IDS = [2, 3, 9];
const OKR_TARGET_EDITOR_USER_IDS = [2, 3];

@Injectable()
export class OkrCompradoresService {
  constructor(private readonly pg: PgService, private readonly prisma: PrismaService) {}

  async resumo(userId: number, storeIds: number[], initialDate: string, finalDate: string, buyerId: number | null, periodType: "WEEKLY" | "MONTHLY" = "MONTHLY") {
    this.validarUsuarioOkr(userId);
    if (!storeIds.length || !initialDate || !finalDate) throw new BadRequestException("Informe lojas e período.");
    this.validarPeriodo(initialDate, finalDate);
    if (!["WEEKLY", "MONTHLY"].includes(periodType)) throw new BadRequestException("Tipo de meta invalido.");
    await this.validarLojas(userId, storeIds);
    const allowedMercadologicos = await this.mercadologicosPermitidos(userId, buyerId);
    const salesBuyerIds = this.compradoresVenda(buyerId);
    const { rows } = await this.pg.query(`
      SELECT p.mercadologico1 AS "mercadologicoId", m.descricao AS mercadologico,
        ROUND(SUM(v.valortotal), 2) AS faturamento,
        ROUND(SUM(
          v.valortotal - (v.quantidade * v.customediosemimposto)
          - (v.valortotal * (v.icmsdebito / 100))
          - CASE WHEN a.situacaotributaria IN (0, 20)
              THEN ((v.valortotal - (v.valortotal * (v.icmsdebito / 100))) * (v.piscofins / 100))
              ELSE (v.valortotal * (v.piscofins / 100)) END
          - (v.valortotal * (v.operacional / 100))
        ), 2) AS lucro,
        ROUND(100 * SUM(
          v.valortotal - (v.quantidade * v.customediosemimposto)
          - (v.valortotal * (v.icmsdebito / 100))
          - CASE WHEN a.situacaotributaria IN (0, 20)
              THEN ((v.valortotal - (v.valortotal * (v.icmsdebito / 100))) * (v.piscofins / 100))
              ELSE (v.valortotal * (v.piscofins / 100)) END
          - (v.valortotal * (v.operacional / 100))
        ) / NULLIF(SUM(v.valortotal), 0), 2) AS "margemSobreVenda"
      FROM public.venda v
      JOIN public.produto p ON p.id = v.id_produto
      JOIN public.mercadologico m ON m.nivel = 1 AND m.mercadologico1 = p.mercadologico1
      JOIN public.loja l ON l.id = v.id_loja
      JOIN public.fornecedor f ON f.id = l.id_fornecedor
      JOIN public.produtoaliquota pa ON pa.id_produto = v.id_produto AND pa.id_estado = f.id_estado
      JOIN public.aliquota a ON a.id = pa.id_aliquotaconsumidor
      WHERE v.id_loja = ANY($1::int[]) AND v.data BETWEEN $2::date AND $3::date AND v.quantidade > 0
        AND ($4::int[] IS NULL OR v.id_comprador = ANY($4::int[]))
      GROUP BY p.mercadologico1, m.descricao ORDER BY faturamento DESC`, [storeIds, initialDate, finalDate, salesBuyerIds]);
    const targets = await this.listarMetas(finalDate, userId);
    const targetsByMercadologico = new Map(targets.map((target) => [`${target.mercadologico1}:${target.periodType}`, Number(target.marginOnSale)]));
    return rows.filter((row) => allowedMercadologicos == null || allowedMercadologicos.has(Number(row.mercadologicoId))).map((row) => {
      const margin = Number(row.margemSobreVenda ?? 0);
      const weeklyTarget = targetsByMercadologico.get(`${row.mercadologicoId}:WEEKLY`) ?? null;
      const monthlyTarget = targetsByMercadologico.get(`${row.mercadologicoId}:MONTHLY`) ?? null;
      const target = periodType === "WEEKLY" ? weeklyTarget : monthlyTarget;
      return { ...row, weeklyTarget, monthlyTarget, target, targetPeriod: periodType, status: target == null ? "SEM_META" : margin >= target ? "ATINGIDA" : margin >= target - 1 ? "ATENCAO" : "ABAIXO" };
    });
  }

  async salvarMeta(userId: number, dto: UpsertOkrTargetDto) {
    if (!OKR_TARGET_EDITOR_USER_IDS.includes(userId)) throw new ForbiddenException("Somente Richard e Michael podem editar metas.");
    if (!Number.isInteger(dto.mercadologico1) || dto.mercadologico1 < 1 || !Number.isFinite(dto.marginOnSale) || dto.marginOnSale < 0 || dto.marginOnSale > 100 || !["WEEKLY", "MONTHLY"].includes(dto.periodType)) throw new BadRequestException("Meta invalida.");
    const referenceDate = this.validarData(dto.referenceDate);
    if (Number.isNaN(referenceDate.getTime())) throw new BadRequestException("Data de referência inválida.");
    const normalizedDate = dto.periodType === "WEEKLY"
      ? this.inicioDaSemana(referenceDate)
      : new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), 1));
    return this.prisma.okrBuyerTarget.upsert({
      where: { mercadologico1_periodType_referenceDate: { mercadologico1: dto.mercadologico1, periodType: dto.periodType, referenceDate: normalizedDate } },
      create: { mercadologico1: dto.mercadologico1, periodType: dto.periodType, referenceDate: normalizedDate, marginOnSale: dto.marginOnSale, createdByUserId: userId },
      update: { marginOnSale: dto.marginOnSale, createdByUserId: userId },
    });
  }

  async listarMetas(referenceDate: string, userId = 0) {
    this.validarUsuarioOkr(userId);
    const date = this.validarData(referenceDate);
    if (Number.isNaN(date.getTime())) throw new BadRequestException("Data de referência inválida.");
    const week = this.inicioDaSemana(new Date(date));
    const month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    return this.prisma.okrBuyerTarget.findMany({
      where: { OR: [{ periodType: "WEEKLY", referenceDate: week }, { periodType: "MONTHLY", referenceDate: month }] },
      orderBy: [{ periodType: "asc" }, { mercadologico1: "asc" }],
    });
  }

  async listarCompradores(userId = 0) {
    this.validarUsuarioOkr(userId);
    const { rows } = await this.pg.query(`
      SELECT id, nome
      FROM public.comprador
      WHERE id = ANY($1::int[]) AND nome IS NOT NULL AND BTRIM(nome) <> ''
      ORDER BY nome`, [this.compradoresAtivos()]);
    return rows;
  }

  async listarMercadologicos(userId: number) {
    this.validarUsuarioOkr(userId);
    const { rows } = await this.pg.query(`
      SELECT mercadologico1 AS id, descricao
      FROM public.mercadologico
      WHERE nivel = 1 AND descricao IS NOT NULL AND BTRIM(descricao) <> ''
      ORDER BY mercadologico1`);
    const allowedMercadologicos = await this.mercadologicosPermitidos(userId);
    return rows.filter((row) => allowedMercadologicos == null || allowedMercadologicos.has(Number(row.id)));
  }

  async estoque(userId: number, storeIds: number[], type: string, referenceDate: string, days: number, buyerId: number | null = null) {
    this.validarUsuarioOkr(userId);
    this.validarData(referenceDate);
    if (!storeIds.length) throw new BadRequestException("Informe ao menos uma loja.");
    if (!["ruptura", "sem-venda", "envelhecimento"].includes(type)) throw new BadRequestException("Tipo de análise de estoque inválido.");
    if (!Number.isInteger(days) || days < 1 || days > 3650) throw new BadRequestException("Quantidade de dias inválida.");
    await this.validarLojas(userId, storeIds);
    const allowedMercadologicos = await this.mercadologicosPermitidos(userId, buyerId);
    const filters: Record<string, string> = {
      ruptura: "COALESCE(pc.estoque, 0) = 0",
      "sem-venda": "COALESCE(pc.estoque, 0) > 0 AND (pc.dataultimavenda IS NULL OR pc.dataultimavenda <= ($2::date - ($3::int * INTERVAL '1 day')))",
      envelhecimento: "COALESCE(pc.estoque, 0) > 0",
    };
    const { rows } = await this.pg.query(`
      SELECT l.id AS "storeId", l.descricao AS loja, p.mercadologico1 AS "mercadologicoId", m.descricao AS mercadologico,
        COUNT(*)::int AS "skuCount", ROUND(SUM(COALESCE(pc.estoque, 0) * COALESCE(pc.customediocomimposto, 0)), 2) AS "stockValue"
      FROM public.produtocomplemento pc
      JOIN public.produto p ON p.id = pc.id_produto
      JOIN public.loja l ON l.id = pc.id_loja
      JOIN public.mercadologico m ON m.nivel = 1 AND m.mercadologico1 = p.mercadologico1
      WHERE pc.id_loja = ANY($1::int[]) AND $2::date IS NOT NULL AND $3::int > 0 AND pc.id_situacaocadastro = 1 AND ${filters[type]}
      GROUP BY l.id, l.descricao, p.mercadologico1, m.descricao
      ORDER BY "stockValue" DESC, "skuCount" DESC`, [storeIds, referenceDate, days]);
    return rows.filter((row) => allowedMercadologicos == null || allowedMercadologicos.has(Number(row.mercadologicoId)));
  }

  async coberturaEstoque(userId: number, storeIds: number[], referenceDate: string, buyerId: number | null = null) {
    this.validarUsuarioOkr(userId);
    this.validarData(referenceDate);
    await this.validarLojas(userId, storeIds);
    const allowed = await this.mercadologicosPermitidos(userId, buyerId);
    const { rows } = await this.pg.query(`${this.coberturaBase()}
      SELECT faixa AS band, COUNT(*)::int AS "skuCount", ROUND(SUM("stockValue"), 2) AS "stockValue"
      FROM base WHERE ($3::int[] IS NULL OR "mercadologicoId" = ANY($3::int[])) GROUP BY faixa
      ORDER BY CASE faixa WHEN 'ATE_30' THEN 1 WHEN 'DE_31_A_60' THEN 2 WHEN 'DE_61_A_90' THEN 3 ELSE 4 END`, [storeIds, referenceDate, allowed == null ? null : Array.from(allowed)]);
    const values = new Map(rows.map((row) => [row.band, row]));
    return [
      { band: "ATE_30", label: "Até 30 dias", ...(values.get("ATE_30") ?? { skuCount: 0, stockValue: 0 }) },
      { band: "DE_31_A_60", label: "31 a 60 dias", ...(values.get("DE_31_A_60") ?? { skuCount: 0, stockValue: 0 }) },
      { band: "DE_61_A_90", label: "61 a 90 dias", ...(values.get("DE_61_A_90") ?? { skuCount: 0, stockValue: 0 }) },
      { band: "MAIS_90", label: "Mais de 90 dias", ...(values.get("MAIS_90") ?? { skuCount: 0, stockValue: 0 }) },
    ];
  }

  async coberturaDetalhe(userId: number, storeIds: number[], referenceDate: string, band: string, level: string, drillStoreId: number | null, mercadologicoId: number | null, buyerId: number | null = null) {
    this.validarUsuarioOkr(userId);
    this.validarData(referenceDate);
    const bands = new Set(["ATE_30", "DE_31_A_60", "DE_61_A_90", "MAIS_90"]);
    if (!bands.has(band) || !["stores", "mercadologicos", "products"].includes(level)) throw new BadRequestException("Detalhamento de estoque inválido.");
    await this.validarLojas(userId, storeIds);
    const allowedMercadologicos = await this.mercadologicosPermitidos(userId, buyerId);
    const conditions = ["faixa = $3"];
    if (level !== "stores" && (drillStoreId == null || !storeIds.includes(drillStoreId))) throw new BadRequestException("Selecione uma loja do filtro.");
    if (level === "products" && (!Number.isInteger(mercadologicoId) || Number(mercadologicoId) < 1)) throw new BadRequestException("Selecione um mercadologico.");
    const params: Array<number[] | string | number> = [storeIds, referenceDate, band];
    if (drillStoreId != null) { params.push(drillStoreId); conditions.push(`"storeId" = $${params.length}`); }
    if (mercadologicoId != null) { params.push(mercadologicoId); conditions.push(`"mercadologicoId" = $${params.length}`); }
    if (allowedMercadologicos != null) { params.push(Array.from(allowedMercadologicos)); conditions.push(`"mercadologicoId" = ANY($${params.length}::int[])`); }
    const where = conditions.join(" AND ");
    const select: Record<string, string> = {
      stores: `SELECT "storeId", loja, COUNT(*)::int AS "skuCount", ROUND(SUM("stockValue"), 2) AS "stockValue" FROM base WHERE ${where} GROUP BY "storeId", loja ORDER BY "stockValue" DESC`,
      mercadologicos: `SELECT "mercadologicoId", mercadologico, COUNT(*)::int AS "skuCount", ROUND(SUM("stockValue"), 2) AS "stockValue" FROM base WHERE ${where} GROUP BY "mercadologicoId", mercadologico ORDER BY "stockValue" DESC`,
      products: `SELECT "productId", descricao, estoque, "coverageDays", ROUND("stockValue", 2) AS "stockValue" FROM base WHERE ${where} ORDER BY "stockValue" DESC`,
    };
    const rows = (await this.pg.query(`${this.coberturaBase()} ${select[level]}`, params)).rows;
    if (level !== "products" || rows.length === 0) return rows;
    const classes = await this.curvaProdutos(Number(drillStoreId), Number(mercadologicoId), referenceDate);
    return rows.map((row) => ({ ...row, curvaAbc: classes.get(Number(row.productId)) ?? null }));
  }

  async estoqueDetalhe(userId: number, storeIds: number[], type: string, referenceDate: string, days: number, level: string, drillStoreId: number | null, mercadologicoId: number | null, buyerId: number | null = null) {
    this.validarUsuarioOkr(userId);
    this.validarData(referenceDate);
    if (!['ruptura', 'sem-venda'].includes(type) || !['stores', 'mercadologicos', 'products'].includes(level) || !Number.isInteger(days) || days < 1 || days > 3650) throw new BadRequestException('Detalhamento de estoque inválido.');
    await this.validarLojas(userId, storeIds);
    if (level !== 'stores' && (drillStoreId == null || !storeIds.includes(drillStoreId))) throw new BadRequestException('Selecione uma loja do filtro.');
    if (level === 'products' && (!Number.isInteger(mercadologicoId) || Number(mercadologicoId) < 1)) throw new BadRequestException('Selecione um mercadologico.');
    const filters = type === 'ruptura'
      ? 'COALESCE(pc.estoque, 0) = 0'
      : 'COALESCE(pc.estoque, 0) > 0 AND (pc.dataultimavenda IS NULL OR pc.dataultimavenda <= ($2::date - ($3::int * INTERVAL \'1 day\')))';
    const params: Array<number[] | string | number> = [storeIds, referenceDate, days];
    const conditions = ['$2::date IS NOT NULL AND $3::int > 0'];
    if (drillStoreId != null) { params.push(drillStoreId); conditions.push(`"storeId" = $${params.length}`); }
    if (mercadologicoId != null) { params.push(mercadologicoId); conditions.push(`"mercadologicoId" = $${params.length}`); }
    const allowedMercadologicos = await this.mercadologicosPermitidos(userId, buyerId);
    if (allowedMercadologicos != null) { params.push(Array.from(allowedMercadologicos)); conditions.push(`"mercadologicoId" = ANY($${params.length}::int[])`); }
    const base = `WITH base AS (
      SELECT l.id AS "storeId", l.descricao AS loja, p.mercadologico1 AS "mercadologicoId", m.descricao AS mercadologico,
        p.id AS "productId", p.descricaocompleta AS descricao, COALESCE(pc.estoque, 0) AS estoque,
        ROUND(COALESCE(pc.estoque, 0) * COALESCE(pc.customediocomimposto, 0), 2) AS "stockValue", pc.dataultimavenda AS "lastSaleDate"
      FROM public.produtocomplemento pc JOIN public.produto p ON p.id = pc.id_produto JOIN public.loja l ON l.id = pc.id_loja
      JOIN public.mercadologico m ON m.nivel = 1 AND m.mercadologico1 = p.mercadologico1
      WHERE pc.id_loja = ANY($1::int[]) AND pc.id_situacaocadastro = 1 AND ${filters}
    )`;
    const where = conditions.join(' AND ');
    const statements: Record<string, string> = {
      stores: `SELECT "storeId", loja, COUNT(*)::int AS "skuCount", ROUND(SUM("stockValue"), 2) AS "stockValue" FROM base WHERE ${where} GROUP BY "storeId", loja ORDER BY "skuCount" DESC`,
      mercadologicos: `SELECT "mercadologicoId", mercadologico, COUNT(*)::int AS "skuCount", ROUND(SUM("stockValue"), 2) AS "stockValue" FROM base WHERE ${where} GROUP BY "mercadologicoId", mercadologico ORDER BY "skuCount" DESC`,
      products: `SELECT "productId", descricao, estoque, "lastSaleDate", "stockValue" FROM base WHERE ${where} ORDER BY descricao`,
    };
    const rows = (await this.pg.query(`${base} ${statements[level]}`, params)).rows;
    if (level !== 'products' || rows.length === 0) return rows;
    const classes = await this.curvaProdutos(Number(drillStoreId), Number(mercadologicoId), referenceDate);
    return rows.map((row) => ({ ...row, curvaAbc: classes.get(Number(row.productId)) ?? null }));
  }

  private async curvaProdutos(storeId: number, mercadologicoId: number, referenceDate: string) {
    // Classify the entire market, not only products remaining in the stock filter.
    const { rows } = await this.pg.query(`
      SELECT v.id_produto AS "productId", SUM(v.valortotal) AS faturamento
      FROM public.venda v
      JOIN public.produto p ON p.id = v.id_produto
      WHERE v.id_loja = $1 AND p.mercadologico1 = $2
        AND v.data BETWEEN ($3::date - INTERVAL '29 days') AND $3::date AND v.quantidade > 0
      GROUP BY v.id_produto HAVING SUM(v.valortotal) > 0`, [storeId, mercadologicoId, referenceDate]);
    return new Map(classificarCurvaAbc(rows, (row) => Number(row.faturamento))
      .map(({ linha, classe }) => [Number(linha.productId), classe]));
  }

  private coberturaBase() {
    return `WITH media_venda AS (
      SELECT id_loja, id_produto, quantidade AS media_diaria
      FROM public.vendamedia
      WHERE id_loja = ANY($1::int[])
    ), base AS (
      SELECT l.id AS "storeId", l.descricao AS loja, p.mercadologico1 AS "mercadologicoId", m.descricao AS mercadologico,
        p.id AS "productId", p.descricaocompleta AS descricao, pc.estoque,
        ROUND(pc.estoque * COALESCE(pc.customediocomimposto, 0), 2) AS "stockValue",
        ROUND(pc.estoque / NULLIF(vm.media_diaria, 0), 1) AS "coverageDays",
        CASE WHEN vm.media_diaria IS NULL OR vm.media_diaria = 0 OR pc.estoque / NULLIF(vm.media_diaria, 0) > 90 THEN 'MAIS_90'
          WHEN pc.estoque / NULLIF(vm.media_diaria, 0) <= 30 THEN 'ATE_30'
          WHEN pc.estoque / NULLIF(vm.media_diaria, 0) <= 60 THEN 'DE_31_A_60'
          ELSE 'DE_61_A_90' END AS faixa
      FROM public.produtocomplemento pc
      JOIN public.produto p ON p.id = pc.id_produto
      JOIN public.loja l ON l.id = pc.id_loja
      JOIN public.mercadologico m ON m.nivel = 1 AND m.mercadologico1 = p.mercadologico1
      LEFT JOIN media_venda vm ON vm.id_loja = pc.id_loja AND vm.id_produto = pc.id_produto
      WHERE pc.id_loja = ANY($1::int[]) AND $2::date IS NOT NULL AND pc.id_situacaocadastro = 1 AND COALESCE(pc.estoque, 0) > 0
    )`;
  }

  async detalhe(userId: number, storeIds: number[], initialDate: string, finalDate: string, mercadologico1: number, mercadologico2: number | null, buyerId: number | null) {
    this.validarUsuarioOkr(userId);
    if (!Number.isInteger(mercadologico1) || !initialDate || !finalDate) throw new BadRequestException("Informe mercadológico e período.");
    this.validarPeriodo(initialDate, finalDate);
    await this.validarLojas(userId, storeIds);
    const allowedMercadologicos = await this.mercadologicosPermitidos(userId, buyerId);
    if (allowedMercadologicos != null && !allowedMercadologicos.has(mercadologico1)) {
      throw new ForbiddenException("Você não tem permissão para consultar este mercadológico.");
    }
    const salesBuyerIds = this.compradoresVenda(buyerId);
    const productLevel = mercadologico2 != null;
    const { rows } = await this.pg.query(`
      WITH vendas AS (
        SELECT ${productLevel ? "p.id AS \"productId\", p.descricaocompleta AS descricao," : "p.mercadologico2 AS \"mercadologico2\", m2.descricao,"}
          ROUND(SUM(v.valortotal), 2) AS faturamento,
          ROUND(SUM(v.valortotal - (v.quantidade * v.customediosemimposto)), 2) AS lucro
        FROM public.venda v
        JOIN public.produto p ON p.id = v.id_produto
        ${productLevel ? "" : "JOIN public.mercadologico m2 ON m2.nivel = 2 AND m2.mercadologico1 = p.mercadologico1 AND m2.mercadologico2 = p.mercadologico2"}
        WHERE v.id_loja = ANY($1::int[]) AND v.data BETWEEN $2::date AND $3::date AND v.quantidade > 0
          AND p.mercadologico1 = $4 AND ($5::int[] IS NULL OR v.id_comprador = ANY($5::int[]))
          ${productLevel ? "AND p.mercadologico2 = $6" : ""}
        GROUP BY ${productLevel ? "p.id, p.descricaocompleta" : "p.mercadologico2, m2.descricao"}
      ) SELECT *, ROUND(100 * faturamento / NULLIF(SUM(faturamento) OVER (), 0), 2) AS percentual,
        CASE WHEN SUM(faturamento) OVER () = 0 THEN 'C' WHEN SUM(faturamento) OVER (ORDER BY faturamento DESC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) / SUM(faturamento) OVER () <= .5 THEN 'A' WHEN SUM(faturamento) OVER (ORDER BY faturamento DESC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) / SUM(faturamento) OVER () <= .75 THEN 'B' ELSE 'C' END AS "curvaAbc"
      FROM vendas ORDER BY faturamento DESC`, productLevel ? [storeIds, initialDate, finalDate, mercadologico1, salesBuyerIds, mercadologico2] : [storeIds, initialDate, finalDate, mercadologico1, salesBuyerIds]);
    return rows;
  }

  private validarData(value: string) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException("Data invalida.");
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException("Data invalida.");
    return date;
  }

  private validarPeriodo(initialDate: string, finalDate: string) {
    if (this.validarData(initialDate) > this.validarData(finalDate)) throw new BadRequestException("Periodo invalido.");
  }

  private inicioDaSemana(value: Date) {
    const day = value.getUTCDay();
    const offset = day === 0 ? -6 : 1 - day;
    value.setUTCDate(value.getUTCDate() + offset);
    return value;
  }

  private async validarLojas(userId: number, storeIds: number[]) {
    if (!Number.isInteger(userId) || userId < 0) throw new ForbiddenException("Usuario invalido.");
    if (!storeIds.length || storeIds.some((id) => !Number.isInteger(id) || id < 1)) throw new BadRequestException("Informe lojas validas.");
    if (userId === 0) return;
    const grants = await this.prisma.userPermission.findMany({
      where: { userId, permission: { code: "okr-compradores:consultar", active: true } },
      select: { storeId: true },
    });
    if (grants.some((grant) => grant.storeId === null)) return;
    const allowed = new Set(grants.map((grant) => grant.storeId).filter((id): id is number => typeof id === "number"));
    const denied = storeIds.filter((id) => !allowed.has(id));
    if (denied.length) throw new ForbiddenException(`Você não tem permissão para consultar as lojas: ${denied.join(", ")}.`);
  }

  private validarUsuarioOkr(userId: number) {
    if (userId === 0) return;
    if (!OKR_VIEWER_USER_IDS.includes(userId)) {
      throw new ForbiddenException("Somente Kauã, Richard e Michael podem consultar o OKR de Compras.");
    }
  }

  // VR buyer IDs and PDT login IDs are separate namespaces. Kaua is the only active OKR buyer;
  // Thiago's VR buyer remains in the sales filter so current-month data is not lost.
  private readonly buyerConfigs: Record<number, OkrBuyerConfig> = {
    8: { pdtUserId: 9, salesBuyerIds: [8, 7], mercadologicoIds: [4, 5, 6, 7, 8, 9, 10, 11, 21, 24], active: true },
  };

  private async mercadologicosPermitidos(userId: number, buyerId: number | null = null) {
    const buyerConfig = buyerId == null ? null : this.buyerConfigs[buyerId];
    if (buyerId != null && (!Number.isInteger(buyerId) || buyerConfig == null || !buyerConfig.active)) {
      throw new BadRequestException("Comprador sem vinculo configurado no OKR.");
    }
    let allowed: Set<number> | null = null;
    if (userId !== 0) {
      const canEdit = OKR_TARGET_EDITOR_USER_IDS.includes(userId) && await this.prisma.userPermission.findFirst({
        where: { userId, permission: { code: "okr-compradores:editar-metas", active: true } }, select: { id: true },
      });
      if (!canEdit) {
        const responsibilities = await this.prisma.okrBuyerResponsibility.findMany({ where: { userId }, select: { mercadologico1: true } });
        const fallback = Object.values(this.buyerConfigs).find((config) => config.pdtUserId === userId)?.mercadologicoIds ?? [];
        allowed = new Set(responsibilities.length ? responsibilities.map((item) => item.mercadologico1) : fallback);
      }
    }
    if (buyerId == null) return allowed;
    const responsibilities = await this.prisma.okrBuyerResponsibility.findMany({
      where: { userId: buyerConfig!.pdtUserId }, select: { mercadologico1: true },
    });
    const selected = responsibilities.length ? responsibilities.map((item) => item.mercadologico1) : buyerConfig!.mercadologicoIds;
    return new Set(selected.filter((id) => allowed == null || allowed.has(id)));
  }

  private compradoresAtivos() {
    return Object.entries(this.buyerConfigs).filter(([, config]) => config.active).map(([buyerId]) => Number(buyerId));
  }

  private compradoresVenda(buyerId: number | null) {
    if (buyerId == null) return null;
    const config = this.buyerConfigs[buyerId];
    if (config == null || !config.active) throw new BadRequestException("Comprador sem vinculo configurado no OKR.");
    return config.salesBuyerIds;
  }
}
