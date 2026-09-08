import {
  buildBarcodeLookupCandidates,
  buildFilteredProductIdsQuery,
  buildProductSearchQueries,
} from "./display-product-query";

describe("display product VRMaster query", () => {
  it("preserva o código digitado e cria candidato sem zeros à esquerda", () => {
    expect(buildBarcodeLookupCandidates("0070847033301")).toEqual([
      "0070847033301",
      "70847033301",
    ]);
    expect(buildBarcodeLookupCandidates("0000")).toEqual(["0000", "0"]);
  });

  it("combina loja, id, código, descrição, mercadológicos e paginação com parâmetros", () => {
    const query = buildProductSearchQueries(
      {
        storeId: 7,
        productId: 10818,
        barcode: "0070847033301",
        description: "Arroz 5kg",
        merchandisingPaths: ["1.2", "3.4.5"],
      },
      3,
      25,
    );

    expect(query.filterParameters).toEqual([
      7,
      10818,
      ["0070847033301", "70847033301"],
      "Arroz 5kg",
      1,
      2,
      3,
      4,
      5,
    ]);
    expect(query.dataParameters).toEqual([...query.filterParameters, 25, 50]);
    expect(query.dataSql).toContain("pa_search.codigobarras::text");
    expect(query.dataSql).toContain("STRPOS(LOWER");
    expect(query.dataSql).toContain("p.mercadologico2");
    expect(query.dataSql).toContain("LIMIT $10::int OFFSET $11::int");
  });

  it("resolve as cardinalidades explicitamente e mantém decimais como texto", () => {
    const query = buildProductSearchQueries({ storeId: 1 }, 1, 50);

    expect(query.dataSql).not.toContain("DISTINCT");
    expect(query.dataSql.match(/JOIN LATERAL/g)?.length).toBeGreaterThanOrEqual(
      9,
    );
    expect(query.dataSql).toContain("ORDER BY pa_source.codigobarras ASC");
    expect(query.dataSql).toContain("offer_source.datainicio DESC");
    expect(query.dataSql).toContain(
      "connect_source.prioridade DESC NULLS LAST",
    );
    expect(query.dataSql).toContain("NULLIF(connect_source.precoconnect, 0)");
    expect(query.dataSql).toContain('END)::text AS "precoNormal"');
    expect(query.dataSql).toContain("active_offer.precooferta::text");
  });

  it("reutiliza a mesma regra de filtros na seleção de todos", () => {
    const query = buildFilteredProductIdsQuery({
      storeId: 2,
      description: "café",
      merchandisingPaths: ["10.20"],
    });
    expect(query.sql).toContain("pc_filter.id_loja = $1::int");
    expect(query.sql).toContain("pa_filter.lojavirtual = true");
    expect(query.sql).toContain("p.mercadologico1 = $3::int");
    expect(query.parameters).toEqual([2, "café", 10, 20]);
  });
});
