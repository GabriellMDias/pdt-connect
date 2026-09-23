WITH base AS (
  SELECT venda.id, venda.id_produto, produto.descricaocompleta AS produto,
    venda.data, COALESCE(cc.descricao, 'Sem Centro de Custo') AS centrocusto,
    venda.quantidade, venda.customediocomimposto AS custocomimposto,
    venda.precovenda, venda.customediosemimposto AS custosemimposto,
    venda.id_loja, comprador.nome, loja.descricao AS loja,
    produto.id_tipoembalagem, venda.valortotal,
    venda.icmsdebito AS taxa_icms, venda.piscofins AS taxa_piscofins,
    venda.operacional, a.situacaotributaria
  FROM venda
  INNER JOIN produto ON venda.id_produto = produto.id
  INNER JOIN loja ON loja.id = venda.id_loja
  INNER JOIN fornecedor fl ON fl.id = loja.id_fornecedor
  INNER JOIN produtoaliquota pa ON pa.id_produto = venda.id_produto AND pa.id_estado = fl.id_estado
  INNER JOIN aliquota a ON a.id = pa.id_aliquotaconsumidor
  INNER JOIN mercadologico m ON m.mercadologico1 = produto.mercadologico1 AND m.nivel = 1
  LEFT JOIN centrocusto cc ON cc.id = m.id_centrocusto
  LEFT JOIN comprador ON comprador.id = venda.id_comprador
  WHERE venda.data >= :periodo_start::date
    AND venda.data < (:periodo_end::date + INTERVAL '1 day')
    AND venda.id_loja = ANY(:lojas::int[])
    AND (cardinality(:centros_custo::int[]) = 0 OR COALESCE(cc.id, 0) = ANY(:centros_custo::int[]))
), calculos AS (
  SELECT base.*,
    valortotal * (taxa_icms / 100) AS debito,
    CASE WHEN situacaotributaria IN (0, 20)
      THEN (valortotal - valortotal * (taxa_icms / 100)) * (taxa_piscofins / 100)
      ELSE valortotal * (taxa_piscofins / 100) END AS pis,
    (custocomimposto * quantidade) - (custocomimposto * quantidade) *
      (COALESCE(ROUND((CASE WHEN situacaotributaria IN (0,20) THEN taxa_icms / 100 ELSE 0 END) * taxa_piscofins, 6), 0) / 100) AS custo_ajustado
  FROM base
)
SELECT id, id_produto, produto, data, centrocusto, quantidade,
  custocomimposto, precovenda, custosemimposto, id_loja, nome, loja,
  id_tipoembalagem, valortotal,
  ROUND(COALESCE(debito, 0), 6) AS icmsdebito,
  ROUND(COALESCE(quantidade * custosemimposto, 0), 6) AS totalcustosemimposto,
  ROUND(pis, 6) AS piscofins,
  CASE WHEN valortotal = 0 THEN 0 ELSE ROUND((valortotal - debito - pis
    - ((quantidade * precovenda) * (0.0 / 100))
    - valortotal * (operacional / 100) - quantidade * custosemimposto) / valortotal * 100, 4) END AS margemliquida,
  CASE WHEN valortotal = 0 THEN 0 ELSE ROUND((valortotal - debito - pis
    - ((quantidade * precovenda) * (0.0 / 100))
    - quantidade * custosemimposto) / valortotal * 100, 4) END AS margembruta,
  CASE WHEN custocomimposto * quantidade = 0 THEN 0 ELSE ROUND(valortotal / NULLIF(custo_ajustado / 100, 0) - 100, 4) END AS margemsbcusto,
  CASE WHEN valortotal = 0 THEN 0 ELSE ROUND(100 - custo_ajustado / (valortotal / 100), 4) END AS margemsbvenda,
  ROUND(COALESCE(valortotal - quantidade * custosemimposto - debito - pis
    - ((quantidade * precovenda) * (0.0 / 100)) - valortotal * (operacional / 100), 0), 6) AS lucro
FROM calculos
ORDER BY data, produto, id
