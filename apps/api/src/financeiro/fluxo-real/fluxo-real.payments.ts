import type { PoolClient } from "pg";
import type { Payment } from "./fluxo-real.types";

// O tipo “Todos” da Consulta de Pagamento Fornecedor do VR inclui apenas
// estas entradas. Usar o mesmo recorte nas referências e nas compensações.
export const supplierTitles = `(
  SELECT f.id, f.id_loja, f.id_fornecedor, f.numerodocumento
  FROM pagarfornecedor f
  JOIN tipoentrada te ON te.id = f.id_tipoentrada AND te.tipo IN ('E', 'D', 'O')
)`;

// O cheque próprio entra na data da parcela. Só o cheque recebido de
// terceiro, usado para abatê-la, compõe as deduções.
const PAYMENTS_QUERY = `
WITH movimentos AS (
  SELECT
    'supplier'::text AS tipo, p.id, f.id_loja, f.id_fornecedor,
    p.id_tipopagamento, p.datapagamento,
    f.numerodocumento || '-' || p.numeroparcela AS documento,
    p.valor, COALESCE(p.valoracrescimo, 0) AS acrescimo,
    json_build_object(
      'Contrato', (SELECT SUM(valor) * 100 FROM pagarfornecedorparcelacontrato WHERE id_pagarfornecedorparcela = p.id),
      'Devolução', (SELECT SUM(valor) * 100 FROM pagarfornecedorparceladevolucao WHERE id_pagarfornecedorparcela = p.id),
      'Cheque recebido', (SELECT SUM(valor) * 100 FROM pagarfornecedorparcelacheque WHERE id_pagarfornecedorparcela = p.id),
      'Verba', (SELECT SUM(valor) * 100 FROM pagarfornecedorparcelaverba WHERE id_pagarfornecedorparcela = p.id),
      'Abatimento', (SELECT SUM(valor) * 100 FROM pagarfornecedorparcelaabatimento WHERE id_pagarfornecedorparcela = p.id)
    ) AS deducoes
  FROM pagarfornecedorparcela p
  JOIN ${supplierTitles} f ON f.id = p.id_pagarfornecedor
  WHERE p.id_situacaopagarfornecedorparcela = 1
    AND p.datapagamento BETWEEN $1::date AND $2::date
    AND f.id_loja = ANY($3::int[])

  UNION ALL

  SELECT
    'advance', a.id, a.id_loja, a.id_fornecedor,
    a.id_tipopagamento, a.datapagamento, a.numerodocumento::text,
    a.valor, 0, '{}'::json
  FROM pagaradiantamento a
  WHERE a.id_situacaopagaradiantamento = 1
    AND a.datapagamento BETWEEN $1::date AND $2::date
    AND a.id_loja = ANY($3::int[])
),
-- Cada vínculo abate a parcela paga. A situação, a loja e a data do
-- adiantamento limitam apenas os dados da referência e a saída própria.
vinculos AS (
  SELECT m.tipo, m.id, v.valor,
         a.numerodocumento::text AS documento, a.datapagamento AS data
  FROM movimentos m
  JOIN pagarfornecedorparcelaadiantamento v ON v.id_pagarfornecedorparcela = m.id
  LEFT JOIN pagaradiantamento a ON a.id = v.id_pagaradiantamento
    AND a.id_situacaopagaradiantamento = 1 AND a.datapagamento <= $2::date
    AND a.id_loja = ANY($3::int[])
  WHERE m.tipo = 'supplier'

  UNION ALL

  SELECT m.tipo, m.id, v.valor,
         f.numerodocumento || '-' || p.numeroparcela,
         CASE WHEN f.id IS NOT NULL THEN p.datapagamento END
  FROM movimentos m
  JOIN pagarfornecedorparcelaadiantamento v ON v.id_pagaradiantamento = m.id
  JOIN pagarfornecedorparcela p ON p.id = v.id_pagarfornecedorparcela
  LEFT JOIN ${supplierTitles} f ON f.id = p.id_pagarfornecedor
    AND f.id_loja = ANY($3::int[])
  WHERE m.tipo = 'advance'
    AND p.id_situacaopagarfornecedorparcela = 1
    AND p.datapagamento <= $2::date
),
compensacoes AS (
  SELECT tipo, id, SUM(valor) AS total,
         json_agg(json_build_object(
           'document', documento, 'date', to_char(data, 'DD/MM/YYYY'),
           'amount', valor * 100
         ) ORDER BY data, documento) FILTER (WHERE documento IS NOT NULL) AS referencias
  FROM vinculos
  GROUP BY tipo, id
),
inutilizacoes AS (
  SELECT i.id_pagaradiantamento, SUM(i.valor) AS total
  FROM pagarinutilizaradiantamento i
  JOIN movimentos m ON m.tipo = 'advance' AND m.id = i.id_pagaradiantamento
  WHERE i.data <= $2::date
  GROUP BY i.id_pagaradiantamento
)
SELECT
  m.tipo || ':' || m.id AS id, m.tipo AS type, m.id_loja AS "storeId",
  to_char(m.datapagamento, 'YYYY-MM-DD') AS date, m.documento AS document,
  COALESCE(f.razaosocial, 'Não informado') AS supplier,
  COALESCE(t.descricao, 'Não informada') AS method,
  (m.valor * 100)::bigint AS amount, (m.acrescimo * 100)::bigint AS increase,
  m.deducoes AS reductions, (COALESCE(c.total, 0) * 100)::bigint AS linked,
  COALESCE(c.referencias, '[]'::json) AS links,
  (COALESCE(i.total, 0) * 100)::bigint AS unused
FROM movimentos m
LEFT JOIN fornecedor f ON f.id = m.id_fornecedor
LEFT JOIN tipopagamento t ON t.id = m.id_tipopagamento
LEFT JOIN compensacoes c ON c.tipo = m.tipo AND c.id = m.id
LEFT JOIN inutilizacoes i ON m.tipo = 'advance' AND i.id_pagaradiantamento = m.id
ORDER BY m.datapagamento, m.id_loja, m.tipo DESC, m.id
`;

type PaymentRow = Pick<
  Payment,
  "id" | "type" | "date" | "storeId" | "document" | "supplier" | "method"
> & {
  amount: string | number;
  increase: string | number;
  reductions: Record<string, number | null>;
  linked: string | number;
  links: { date: string; document: string; amount: number }[];
  unused: string | number;
};

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function mapPayment(row: PaymentRow): Payment {
  const { reductions, links, linked, ...payment } = row;
  const advance = row.type === "advance";
  const amount = Number(row.amount);
  const increase = Number(row.increase);
  const unused = Number(row.unused);
  const linkedTotal = Number(linked);
  const applied = advance ? linkedTotal : 0;
  let deductions = advance ? 0 : linkedTotal;
  const details: string[] = [];

  for (const [name, value] of Object.entries(reductions)) {
    if (value) {
      deductions += value;
      details.push(`${name} de ${brl.format(value / 100)}.`);
    }
  }
  for (const link of links) {
    const value = brl.format(link.amount / 100);
    details.push(
      advance
        ? `Compensação de ${value} na parcela ${link.document} em ${link.date}.`
        : `Adiantamento ${link.document} pago em ${link.date} abateu ${value}.`,
    );
  }
  const hidden = linkedTotal - links.reduce((sum, link) => sum + link.amount, 0);
  if (hidden) {
    details.push(
      `Compensação de ${brl.format(hidden / 100)} sem referência disponível nesta seleção.`,
    );
  }
  if (advance) {
    if (unused)
      details.push(`Valor inutilizado de ${brl.format(unused / 100)}.`);
    details.push("O adiantamento entra uma única vez, na data do pagamento.");
  } else if (!details.length) {
    details.push("Parcela paga sem deduções ou abatimentos.");
  }

  const net = amount + increase - deductions;
  const remaining = advance ? amount - applied - unused : 0;
  if (
    ![amount, increase, deductions, net, applied, unused, remaining].every(
      Number.isSafeInteger,
    )
  ) {
    throw new Error("Valor de pagamento fora da precisão em centavos.");
  }
  return {
    ...payment,
    amount,
    increase,
    deductions,
    net,
    applied,
    unused,
    remaining,
    description: details.join(" "),
  };
}

export async function loadPayments(
  client: PoolClient,
  params: [string, string, number[]],
): Promise<Payment[]> {
  const { rows } = await client.query<PaymentRow>(PAYMENTS_QUERY, params);
  return rows.map(mapPayment);
}
