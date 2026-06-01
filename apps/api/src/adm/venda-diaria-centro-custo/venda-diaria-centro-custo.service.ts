import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import { VendaDiariaCentroCustoQueryDto } from "./dto/venda-diaria-centro-custo.query.dto";

type VendaDiariaCentroCustoRow = {
  data: string | Date;
  idLoja: number;
  loja: string | null;
  idCentroCusto: number;
  centroCusto: string;
  totalVenda: number;
};

type ConsultaVendaDiariaCentroCustoParams = [
  string,
  string,
  number[] | null,
  number[] | null,
];

const CODIGO_PERMISSAO = "venda-diaria-centro-custo:consultar";

const CONSULTA_VENDA_DIARIA_CENTRO_CUSTO = `
WITH base AS (
  SELECT
    venda.data,
    venda.id_loja,
    venda.loja,
    COALESCE(venda.id_centrocusto, 0) AS id_centrocusto,
    CASE
      WHEN venda.centrocusto IS NULL THEN 'SEM CENTRO CUSTO'
      ELSE venda.centrocusto
    END AS centrocusto,
    ROUND(SUM(venda.valortotal), 4) AS venda
  FROM (
    SELECT
      venda.id,
      venda.data,
      venda.id_produto,
      venda.quantidade,
      venda.valortotal,
      venda.id_loja,
      loja.descricao AS loja,
      cc.id AS id_centrocusto,
      cc.descricao AS centrocusto
    FROM venda
    INNER JOIN produto
      ON venda.id_produto = produto.id
    INNER JOIN mercadologico
      ON mercadologico.mercadologico1 = produto.mercadologico1
      AND mercadologico.nivel = 1
    INNER JOIN mercadologico m2
      ON m2.nivel = 2
      AND m2.mercadologico1 = produto.mercadologico1
      AND m2.mercadologico2 = produto.mercadologico2
    INNER JOIN mercadologico m3
      ON m3.nivel = 3
      AND m3.mercadologico1 = produto.mercadologico1
      AND m3.mercadologico2 = produto.mercadologico2
      AND m3.mercadologico3 = produto.mercadologico3
    INNER JOIN mercadologico m4
      ON m4.nivel = 4
      AND m4.mercadologico1 = produto.mercadologico1
      AND m4.mercadologico2 = produto.mercadologico2
      AND m4.mercadologico3 = produto.mercadologico3
      AND m4.mercadologico4 = produto.mercadologico4
    INNER JOIN mercadologico m5
      ON m5.nivel = 5
      AND m5.mercadologico1 = produto.mercadologico1
      AND m5.mercadologico2 = produto.mercadologico2
      AND m5.mercadologico3 = produto.mercadologico3
      AND m5.mercadologico4 = produto.mercadologico4
      AND m5.mercadologico5 = produto.mercadologico5
    LEFT JOIN centrocusto cc
      ON cc.id = mercadologico.id_centrocusto
    INNER JOIN comprador
      ON comprador.id = venda.id_comprador
    INNER JOIN loja
      ON loja.id = venda.id_loja
    INNER JOIN fornecedor
      ON fornecedor.id = produto.id_fornecedorfabricante
    LEFT JOIN (
      SELECT
        SUM(vsoi.valor) AS valor,
        vsoi.id_produto,
        vso.datainicio,
        vso.datatermino,
        vsol.id_loja
      FROM verbaselloutitem vsoi
      LEFT JOIN verbasellout vso
        ON vso.id = vsoi.id_verbasellout
      LEFT JOIN verbaselloutloja vsol
        ON vso.id = vsol.id_verbasellout
      GROUP BY
        vsoi.id_produto,
        vso.datainicio,
        vso.datatermino,
        vsol.id_loja
    ) AS sellout
      ON venda.id_produto = sellout.id_produto
      AND venda.data BETWEEN sellout.datainicio AND sellout.datatermino
      AND venda.id_loja = sellout.id_loja
    WHERE venda.data >= $1::date
      AND venda.data < ($2::date + INTERVAL '1 day')
      AND venda.quantidade > 0
      AND (
        $3::int[] IS NULL
        OR venda.id_loja = ANY($3::int[])
      )
      AND (
        $4::int[] IS NULL
        OR COALESCE(cc.id, 0) = ANY($4::int[])
      )
    GROUP BY
      venda.id,
      venda.data,
      venda.id_produto,
      venda.quantidade,
      venda.valortotal,
      venda.id_loja,
      loja.descricao,
      cc.id,
      cc.descricao
  ) AS venda
  INNER JOIN loja AS l
    ON l.id = venda.id_loja
  INNER JOIN fornecedor fl
    ON fl.id = l.id_fornecedor
  INNER JOIN produtoaliquota AS pa
    ON pa.id_produto = venda.id_produto
    AND pa.id_estado = fl.id_estado
  INNER JOIN aliquota AS a
    ON a.id = pa.id_aliquotaconsumidor
  GROUP BY
    venda.data,
    venda.id_loja,
    venda.loja,
    venda.id_centrocusto,
    venda.centrocusto
)
SELECT
  base.data::date AS data,
  base.id_loja AS "idLoja",
  base.loja AS loja,
  base.id_centrocusto AS "idCentroCusto",
  base.centrocusto AS "centroCusto",
  SUM(base.venda) AS "totalVenda"
FROM base
GROUP BY
  base.data,
  base.id_loja,
  base.loja,
  base.id_centrocusto,
  base.centrocusto
ORDER BY
  base.data,
  base.id_loja,
  base.centrocusto;
`;

@Injectable()
export class VendaDiariaCentroCustoService {
  constructor(
    private readonly pg: PgService,
    private readonly prisma: PrismaService,
  ) {}

  async run(userId: number, dto: VendaDiariaCentroCustoQueryDto) {
    this.validarIntervaloDatas(dto.initialDate, dto.finalDate);

    const idsLoja = await this.resolverIdsLojaPermitidos(
      userId,
      this.normalizarIds(dto.storeIds),
    );
    const idsCentroCusto = this.normalizarIds(dto.costCenterIds);

    const parametros: ConsultaVendaDiariaCentroCustoParams = [
      dto.initialDate,
      dto.finalDate,
      idsLoja,
      idsCentroCusto,
    ];

    try {
      const { rows } = await this.pg.query<
        VendaDiariaCentroCustoRow,
        ConsultaVendaDiariaCentroCustoParams
      >(CONSULTA_VENDA_DIARIA_CENTRO_CUSTO, parametros);

      return rows.map((row) => ({
        ...row,
        data: this.formatarData(row.data),
        totalVenda: Number(row.totalVenda ?? 0),
      }));
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }

      console.error(
        "Database query failed at venda diaria centro custo report:",
        error,
      );
      throw new InternalServerErrorException(
        "Falha ao gerar relatorio Venda diaria por centro de custo. Tente novamente mais tarde.",
      );
    }
  }

  private normalizarIds(ids?: number[]) {
    if (!ids?.length) {
      return null;
    }

    return [...new Set(ids)].sort((atual, proximo) => atual - proximo);
  }

  private async resolverIdsLojaPermitidos(
    userId: number,
    idsLojaSolicitados: number[] | null,
  ) {
    if (userId === 0) {
      return idsLojaSolicitados;
    }

    if (!Number.isInteger(userId) || userId < 0) {
      throw new ForbiddenException("Usuario invalido.");
    }

    const grants = await this.prisma.userPermission.findMany({
      where: {
        userId,
        permission: { code: CODIGO_PERMISSAO },
      },
      select: { storeId: true },
    });

    if (grants.some((grant) => grant.storeId === null)) {
      return idsLojaSolicitados;
    }

    const lojasPermitidas = new Set(
      grants
        .map((grant) => grant.storeId)
        .filter((storeId): storeId is number => typeof storeId === "number"),
    );

    if (!idsLojaSolicitados) {
      const idsPermitidos = Array.from(lojasPermitidas).sort(
        (atual, proximo) => atual - proximo,
      );

      if (idsPermitidos.length === 0) {
        throw new ForbiddenException(
          "Voce nao tem permissao para consultar lojas.",
        );
      }

      return idsPermitidos;
    }

    const lojasNegadas = idsLojaSolicitados.filter(
      (storeId) => !lojasPermitidas.has(storeId),
    );
    if (lojasNegadas.length > 0) {
      throw new ForbiddenException(
        `Voce nao tem permissao para consultar as lojas: ${lojasNegadas.join(", ")}.`,
      );
    }

    return idsLojaSolicitados;
  }

  private validarIntervaloDatas(initialDate: string, finalDate: string) {
    const dataInicial = this.parseDataSomente(initialDate);
    const dataFinal = this.parseDataSomente(finalDate);

    if (dataInicial.getTime() > dataFinal.getTime()) {
      throw new BadRequestException(
        "initialDate nao pode ser maior que finalDate.",
      );
    }
  }

  private parseDataSomente(value: string): Date {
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

  private formatarData(value: string | Date) {
    if (value instanceof Date) {
      return value.toISOString().slice(0, 10);
    }

    return String(value).slice(0, 10);
  }
}
