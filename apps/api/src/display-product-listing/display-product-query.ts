export interface ProductFilterInput {
  storeId: number;
  productId?: number;
  productIds?: number[];
  barcode?: string;
  description?: string;
  merchandisingPaths?: string[];
}

export interface BuiltProductFilter {
  whereSql: string;
  parameters: unknown[];
}

export interface ProductSearchRow {
  idProduto: number;
  descricaoCompleta: string;
  descricaoLojaVirtual: string | null;
  codigoBarras: string;
  precoNormal: string | null;
  precoOferta: string | null;
  precoConnect: string | null;
  mercadologico1: number | null;
  descricaoMercadologico1: string | null;
  mercadologico2: number | null;
  descricaoMercadologico2: string | null;
  mercadologico3: number | null;
  descricaoMercadologico3: string | null;
  mercadologico4: number | null;
  descricaoMercadologico4: string | null;
  mercadologico5: number | null;
  descricaoMercadologico5: string | null;
}

export function buildBarcodeLookupCandidates(value: string): string[] {
  const original = value.trim();
  const withoutLeadingZeros = original.replace(/^0+(?=\d)/, "") || "0";
  return original === withoutLeadingZeros
    ? [original]
    : [original, withoutLeadingZeros];
}

export function buildProductFilter(
  input: ProductFilterInput,
): BuiltProductFilter {
  const parameters: unknown[] = [input.storeId];
  const where = [
    `EXISTS (
      SELECT 1
      FROM produtocomplemento pc_filter
      WHERE pc_filter.id_produto = p.id
        AND pc_filter.id_loja = $1::int
        AND pc_filter.id_situacaocadastro = 1
    )`,
  ];

  const addParameter = (value: unknown) => {
    parameters.push(value);
    return `$${parameters.length}`;
  };

  if (input.productId !== undefined) {
    where.push(`p.id = ${addParameter(input.productId)}::int`);
  }

  if (input.productIds !== undefined) {
    where.push(`p.id = ANY(${addParameter(input.productIds)}::int[])`);
  }

  if (input.barcode) {
    const reference = addParameter(buildBarcodeLookupCandidates(input.barcode));
    where.push(`EXISTS (
      SELECT 1
      FROM produtoautomacao pa_search
      WHERE pa_search.id_produto = p.id
        AND (
          pa_search.codigobarras::text = ANY(${reference}::text[])
          OR COALESCE(NULLIF(LTRIM(pa_search.codigobarras::text, '0'), ''), '0') = ANY(${reference}::text[])
        )
    )`);
  }

  if (input.description) {
    const reference = addParameter(input.description);
    where.push(`(
      STRPOS(LOWER(COALESCE(p.descricaocompleta, '')), LOWER(${reference}::text)) > 0
      OR EXISTS (
        SELECT 1
        FROM produtolojavirtual plv_search
        WHERE plv_search.id_produto = p.id
          AND STRPOS(LOWER(COALESCE(plv_search.descricao, '')), LOWER(${reference}::text)) > 0
      )
    )`);
  }

  const paths = [...new Set(input.merchandisingPaths ?? [])];
  if (paths.length > 0) {
    const pathPredicates = paths.map((path) => {
      const codes = path.split(".").map((code) => Number(code));
      return `(${codes
        .map(
          (code, index) =>
            `p.mercadologico${index + 1} = ${addParameter(code)}::int`,
        )
        .join(" AND ")})`;
    });
    where.push(`(${pathPredicates.join(" OR ")})`);
  }

  return { whereSql: where.join("\n      AND "), parameters };
}

const PRODUCT_SELECT = `
  SELECT
    p.id AS "idProduto",
    p.descricaocompleta AS "descricaoCompleta",
    plv.descricao AS "descricaoLojaVirtual",
    COALESCE(barcode.codigobarras, '') AS "codigoBarras",
    (CASE
      WHEN active_offer.id IS NOT NULL THEN active_offer.preconormal
      ELSE pc.precovenda
    END)::text AS "precoNormal",
    active_offer.precooferta::text AS "precoOferta",
    active_offer.precoconnect::text AS "precoConnect",
    p.mercadologico1 AS "mercadologico1",
    m1.descricao AS "descricaoMercadologico1",
    p.mercadologico2 AS "mercadologico2",
    m2.descricao AS "descricaoMercadologico2",
    p.mercadologico3 AS "mercadologico3",
    m3.descricao AS "descricaoMercadologico3",
    p.mercadologico4 AS "mercadologico4",
    m4.descricao AS "descricaoMercadologico4",
    p.mercadologico5 AS "mercadologico5",
    m5.descricao AS "descricaoMercadologico5"
  FROM produto p
  JOIN page_candidates page_candidate ON page_candidate.id = p.id
  JOIN LATERAL (
    SELECT pc_source.precovenda
    FROM produtocomplemento pc_source
    WHERE pc_source.id_produto = p.id
      AND pc_source.id_loja = $1::int
      AND pc_source.id_situacaocadastro = 1
    ORDER BY pc_source.id DESC
    LIMIT 1
  ) pc ON true
  LEFT JOIN LATERAL (
    SELECT pa_source.codigobarras::text AS codigobarras
    FROM produtoautomacao pa_source
    WHERE pa_source.id_produto = p.id
    ORDER BY
      pa_source.lojavirtual DESC NULLS LAST,
      pa_source.codigobarras ASC,
      pa_source.id ASC
    LIMIT 1
  ) barcode ON true
  LEFT JOIN LATERAL (
    SELECT NULLIF(BTRIM(plv_source.descricao), '') AS descricao
    FROM produtolojavirtual plv_source
    WHERE plv_source.id_produto = p.id
    ORDER BY
      (NULLIF(BTRIM(plv_source.descricao), '') IS NULL) ASC,
      plv_source.id DESC
    LIMIT 1
  ) plv ON true
  LEFT JOIN LATERAL (
    SELECT
      offer_source.id,
      offer_source.preconormal,
      offer_source.precooferta,
      COALESCE(direct_connect.precoconnect, family_connect.precoconnect) AS precoconnect
    FROM oferta offer_source
    LEFT JOIN LATERAL (
      SELECT NULLIF(connect_source.precoconnect, 0) AS precoconnect
      FROM connect.oferta connect_source
      WHERE connect_source.id_oferta = offer_source.id
        AND NULLIF(connect_source.precoconnect, 0) IS NOT NULL
      ORDER BY connect_source.prioridade DESC NULLS LAST, connect_source.id DESC
      LIMIT 1
    ) direct_connect ON true
    LEFT JOIN LATERAL (
      -- VRMaster can generate one offer per family member but attach Connect
      -- to only one of them. Inherit within that campaign, never by family alone.
      SELECT NULLIF(connect_source.precoconnect, 0) AS precoconnect
      FROM oferta family_offer
      JOIN produto family_product ON family_product.id = family_offer.id_produto
      JOIN connect.oferta connect_source ON connect_source.id_oferta = family_offer.id
      WHERE direct_connect.precoconnect IS NULL
        AND offer_source.controle > 0
        AND p.id_familiaproduto > 0
        AND family_offer.controle = offer_source.controle
        AND family_product.id_familiaproduto = p.id_familiaproduto
        AND family_product.id <> p.id
        AND family_offer.id_loja = offer_source.id_loja
        AND family_offer.datainicio = offer_source.datainicio
        AND family_offer.datatermino = offer_source.datatermino
        AND family_offer.id_situacaooferta = 1
        AND family_offer.datainicio <= CURRENT_DATE
        AND family_offer.datatermino >= CURRENT_DATE
        AND NULLIF(connect_source.precoconnect, 0) IS NOT NULL
      ORDER BY connect_source.prioridade DESC NULLS LAST, connect_source.id DESC,
        family_offer.id DESC
      LIMIT 1
    ) family_connect ON true
    WHERE offer_source.id_produto = p.id
      AND offer_source.id_loja = $1::int
      AND offer_source.datainicio <= CURRENT_DATE
      AND offer_source.datatermino >= CURRENT_DATE
      AND offer_source.id_situacaooferta = 1
    -- Normal/offer remain those of this product's offer. Effective Connect
    -- (direct or same family campaign) wins over an offer without Connect.
    ORDER BY
      (COALESCE(direct_connect.precoconnect, family_connect.precoconnect) IS NOT NULL) DESC,
      offer_source.datainicio DESC,
      offer_source.id DESC
    LIMIT 1
  ) active_offer ON true
  LEFT JOIN LATERAL (
    SELECT m.descricao FROM mercadologico m
    WHERE m.nivel = 1 AND m.mercadologico1 = p.mercadologico1
    ORDER BY m.id DESC LIMIT 1
  ) m1 ON true
  LEFT JOIN LATERAL (
    SELECT m.descricao FROM mercadologico m
    WHERE m.nivel = 2 AND m.mercadologico1 = p.mercadologico1
      AND m.mercadologico2 = p.mercadologico2
    ORDER BY m.id DESC LIMIT 1
  ) m2 ON true
  LEFT JOIN LATERAL (
    SELECT m.descricao FROM mercadologico m
    WHERE m.nivel = 3 AND m.mercadologico1 = p.mercadologico1
      AND m.mercadologico2 = p.mercadologico2
      AND m.mercadologico3 = p.mercadologico3
    ORDER BY m.id DESC LIMIT 1
  ) m3 ON true
  LEFT JOIN LATERAL (
    SELECT m.descricao FROM mercadologico m
    WHERE m.nivel = 4 AND m.mercadologico1 = p.mercadologico1
      AND m.mercadologico2 = p.mercadologico2
      AND m.mercadologico3 = p.mercadologico3
      AND m.mercadologico4 = p.mercadologico4
    ORDER BY m.id DESC LIMIT 1
  ) m4 ON true
  LEFT JOIN LATERAL (
    SELECT m.descricao FROM mercadologico m
    WHERE m.nivel = 5 AND m.mercadologico1 = p.mercadologico1
      AND m.mercadologico2 = p.mercadologico2
      AND m.mercadologico3 = p.mercadologico3
      AND m.mercadologico4 = p.mercadologico4
      AND m.mercadologico5 = p.mercadologico5
    ORDER BY m.id DESC LIMIT 1
  ) m5 ON true
`;

export function buildProductSearchQueries(
  input: ProductFilterInput,
  page: number,
  pageSize: number,
) {
  const filter = buildProductFilter(input);
  const limitReference = `$${filter.parameters.length + 1}`;
  const offsetReference = `$${filter.parameters.length + 2}`;
  return {
    countSql: `SELECT COUNT(*)::int AS total FROM produto p WHERE ${filter.whereSql}`,
    dataSql: `
      WITH page_candidates AS (
        SELECT p.id
        FROM produto p
        WHERE ${filter.whereSql}
        ORDER BY p.descricaocompleta, p.id
        LIMIT ${limitReference}::int OFFSET ${offsetReference}::int
      )
      ${PRODUCT_SELECT}
      ORDER BY p.descricaocompleta, p.id`,
    filterParameters: filter.parameters,
    dataParameters: [...filter.parameters, pageSize, (page - 1) * pageSize],
  };
}

export function buildFilteredProductIdsQuery(input: ProductFilterInput) {
  const filter = buildProductFilter(input);
  return {
    sql: `SELECT p.id AS "idProduto" FROM produto p WHERE ${filter.whereSql} ORDER BY p.id`,
    parameters: filter.parameters,
  };
}
