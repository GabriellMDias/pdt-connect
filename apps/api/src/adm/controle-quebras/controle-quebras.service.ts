import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import {
  classificarCurvaAbc,
  type ClasseCurvaAbc,
} from "../shared/abc-classification";
import { ControleQuebrasQueryDto } from "./dto/controle-quebras.query.dto";

type ControleQuebrasDbRow = {
  mercadologico1: number | null;
  mercadologico1Descricao: string | null;
  mercadologico2: number | null;
  mercadologico2Descricao: string | null;
  produto: number;
  descricao: string;
  volumeQuebra: number;
  valorQuebra: number;
  percentualVolume: number;
  percentualValor: number;
  faturamento: number;
  percentualQuebraFaturamento: number;
};

type ControleQuebrasRow = ControleQuebrasDbRow & {
  curva_abc_volume_mercadologico1: ClasseCurvaAbc;
  curva_abc_valor_mercadologico1: ClasseCurvaAbc;
  curva_abc_volume_mercadologico2: ClasseCurvaAbc;
  curva_abc_valor_mercadologico2: ClasseCurvaAbc;
};

type ControleQuebrasParams = [string, string, number[] | null, string[] | null];
type CampoCurvaControleQuebras = "volumeQuebra" | "valorQuebra";

type ResultadoClassificacaoControleQuebras = Pick<
  ControleQuebrasRow,
  | "curva_abc_volume_mercadologico1"
  | "curva_abc_valor_mercadologico1"
  | "curva_abc_volume_mercadologico2"
  | "curva_abc_valor_mercadologico2"
>;

type ConfiguracaoClassificacaoControleQuebras = {
  campo: CampoCurvaControleQuebras;
  propriedade: keyof ResultadoClassificacaoControleQuebras;
};

type ParMercadologico = {
  mercadologico1: number;
  mercadologico2: number;
};

const CODIGO_PERMISSAO = "controle-quebras:consultar";
const CONFIGURACOES_CLASSIFICACAO_MERCADOLOGICO1: readonly ConfiguracaoClassificacaoControleQuebras[] =
  [
    {
      campo: "volumeQuebra",
      propriedade: "curva_abc_volume_mercadologico1",
    },
    {
      campo: "valorQuebra",
      propriedade: "curva_abc_valor_mercadologico1",
    },
  ];
const CONFIGURACOES_CLASSIFICACAO_MERCADOLOGICO2: readonly ConfiguracaoClassificacaoControleQuebras[] =
  [
    {
      campo: "volumeQuebra",
      propriedade: "curva_abc_volume_mercadologico2",
    },
    {
      campo: "valorQuebra",
      propriedade: "curva_abc_valor_mercadologico2",
    },
  ];

const CONSULTA_CONTROLE_QUEBRAS = `
WITH quebra_base AS (
  SELECT
    p.mercadologico1,
    m1.descricao AS mercadologico_1,
    p.mercadologico2,
    m2.descricao AS mercadologico_2,
    q.id_produto AS produto,
    p.descricaocompleta AS descricao,
    SUM(q.quantidade) AS volume_quebra,
    ROUND(SUM(q.quantidade * q.customediocomimposto), 4) AS valor_quebra
  FROM public.quebra q
  INNER JOIN produto p
    ON p.id = q.id_produto
  INNER JOIN mercadologico m1
    ON m1.nivel = 1
    AND m1.mercadologico1 = p.mercadologico1
  INNER JOIN mercadologico m2
    ON m2.nivel = 2
    AND m2.mercadologico1 = p.mercadologico1
    AND m2.mercadologico2 = p.mercadologico2
  WHERE q.data >= $1::date
    AND q.data < ($2::date + INTERVAL '1 day')
    AND q.quantidade > 0
    AND (
      $3::int[] IS NULL
      OR q.id_loja = ANY($3::int[])
    )
    AND (
      $4::text[] IS NULL
      OR CONCAT(p.mercadologico1, ':', p.mercadologico2) = ANY($4::text[])
    )
  GROUP BY
    p.mercadologico1,
    m1.descricao,
    p.mercadologico2,
    m2.descricao,
    q.id_produto,
    p.descricaocompleta
),
venda_base AS (
  SELECT
    v.id_produto AS produto,
    ROUND(SUM(v.valortotal), 4) AS faturamento
  FROM venda v
  INNER JOIN produto p
    ON p.id = v.id_produto
  WHERE v.data >= $1::date
    AND v.data < ($2::date + INTERVAL '1 day')
    AND v.quantidade > 0
    AND (
      $3::int[] IS NULL
      OR v.id_loja = ANY($3::int[])
    )
    AND (
      $4::text[] IS NULL
      OR CONCAT(p.mercadologico1, ':', p.mercadologico2) = ANY($4::text[])
    )
  GROUP BY
    v.id_produto
),
totais AS (
  SELECT
    SUM(volume_quebra) AS total_volume_quebra,
    SUM(valor_quebra) AS total_valor_quebra
  FROM quebra_base
)
SELECT
  qb.mercadologico1 AS "mercadologico1",
  qb.mercadologico_1 AS "mercadologico1Descricao",
  qb.mercadologico2 AS "mercadologico2",
  qb.mercadologico_2 AS "mercadologico2Descricao",
  qb.produto AS "produto",
  qb.descricao AS "descricao",
  qb.volume_quebra AS "volumeQuebra",
  qb.valor_quebra AS "valorQuebra",
  CASE
    WHEN COALESCE(t.total_volume_quebra, 0) = 0 THEN 0
    ELSE ROUND((qb.volume_quebra / t.total_volume_quebra) * 100, 4)
  END AS "percentualVolume",
  CASE
    WHEN COALESCE(t.total_valor_quebra, 0) = 0 THEN 0
    ELSE ROUND((qb.valor_quebra / t.total_valor_quebra) * 100, 4)
  END AS "percentualValor",
  COALESCE(vb.faturamento, 0) AS "faturamento",
  CASE
    WHEN COALESCE(vb.faturamento, 0) = 0 THEN 0
    ELSE ROUND((qb.valor_quebra / vb.faturamento) * 100, 4)
  END AS "percentualQuebraFaturamento"
FROM quebra_base qb
CROSS JOIN totais t
LEFT JOIN venda_base vb
  ON vb.produto = qb.produto
ORDER BY qb.valor_quebra DESC;
`;

@Injectable()
export class ControleQuebrasService {
  constructor(
    private readonly pg: PgService,
    private readonly prisma: PrismaService,
  ) {}

  async run(userId: number, dto: ControleQuebrasQueryDto) {
    this.validarIntervaloDatas(dto.initialDate, dto.finalDate);

    const idsLoja = await this.resolverIdsLojaPermitidos(
      userId,
      this.normalizarIds(dto.storeIds),
    );
    const paresMercadologicos = this.normalizarParesMercadologicos(
      dto.mercadologicoPair,
    );
    const parametros: ControleQuebrasParams = [
      dto.initialDate,
      dto.finalDate,
      idsLoja,
      paresMercadologicos,
    ];

    try {
      const { rows } = await this.pg.query<
        ControleQuebrasDbRow,
        ControleQuebrasParams
      >(CONSULTA_CONTROLE_QUEBRAS, parametros);

      return this.adicionarClassificacoesCurvaAbc(
        rows.map((row) => this.normalizarLinha(row)),
      );
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }

      console.error("Database query failed at controle quebras report:", error);
      throw new InternalServerErrorException(
        "Falha ao gerar relatorio Controle de Quebras. Tente novamente mais tarde.",
      );
    }
  }

  private adicionarClassificacoesCurvaAbc(
    rows: ControleQuebrasDbRow[],
  ): ControleQuebrasRow[] {
    const classificacoesPorLinha = new Map<
      ControleQuebrasDbRow,
      ResultadoClassificacaoControleQuebras
    >(rows.map((row) => [row, {} as ResultadoClassificacaoControleQuebras]));

    const gruposMercadologico1 = this.agruparLinhas(
      rows,
      this.obterChaveMercadologico1,
    );
    const gruposMercadologico2 = this.agruparLinhas(
      rows,
      this.obterChaveMercadologico2,
    );

    this.aplicarClassificacoesPorGrupo(
      gruposMercadologico1,
      CONFIGURACOES_CLASSIFICACAO_MERCADOLOGICO1,
      classificacoesPorLinha,
    );
    this.aplicarClassificacoesPorGrupo(
      gruposMercadologico2,
      CONFIGURACOES_CLASSIFICACAO_MERCADOLOGICO2,
      classificacoesPorLinha,
    );

    return rows.map((row) => ({
      ...row,
      ...classificacoesPorLinha.get(row)!,
    }));
  }

  private aplicarClassificacoesPorGrupo(
    grupos: Map<string, ControleQuebrasDbRow[]>,
    configuracoes: readonly ConfiguracaoClassificacaoControleQuebras[],
    classificacoesPorLinha: Map<
      ControleQuebrasDbRow,
      ResultadoClassificacaoControleQuebras
    >,
  ) {
    for (const rowsGrupo of grupos.values()) {
      for (const configuracao of configuracoes) {
        const classificacoesDoGrupo = this.classificarGrupoPorCampo(
          rowsGrupo,
          configuracao.campo,
        );

        for (const [row, classe] of classificacoesDoGrupo) {
          classificacoesPorLinha.get(row)![configuracao.propriedade] = classe;
        }
      }
    }
  }

  private classificarGrupoPorCampo(
    rowsGrupo: ControleQuebrasDbRow[],
    campo: CampoCurvaControleQuebras,
  ): Map<ControleQuebrasDbRow, ClasseCurvaAbc> {
    const classificacoesPorLinha = new Map<
      ControleQuebrasDbRow,
      ClasseCurvaAbc
    >();

    for (const resultado of classificarCurvaAbc(
      rowsGrupo,
      (row) => row[campo],
    )) {
      classificacoesPorLinha.set(resultado.linha, resultado.classe);
    }

    return classificacoesPorLinha;
  }

  private agruparLinhas(
    rows: ControleQuebrasDbRow[],
    obterChave: (row: ControleQuebrasDbRow) => string,
  ) {
    const grupos = new Map<string, ControleQuebrasDbRow[]>();

    for (const row of rows) {
      const chaveGrupo = obterChave(row);
      const rowsGrupo = grupos.get(chaveGrupo);
      if (rowsGrupo) {
        rowsGrupo.push(row);
        continue;
      }

      grupos.set(chaveGrupo, [row]);
    }

    return grupos;
  }

  private obterChaveMercadologico1(row: ControleQuebrasDbRow) {
    return String(row.mercadologico1);
  }

  private obterChaveMercadologico2(row: ControleQuebrasDbRow) {
    return `${row.mercadologico1}:${row.mercadologico2}`;
  }

  private normalizarLinha(row: ControleQuebrasDbRow): ControleQuebrasDbRow {
    return Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === "number" ? Number(value) : value,
      ]),
    ) as ControleQuebrasDbRow;
  }

  private normalizarIds(ids?: number[]) {
    if (!ids?.length) {
      return null;
    }

    return [...new Set(ids)].sort((atual, proximo) => atual - proximo);
  }

  private normalizarParesMercadologicos(pares?: string[]) {
    if (!pares?.length) {
      return null;
    }

    const paresNormalizados = new Set(
      pares.map((par) => this.serializarParMercadologico(par)),
    );

    return Array.from(paresNormalizados).sort((atual, proximo) =>
      atual.localeCompare(proximo, "pt-BR"),
    );
  }

  private serializarParMercadologico(par: string) {
    const parMercadologico = this.parseParMercadologico(par);
    return `${parMercadologico.mercadologico1}:${parMercadologico.mercadologico2}`;
  }

  private parseParMercadologico(par: string): ParMercadologico {
    const match = /^(\d+):(\d+)$/.exec(String(par).trim());
    if (!match) {
      throw new BadRequestException(
        "mercadologicoPair deve estar no formato mercadologico1:mercadologico2.",
      );
    }

    return {
      mercadologico1: Number(match[1]),
      mercadologico2: Number(match[2]),
    };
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
}
