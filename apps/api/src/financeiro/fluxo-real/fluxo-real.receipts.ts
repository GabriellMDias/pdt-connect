import type { PoolClient } from "pg";
import { supplierTitles } from "./fluxo-real.payments";
import type { Receipt } from "./fluxo-real.types";

// Identificadores definidos pelo domínio. Datas e lojas são parâmetros do pg.
const sources = {
  caixa: "Caixa",
  cheque: "Cheque",
  contrato: "Contrato",
  conveniado: "Convênio",
  creditorotativo: "Crédito rotativo",
  devolucao: "Devolução",
  outrasreceitas: "Outras receitas",
  vendaprazo: "Venda a prazo",
  verba: "Verba",
} as const;

type Source = keyof typeof sources;
const origins = Object.keys(sources) as Source[];
const offsetOrigins: Source[] = ["cheque", "contrato", "devolucao", "verba"];

function receiptItems(origin: Source) {
  const table = `receber${origin}`;
  const store = origin === "contrato" ? "i.id_loja" : "t.id_loja";
  const interest =
    origin === "creditorotativo" ? "0" : "COALESCE(i.valorjuros, 0)";
  const fees =
    origin === "caixa"
      ? "COALESCE(i.valortaxa, 0) + COALESCE(i.valortaxaantecipacao, 0)"
      : "0";
  const installment = offsetOrigins.includes(origin)
    ? "i.id_pagarfornecedorparcela"
    : "NULL::bigint";
  // Um mesmo título pode ter baixas parciais. Manter as baixas já realizadas
  // mesmo quando o título permanece aberto (0). Cancelado = 2.
  return `
    SELECT '${origin}' AS origin, i.id AS item_id, t.id AS title_id,
           i.databaixa, ${store} AS store_id, i.id_tiporecebimento,
           t.id_situacao${table} = 3 AS renegotiated,
           i.valor - COALESCE(i.valordesconto, 0) + ${interest} + COALESCE(i.valormulta, 0) AS vr_amount,
           ${fees} AS fees, ${installment} AS installment_id
    FROM ${table}item i
    JOIN ${table} t ON t.id = i.id_${table}
    WHERE i.databaixa BETWEEN $1::date AND $2::date
      AND ${store} = ANY($3::int[])
      AND t.id_situacao${table} <> 2`;
}

const cashLinks = origins
  .map(
    (origin) => `
    SELECT '${origin}' AS origin, id_receber${origin}item AS item_id, id_recebercaixa
    FROM receber${origin}itemrecebercaixa`,
  )
  .join("\n    UNION ALL");

function offsetLinks(origin: Source) {
  return `
    SELECT i.origin, i.item_id, i.installment_id, SUM(d.valor) AS amount
    FROM items i
    JOIN pagarfornecedorparcela${origin} d
      ON d.id_receber${origin} = i.title_id
     AND d.id_pagarfornecedorparcela = i.installment_id
    WHERE i.origin = '${origin}' AND NOT EXISTS (
      SELECT 1 FROM receber${origin}item other
      WHERE other.id_receber${origin} = i.title_id
        AND other.id_pagarfornecedorparcela = i.installment_id
        AND other.id <> i.item_id
    )
    GROUP BY i.origin, i.item_id, i.installment_id`;
}

const receiptsQuery = `
WITH items AS (
  ${origins.map(receiptItems).join("\n  UNION ALL")}
), targets AS (
  SELECT DISTINCT i.origin, i.item_id, i.title_id, l.id_recebercaixa
  FROM items i JOIN (${cashLinks}) l USING (origin, item_id)
), shared_cash AS (
  -- O mesmo recebível pode estar vinculado a itens fora do período.
  -- Conferir somente os destinos encontrados, sem expor as outras baixas.
  SELECT l.id_recebercaixa
  FROM (${cashLinks}) l
  WHERE l.id_recebercaixa IN (SELECT id_recebercaixa FROM targets)
  GROUP BY l.id_recebercaixa
  HAVING COUNT(DISTINCT (l.origin, l.item_id)) > 1
), via_cash AS (
  SELECT l.origin, l.item_id,
         SUM(c.valor) AS amount,
         STRING_AGG(c.id::text, ', ' ORDER BY c.id) AS documents,
         BOOL_OR(c.id IS NULL) AS review
  FROM targets l
  LEFT JOIN shared_cash s USING (id_recebercaixa)
  LEFT JOIN recebercaixa c ON c.id = l.id_recebercaixa AND s.id_recebercaixa IS NULL
    AND c.id_loja = ANY($3::int[]) AND c.valor > 0 AND c.id_situacaorecebercaixa <> 2
    AND (l.origin <> 'caixa' OR l.title_id <> c.id)
  GROUP BY l.origin, l.item_id
), deductions AS (
  SELECT d.*, f.numerodocumento || '-' || p.numeroparcela AS installment
  FROM (${offsetOrigins.map(offsetLinks).join("\n  UNION ALL")}) d
  JOIN pagarfornecedorparcela p ON p.id = d.installment_id
    AND p.id_situacaopagarfornecedorparcela = 1
  JOIN ${supplierTitles} f ON f.id = p.id_pagarfornecedor AND f.id_loja = ANY($3::int[])
)
SELECT i.origin, i.item_id::text AS item, i.title_id::text AS document,
       TO_CHAR(i.databaixa, 'YYYY-MM-DD') AS date, i.store_id AS "storeId",
       tr.descricao AS method, i.renegotiated,
       ROUND(i.vr_amount * 100)::bigint AS "vrAmount",
       ROUND(i.fees * 100)::bigint AS fees,
       ROUND(COALESCE(c.amount, 0) * 100)::bigint AS "viaCash",
       c.documents AS "cashDocuments", COALESCE(c.review, false) AS "cashReview",
       ROUND(COALESCE(d.amount, 0) * 100)::bigint AS "offset",
       d.installment,
       i.installment_id IS NOT NULL AND COALESCE(d.amount, 0) <= 0 AS "offsetReview"
FROM items i
JOIN tiporecebimento tr ON tr.id = i.id_tiporecebimento
LEFT JOIN via_cash c USING (origin, item_id)
LEFT JOIN deductions d USING (origin, item_id)
ORDER BY i.databaixa, i.store_id, i.origin, i.item_id
`;

type ReceiptRow = Pick<Receipt, "date" | "storeId" | "document" | "method"> & {
  origin: Source;
  item: string;
  renegotiated: boolean;
  vrAmount: number | string;
  viaCash: number | string;
  offset: number | string;
  fees: number | string;
  cashDocuments: string | null;
  cashReview: boolean;
  installment: string | null;
  offsetReview: boolean;
};

function toReceipt(row: ReceiptRow): Receipt {
  const vrAmount = Number(row.vrAmount);
  const fees = Number(row.fees);
  let viaCash = Number(row.viaCash);
  let offset = Number(row.offset);
  const notes: string[] = [];
  const warnings: string[] = [];
  if (row.renegotiated) warnings.push("Confira a baixa do título renegociado.");
  if (row.cashReview) {
    warnings.push("Há vínculo de caixa sem valor individual confirmado.");
  }
  if (row.offsetReview) {
    warnings.push("Não foi possível confirmar a compensação na parcela.");
  }
  // Um vínculo indefinido não pode zerar a entrada por simples coincidência
  // de documento ou valor. Só descontamos a parte rastreável do item.
  if (viaCash < 0 || offset < 0 || viaCash + offset > vrAmount - fees) {
    warnings.push("Os ajustes não fecham com a baixa. Confira os vínculos.");
    viaCash = 0;
    offset = 0;
  }
  if (viaCash) {
    notes.push(
      `A parte encaminhada ao caixa entra apenas na baixa do recebível (${row.cashDocuments}).`,
    );
  }
  if (offset) {
    notes.push(
      `A compensação reduziu o pagamento da parcela ${row.installment} e não gerou entrada.`,
    );
  }
  if (fees) notes.push("As taxas de caixa foram descontadas do valor da baixa.");
  const net = vrAmount - viaCash - offset - fees;
  if (![vrAmount, fees, viaCash, offset, net].every(Number.isSafeInteger)) {
    throw new Error("Valor de recebimento fora da precisão em centavos.");
  }
  return {
    id: `${row.origin}:${row.item}`,
    date: row.date,
    storeId: row.storeId,
    document: row.document,
    source: sources[row.origin],
    method: row.method,
    vrAmount,
    viaCash,
    offset,
    fees,
    net,
    description:
      [...warnings, ...notes].join(" ") ||
      "Baixa considerada pelo valor líquido do item.",
    review: warnings.length > 0,
  };
}

export async function loadReceipts(
  client: PoolClient,
  params: [string, string, number[]],
): Promise<Receipt[]> {
  const { rows } = await client.query<ReceiptRow>(receiptsQuery, params);
  return rows.map(toReceipt);
}
