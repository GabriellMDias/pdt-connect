export const CONVENIADO_FECHAMENTO_CONFIG_QUERY = `
SELECT fechamentoporloja, id_lojapadraorecebimento
FROM conveniadofechamentoconfiguracao;
`;

export const FLUXO_CAIXA_CONFIG_QUERY = `
SELECT *
FROM fluxocaixaconfiguracao;
`;

export const INITIAL_BALANCE_ACCOUNTS_QUERY = `
SELECT
  LPAD(bc.id::varchar, 3, '0') || ' - ' || bc.descricao AS "description",
  0 AS "sequence",
  COALESCE(SUM(cb.saldo), 0) AS "value"
FROM conciliacaobancaria AS cb
INNER JOIN banco AS bc
  ON bc.id = cb.id_banco
INNER JOIN bancoconta AS bcc
  ON bcc.id_banco = bc.id
 AND bcc.agencia = cb.agencia
 AND bcc.conta = cb.conta
WHERE cb.data = (
  SELECT MAX(data)
  FROM conciliacaobancaria cb1
  WHERE cb1.id_banco = bc.id
    AND cb1.agencia = bcc.agencia
    AND cb1.conta = bcc.conta
    AND data < $1::date
)
  AND bcc.fluxocaixa = true
  AND bcc.id_loja = ANY($2::int[])
GROUP BY bc.id, bc.descricao
ORDER BY bc.id, bc.descricao;
`;

export const CASH_SALE_FORECAST_QUERY = `
WITH vendavistadia AS (
  SELECT
    28 AS sequence,
    LPAD(tr.id::varchar, 3, '0') || ' - ' || tr.descricao AS description,
    c.data::date AS data,
    SUM(ci.valor) AS value
  FROM caixa AS c
  INNER JOIN caixaitem AS ci
    ON ci.id_caixa = c.id
  INNER JOIN tiporecebivel AS tr
    ON tr.id = ci.id_tiporecebivel
  INNER JOIN tipovistaprazo AS tvp
    ON tvp.id = tr.id_tipovistaprazo
  WHERE tvp.id = 0
    AND c.data BETWEEN ($1::date - INTERVAL '30 days') AND $1::date
    AND c.id_loja = ANY($2::int[])
  GROUP BY tr.id, tr.descricao, c.data::date
),
vendavistaitem AS (
  SELECT
    description,
    sequence,
    TO_CHAR(data, 'D')::int AS weekday,
    ROUND(AVG(value), 2) AS value
  FROM vendavistadia
  GROUP BY description, sequence, TO_CHAR(data, 'D')::int
),
fluxo AS (
  SELECT
    description,
    sequence,
    weekday,
    value
  FROM vendavistaitem

  UNION ALL

  SELECT
    '( + ) VENDA A VISTA'::varchar AS description,
    27 AS sequence,
    weekday,
    SUM(value) AS value
  FROM vendavistaitem
  GROUP BY weekday
)
SELECT
  description AS "description",
  sequence AS "sequence",
  weekday AS "weekday",
  COALESCE(value, 0) AS "value"
FROM fluxo
ORDER BY sequence, description, weekday;
`;

export const MONTHLY_FLOW_DETAIL_QUERY = `
WITH pagarfornecedorvencido AS (
  SELECT
    1 AS sequencia,
    '( - ) PAGAMENTOS VENCIDOS'::varchar AS tipo,
    $1::date AS data,
    SUM(
      pfp.valor + pfp.valoracrescimo - (
        (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelacontrato WHERE id_pagarfornecedorparcela = pfp.id) +
        (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparceladevolucao WHERE id_pagarfornecedorparcela = pfp.id) +
        (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelacheque WHERE id_pagarfornecedorparcela = pfp.id) +
        (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaverba WHERE id_pagarfornecedorparcela = pfp.id) +
        (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaadiantamento WHERE id_pagarfornecedorparcela = pfp.id) +
        (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaabatimento WHERE id_pagarfornecedorparcela = pfp.id)
      )
    ) AS valor
  FROM pagarfornecedorparcela AS pfp
  INNER JOIN pagarfornecedor AS pf
    ON pf.id = pfp.id_pagarfornecedor
  WHERE pfp.datavencimento < $1::date
    AND pf.id_loja = ANY($3::int[])
    AND pfp.id_situacaopagarfornecedorparcela = 0
),
recebimentosvencidosativos AS (
  SELECT
    2 AS sequencia,
    '( + ) RECEBIMENTOS VENCIDOS ATIVOS'::varchar AS tipo,
    $1::date AS data,
    0::numeric AS valor
),
conveniovencido AS (
  SELECT
    3 AS sequencia,
    'RECEBIMENTO CONVENIO VENCIDO'::varchar AS tipo,
    $1::date AS data,
    SUM(
      rc.valorliquido - COALESCE((
        SELECT SUM(valor)
        FROM receberconveniadoitem rci
        WHERE rci.id_receberconveniado = rc.id
          AND rci.datapagamento < $1::date
      ), 0)
    ) AS valor
  FROM receberconveniado AS rc
  WHERE rc.datavencimento < $1::date
    AND rc.id_situacaoreceberconveniado IN (0, 1)
),
credrotativovencido AS (
  SELECT
    4 AS sequencia,
    'RECEBIMENTO CREDITO ROTATIVO VENCIDO'::varchar AS tipo,
    $1::date AS data,
    SUM(
      (cr.valor + cr.valorjuros + cr.valormulta) - COALESCE((
        SELECT SUM(cri.valor)
        FROM recebercreditorotativoitem cri
        WHERE cri.id_recebercreditorotativo = cr.id
          AND cri.datapagamento < $1::date
      ), 0)
    ) AS valor
  FROM recebercreditorotativo AS cr
  WHERE cr.datavencimento < $1::date
    AND cr.id_loja = ANY($3::int[])
    AND cr.id_situacaorecebercreditorotativo IN (0, 1, 3)
),
devolucaovencido AS (
  SELECT
    5 AS sequencia,
    'RECEBIMENTO DEVOLUCAO VENCIDO'::varchar AS tipo,
    $1::date AS data,
    SUM(
      (rd.valor - rd.valorabatimento - rd.valorpagarfornecedor) - COALESCE((
        SELECT SUM(valor)
        FROM receberdevolucaoitem rdi
        WHERE rdi.id_receberdevolucao = rd.id
          AND rdi.datapagamento < $1::date
      ), 0)
    ) AS valor
  FROM receberdevolucao AS rd
  WHERE rd.datavencimento < $1::date
    AND rd.id_loja = ANY($3::int[])
    AND rd.id_situacaoreceberdevolucao IN (0, 1)
),
vendaprazovencido AS (
  SELECT
    6 AS sequencia,
    'RECEBIMENTO VENDA PRAZO VENCIDO'::varchar AS tipo,
    $1::date AS data,
    SUM(
      (rvp.valor + rvp.valorjuros) - COALESCE((
        SELECT SUM(valor)
        FROM recebervendaprazoitem rvpi
        WHERE rvpi.id_recebervendaprazo = rvp.id
          AND rvpi.datapagamento < $1::date
      ), 0)
    ) AS valor
  FROM recebervendaprazo AS rvp
  WHERE rvp.datavencimento < $1::date
    AND rvp.id_loja = ANY($3::int[])
    AND rvp.id_situacaorecebervendaprazo IN (0, 1)
),
verbavencido AS (
  SELECT
    7 AS sequencia,
    'RECEBIMENTO VERBA VENCIDO'::varchar AS tipo,
    $1::date AS data,
    SUM(
      (rv.valor - rv.valorpagarfornecedor - rv.valorabatimento) - COALESCE((
        SELECT SUM(valor)
        FROM receberverbaitem rvi
        WHERE rvi.id_receberverba = rv.id
          AND rvi.datapagamento < $1::date
      ), 0)
    ) AS valor
  FROM receberverba AS rv
  INNER JOIN verba v
    ON v.id = rv.id_verba
  WHERE rv.datavencimento < $1::date
    AND rv.id_loja = ANY($3::int[])
    AND rv.id_situacaoreceberverba IN (0, 1)
    AND v.id_situacaocadastro = 1
),
contratovencido AS (
  SELECT
    8 AS sequencia,
    'RECEBIMENTO CONTRATO VENCIDO'::varchar AS tipo,
    $1::date AS data,
    SUM(
      (rc.valor - rc.valorpagarfornecedor) - COALESCE((
        SELECT SUM(valor)
        FROM recebercontratoitem rci
        WHERE rci.id_recebercontrato = rc.id
          AND rci.datapagamento < $1::date
      ), 0)
    ) AS valor
  FROM recebercontrato AS rc
  WHERE rc.datavencimento < $1::date
    AND rc.id_situacaorecebercontrato IN (0, 1)
),
reccaixaitem AS (
  WITH reccaixapago AS (
    SELECT
      26 AS sequencia,
      LPAD(tr.id::varchar, 3, '0') || ' - ' || tr.descricao AS tipo,
      rci.datapagamento AS data,
      SUM(rci.valortotal) AS valor
    FROM recebercaixaitem AS rci
    INNER JOIN recebercaixa AS rc
      ON rc.id = rci.id_recebercaixa
    INNER JOIN tiporecebivel tr
      ON tr.id = rc.id_tiporecebivel
    WHERE rci.datapagamento BETWEEN $1::date AND $2::date
      AND rc.id_loja = ANY($3::int[])
      AND rc.id_situacaorecebercaixa = 1
    GROUP BY rci.datapagamento, tr.descricao, tr.id
  ),
  reccaixaaberto AS (
    SELECT
      26 AS sequencia,
      LPAD(tr.id::varchar, 3, '0') || ' - ' || tr.descricao AS tipo,
      rc.datavencimento AS data,
      SUM(rc.valor) AS valor
    FROM recebercaixa AS rc
    INNER JOIN tiporecebivel tr
      ON tr.id = rc.id_tiporecebivel
    WHERE rc.datavencimento BETWEEN $1::date AND $2::date
      AND rc.id_loja = ANY($3::int[])
      AND rc.id_situacaorecebercaixa = 0
    GROUP BY rc.datavencimento, tr.descricao, tr.id
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM (
    SELECT * FROM reccaixapago
    UNION ALL
    SELECT * FROM reccaixaaberto
  ) AS rc
  GROUP BY sequencia, tipo, data
),
reccaixa AS (
  SELECT
    25 AS sequencia,
    '( + ) RECEBIMENTO CAIXA'::varchar AS tipo,
    data,
    SUM(valor) AS valor
  FROM reccaixaitem
  GROUP BY data
),
recdevolucao AS (
  WITH recdevolucaoaberto AS (
    SELECT
      21 AS sequencia,
      '( + ) RECEBIMENTO DEVOLUCAO'::varchar AS tipo,
      rd.datavencimento AS data,
      SUM(
        (rd.valor - rd.valorabatimento - rd.valorpagarfornecedor) - COALESCE((
          SELECT SUM(valor)
          FROM receberdevolucaoitem rdi
          WHERE rdi.id_receberdevolucao = rd.id
            AND rdi.datapagamento < rd.datavencimento
        ), 0)
      ) AS valor
    FROM receberdevolucao AS rd
    WHERE rd.datavencimento BETWEEN $1::date AND $2::date
      AND rd.id_loja = ANY($3::int[])
      AND rd.id_situacaoreceberdevolucao IN (0, 1)
    GROUP BY rd.datavencimento
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM recdevolucaoaberto rd
  GROUP BY sequencia, tipo, data
),
recverba AS (
  WITH recverbaaberto AS (
    SELECT
      23 AS sequencia,
      '( + ) RECEBIMENTO VERBA'::varchar AS tipo,
      rv.datavencimento AS data,
      SUM(
        (rv.valor - rv.valorpagarfornecedor - rv.valorabatimento) - COALESCE((
          SELECT SUM(valor)
          FROM receberverbaitem rvi
          WHERE rvi.id_receberverba = rv.id
            AND rvi.datapagamento < rv.datavencimento
        ), 0)
      ) AS valor
    FROM receberverba AS rv
    INNER JOIN verba v
      ON v.id = rv.id_verba
    WHERE rv.datavencimento BETWEEN $1::date AND $2::date
      AND rv.id_loja = ANY($3::int[])
      AND rv.id_situacaoreceberverba IN (0, 1)
      AND v.id_situacaocadastro = 1
    GROUP BY rv.datavencimento
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM recverbaaberto rv
  GROUP BY sequencia, tipo, data
),
reccredrotativo AS (
  WITH reccredrotativoaberto AS (
    SELECT
      20 AS sequencia,
      '( + ) RECEBIMENTO CREDITO ROTATIVO'::varchar AS tipo,
      cr.datavencimento AS data,
      SUM(
        (cr.valor + cr.valorjuros + cr.valormulta) - COALESCE((
          SELECT SUM(cri.valor)
          FROM recebercreditorotativoitem cri
          WHERE cri.id_recebercreditorotativo = cr.id
            AND cri.datapagamento < cr.datavencimento
        ), 0)
      ) AS valor
    FROM recebercreditorotativo AS cr
    WHERE cr.datavencimento BETWEEN $1::date AND $2::date
      AND cr.id_loja = ANY($3::int[])
      AND cr.id_situacaorecebercreditorotativo IN (0, 1, 3)
    GROUP BY cr.datavencimento
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM reccredrotativoaberto rcr
  GROUP BY sequencia, tipo, data
),
reccheque AS (
  WITH recchequeaberto AS (
    SELECT
      18 AS sequencia,
      '( + ) RECEBIMENTO CHEQUE'::varchar AS tipo,
      rc.datadeposito AS data,
      SUM(rc.valor + rc.valorjuros) AS valor
    FROM recebercheque AS rc
    WHERE rc.datadeposito BETWEEN $1::date AND $2::date
      AND rc.id_loja = ANY($3::int[])
      AND rc.id_situacaorecebercheque = 0
    GROUP BY rc.datadeposito
  ),
  recchequepago AS (
    SELECT
      18 AS sequencia,
      '( + ) RECEBIMENTO CHEQUE'::varchar AS tipo,
      rci.databaixa AS data,
      SUM(rci.valortotal) AS valor
    FROM receberchequeitem AS rci
    INNER JOIN recebercheque AS rc
      ON rc.id = rci.id_recebercheque
    WHERE rci.datapagamento BETWEEN $1::date AND $2::date
      AND rc.id_loja = ANY($3::int[])
      AND rc.id_situacaorecebercheque = 1
    GROUP BY rci.databaixa
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM (
    SELECT * FROM recchequeaberto
    UNION ALL
    SELECT * FROM recchequepago
  ) rc
  GROUP BY sequencia, tipo, data
),
reccontrato AS (
  WITH reccontratoaberto AS (
    SELECT
      24 AS sequencia,
      '( + ) RECEBIMENTO CONTRATO'::varchar AS tipo,
      rc.datavencimento AS data,
      SUM(
        (rc.valor - rc.valorpagarfornecedor) - COALESCE((
          SELECT SUM(valor)
          FROM recebercontratoitem rci
          WHERE rci.id_recebercontrato = rc.id
            AND rci.datapagamento < rc.datavencimento
        ), 0)
      ) AS valor
    FROM recebercontrato AS rc
    WHERE rc.datavencimento BETWEEN $1::date AND $2::date
      AND rc.id_situacaorecebercontrato IN (0, 1)
    GROUP BY rc.datavencimento
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM reccontratoaberto rc
  GROUP BY sequencia, tipo, data
),
recconveniado AS (
  WITH recconveniadoaberto AS (
    SELECT
      19 AS sequencia,
      '( + ) RECEBIMENTO CONVENIO'::varchar AS tipo,
      rc.datavencimento AS data,
      SUM(
        rc.valorliquido - COALESCE((
          SELECT SUM(valor)
          FROM receberconveniadoitem rci
          WHERE rci.id_receberconveniado = rc.id
            AND rci.datapagamento < rc.datavencimento
        ), 0)
      ) AS valor
    FROM receberconveniado AS rc
    WHERE rc.datavencimento BETWEEN $1::date AND $2::date
      AND rc.id_situacaoreceberconveniado IN (0, 1)
    GROUP BY rc.datavencimento
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM recconveniadoaberto rc
  GROUP BY sequencia, tipo, data
),
recvendaprazo AS (
  WITH recvendaprazoaberto AS (
    SELECT
      22 AS sequencia,
      '( + ) RECEBIMENTO VENDA PRAZO'::varchar AS tipo,
      rvp.datavencimento AS data,
      SUM(
        (rvp.valor + rvp.valorjuros) - COALESCE((
          SELECT SUM(valor)
          FROM recebervendaprazoitem rvpi
          WHERE rvpi.id_recebervendaprazo = rvp.id
            AND rvpi.datapagamento < rvp.datavencimento
        ), 0)
      ) AS valor
    FROM recebervendaprazo AS rvp
    WHERE rvp.datavencimento BETWEEN $1::date AND $2::date
      AND rvp.id_loja = ANY($3::int[])
      AND rvp.id_situacaorecebervendaprazo IN (0, 1)
    GROUP BY rvp.datavencimento
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM recvendaprazoaberto rv
  GROUP BY sequencia, tipo, data
),
pagfornecedoritem AS (
  WITH pagfornecedorabertoitem AS (
    SELECT
      17 AS sequencia,
      LPAD(te.id::varchar, 3, '0') || ' - ' || te.descricao AS tipo,
      pfp.datavencimento AS data,
      SUM(
        pfp.valor + pfp.valoracrescimo - (
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelacontrato WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparceladevolucao WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelacheque WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaverba WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaadiantamento WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaabatimento WHERE id_pagarfornecedorparcela = pfp.id)
        )
      ) AS valor
    FROM pagarfornecedorparcela AS pfp
    INNER JOIN pagarfornecedor AS pf
      ON pf.id = pfp.id_pagarfornecedor
    INNER JOIN tipoentrada AS te
      ON te.id = pf.id_tipoentrada
    WHERE pfp.datavencimento BETWEEN $1::date AND $2::date
      AND pf.id_loja = ANY($3::int[])
      AND pfp.id_situacaopagarfornecedorparcela = 0
    GROUP BY te.descricao, pfp.datavencimento, te.id

    UNION ALL

    SELECT
      17 AS sequencia,
      LPAD(te.id::varchar, 3, '0') || ' - ' || te.descricao AS tipo,
      c.datadeposito AS data,
      SUM(c.valor) AS valor
    FROM cheque AS c
    INNER JOIN tipoentrada AS te
      ON te.id = c.id_tipoentrada
    WHERE numero IN (
      SELECT numerocheque
      FROM pagarfornecedorparcela AS pfp
      INNER JOIN pagarfornecedor AS pf
        ON pf.id = pfp.id_pagarfornecedor
      WHERE c.datadeposito BETWEEN $1::date AND $2::date
        AND pf.id_loja = ANY($3::int[])
    )
      AND c.id_situacaocheque = 0
    GROUP BY te.id, te.descricao, c.datadeposito

    UNION ALL

    SELECT
      17 AS sequencia,
      LPAD(te.id::varchar, 3, '0') || ' - ' || te.descricao AS tipo,
      pd.datavencimento AS data,
      SUM(pd.valorparcela) AS valor
    FROM previsaodespesa AS pd
    INNER JOIN tipoentrada AS te
      ON te.id = pd.id_tipoentrada
    WHERE pd.datavencimento BETWEEN $1::date AND $2::date
      AND pd.id_loja = ANY($3::int[])
      AND pd.id_situacaoprevisao = 1
    GROUP BY te.descricao, pd.datavencimento, te.id
  ),
  pagfornecedorpagoitem AS (
    SELECT
      17 AS sequencia,
      LPAD(te.id::varchar, 3, '0') || ' - ' || te.descricao AS tipo,
      pfp.datapagamento AS data,
      SUM(
        pfp.valor + pfp.valoracrescimo - (
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelacontrato WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparceladevolucao WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelacheque WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaverba WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaadiantamento WHERE id_pagarfornecedorparcela = pfp.id) +
          (SELECT COALESCE(SUM(valor), 0) FROM pagarfornecedorparcelaabatimento WHERE id_pagarfornecedorparcela = pfp.id)
        )
      ) AS valor
    FROM pagarfornecedorparcela AS pfp
    INNER JOIN pagarfornecedor AS pf
      ON pf.id = pfp.id_pagarfornecedor
    INNER JOIN tipoentrada AS te
      ON te.id = pf.id_tipoentrada
    WHERE pfp.id_tipopagamento NOT IN (
        SELECT id
        FROM tipopagamento
        WHERE cheque = true
      )
      AND pfp.datapagamento BETWEEN $1::date AND $2::date
      AND pf.id_loja = ANY($3::int[])
      AND pfp.id_situacaopagarfornecedorparcela = 1
    GROUP BY te.descricao, pfp.datapagamento, te.id

    UNION ALL

    SELECT
      17 AS sequencia,
      LPAD(te.id::varchar, 3, '0') || ' - ' || te.descricao AS tipo,
      c.databaixa AS data,
      SUM(c.valor) AS valor
    FROM cheque AS c
    INNER JOIN tipoentrada AS te
      ON te.id = c.id_tipoentrada
    WHERE numero IN (
      SELECT numerocheque
      FROM pagarfornecedorparcela AS pfp
      INNER JOIN pagarfornecedor AS pf
        ON pf.id = pfp.id_pagarfornecedor
      WHERE c.datadeposito BETWEEN $1::date AND $2::date
        AND pf.id_loja = ANY($3::int[])
    )
      AND c.id_situacaocheque = 1
    GROUP BY te.id, te.descricao, c.databaixa
  )
  SELECT sequencia, tipo, data, COALESCE(SUM(valor), 0) AS valor
  FROM (
    SELECT sequencia, tipo, data, valor FROM pagfornecedorabertoitem
    UNION ALL
    SELECT sequencia, tipo, data, valor FROM pagfornecedorpagoitem
  ) AS pg
  GROUP BY sequencia, tipo, data
),
pagfornecedor AS (
  SELECT
    16 AS sequencia,
    '( - ) PAGAMENTO FORNECEDOR'::varchar AS tipo,
    data,
    SUM(valor) AS valor
  FROM pagfornecedoritem
  GROUP BY data
),
fluxo AS (
  SELECT * FROM pagarfornecedorvencido
  UNION ALL SELECT * FROM recebimentosvencidosativos
  UNION ALL SELECT * FROM conveniovencido
  UNION ALL SELECT * FROM credrotativovencido
  UNION ALL SELECT * FROM devolucaovencido
  UNION ALL SELECT * FROM vendaprazovencido
  UNION ALL SELECT * FROM verbavencido
  UNION ALL SELECT * FROM contratovencido
  UNION ALL SELECT * FROM reccaixa
  UNION ALL SELECT * FROM reccaixaitem
  UNION ALL SELECT * FROM recdevolucao
  UNION ALL SELECT * FROM recverba
  UNION ALL SELECT * FROM reccredrotativo
  UNION ALL SELECT * FROM reccheque
  UNION ALL SELECT * FROM reccontrato
  UNION ALL SELECT * FROM recconveniado
  UNION ALL SELECT * FROM recvendaprazo
  UNION ALL SELECT * FROM pagfornecedoritem
  UNION ALL SELECT * FROM pagfornecedor
)
SELECT
  tipo AS "description",
  sequencia AS "sequence",
  TO_CHAR(data::date, 'YYYY-MM-DD') AS "date",
  COALESCE(valor, 0) AS "value"
FROM fluxo
WHERE data >= $1::date
  AND data <= $2::date
ORDER BY sequencia, tipo, data;
`;
