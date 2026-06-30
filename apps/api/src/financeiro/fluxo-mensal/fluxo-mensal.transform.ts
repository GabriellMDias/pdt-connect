import {
  FLUXO_MENSAL_DESCRIPTIONS,
  FluxoMensalDate,
  FluxoMensalDetailRow,
  FluxoMensalForecastRawRow,
  FluxoMensalInitialBalanceAccount,
  FluxoMensalInitialBalanceRawRow,
  FluxoMensalRawRow,
  FluxoMensalResponse,
  FluxoMensalWeekday,
} from "./fluxo-mensal.types";

const WEEKDAYS: FluxoMensalWeekday[] = [
  "DOM",
  "SEG",
  "TER",
  "QUA",
  "QUI",
  "SEX",
  "SAB",
];

const CREDIT_DESCRIPTIONS = [
  FLUXO_MENSAL_DESCRIPTIONS.cashReceipt,
  FLUXO_MENSAL_DESCRIPTIONS.installmentSaleReceipt,
  FLUXO_MENSAL_DESCRIPTIONS.returnReceipt,
  FLUXO_MENSAL_DESCRIPTIONS.revolvingCreditReceipt,
  FLUXO_MENSAL_DESCRIPTIONS.allowanceReceipt,
  FLUXO_MENSAL_DESCRIPTIONS.agreementReceipt,
] as const;

const FINAL_BALANCE_SEQUENCE = 29;
const ACTIVE_OVERDUE_GROUP_SEQUENCE = 2;
const ACTIVE_OVERDUE_DETAIL_SEQUENCES = new Set([3, 4, 5, 6, 7, 8]);

export function parseIsoDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!match) {
    return null;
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
    return null;
  }

  return parsed;
}

export function buildFluxoMensalDates(
  initialDate: string,
  finalDate: string,
): FluxoMensalDate[] {
  const start = parseIsoDateOnly(initialDate);
  const end = parseIsoDateOnly(finalDate);
  if (!start || !end) {
    throw new Error("Datas devem estar no formato YYYY-MM-DD.");
  }
  if (start.getTime() > end.getTime()) {
    throw new Error("initialDate nao pode ser maior que finalDate.");
  }

  const dates: FluxoMensalDate[] = [];
  for (
    let timestamp = start.getTime();
    timestamp <= end.getTime();
    timestamp += 24 * 60 * 60 * 1000
  ) {
    const date = new Date(timestamp);
    const iso = date.toISOString().slice(0, 10);
    const weekday = WEEKDAYS[date.getUTCDay()];
    const [year, month, day] = iso.split("-");
    dates.push({
      iso,
      weekday,
      label: `${day}/${month}/${year} - ${weekday}`,
    });
  }

  return dates;
}

export function mapCashSaleForecastToDates(
  rows: FluxoMensalForecastRawRow[],
  dates: FluxoMensalDate[],
): FluxoMensalRawRow[] {
  const valuesByRowAndWeekday = new Map<string, number>();

  for (const row of rows) {
    const weekday = Number(row.weekday);
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
      continue;
    }
    const key = `${Number(row.sequence)}\u0000${row.description}\u0000${weekday}`;
    valuesByRowAndWeekday.set(
      key,
      roundMoney(
        (valuesByRowAndWeekday.get(key) ?? 0) + numericValue(row.value),
      ),
    );
  }

  const distinctRows = new Map<
    string,
    Pick<FluxoMensalForecastRawRow, "description" | "sequence">
  >();
  for (const row of rows) {
    const key = `${Number(row.sequence)}\u0000${row.description}`;
    distinctRows.set(key, {
      description: row.description,
      sequence: Number(row.sequence),
    });
  }

  return [...distinctRows.values()].flatMap((row) =>
    dates.map((date) => {
      const weekday = cashSaleForecastBucketForDate(date.weekday);
      const key = `${row.sequence}\u0000${row.description}\u0000${weekday}`;
      return {
        description: row.description,
        sequence: row.sequence,
        date: date.iso,
        value: valuesByRowAndWeekday.get(key) ?? 0,
      };
    }),
  );
}

function cashSaleForecastBucketForDate(weekday: FluxoMensalWeekday) {
  const dayIndex = WEEKDAYS.indexOf(weekday);

  // O relatório nativo do VRMaster calcula a média de venda à vista com
  // TO_CHAR(data, 'D'), que no PostgreSQL retorna 1=domingo ... 7=sábado.
  // Ao expandir essa média para as datas do período, a exportação do VRMaster
  // aplica o bucket anterior ao dia civil: SEG -> 1, TER -> 2, ... DOM -> 7.
  // Mantemos essa regra para bater com a Planilha1 exportada.
  return dayIndex === 0 ? 7 : dayIndex;
}

export function sumInitialBalance(rows: FluxoMensalInitialBalanceRawRow[]): {
  total: number;
  accounts: FluxoMensalInitialBalanceAccount[];
} {
  const accounts = rows
    .map((row) => ({
      description: row.description,
      sequence: Number(row.sequence),
      value: roundMoney(numericValue(row.value)),
    }))
    .sort((left, right) => left.description.localeCompare(right.description));

  return {
    total: roundMoney(
      accounts.reduce((total, account) => total + account.value, 0),
    ),
    accounts,
  };
}

export function buildFluxoMensalDetailRows(input: {
  dates: FluxoMensalDate[];
  initialBalance: {
    total: number;
    accounts: FluxoMensalInitialBalanceAccount[];
  };
  flowRows: FluxoMensalRawRow[];
  forecastRows: FluxoMensalRawRow[];
}): FluxoMensalDetailRow[] {
  const dateSet = new Set(input.dates.map((date) => date.iso));
  const rowsByKey = new Map<string, FluxoMensalDetailRow>();

  const ensureRow = (
    description: string,
    sequence: number,
    isGroup = isGroupDescription(description),
  ) => {
    const key = `${sequence}\u0000${description}`;
    let row = rowsByKey.get(key);
    if (!row) {
      row = {
        description,
        sequence,
        isGroup,
        values: Object.fromEntries(input.dates.map((date) => [date.iso, 0])),
      };
      rowsByKey.set(key, row);
    }
    return row;
  };

  const initialBalanceRow = ensureRow(
    FLUXO_MENSAL_DESCRIPTIONS.initialBalance,
    0,
    true,
  );
  if (input.dates[0]) {
    initialBalanceRow.values[input.dates[0].iso] = roundMoney(
      input.initialBalance.total,
    );
  }

  for (const account of input.initialBalance.accounts) {
    const row = ensureRow(account.description, account.sequence, false);
    if (input.dates[0]) {
      row.values[input.dates[0].iso] = roundMoney(account.value);
    }
  }

  for (const sourceRow of [...input.flowRows, ...input.forecastRows]) {
    const date = formatRawDate(sourceRow.date);
    if (!dateSet.has(date)) {
      continue;
    }
    const row = ensureRow(sourceRow.description, Number(sourceRow.sequence));
    row.values[date] = roundMoney(
      row.values[date] + numericValue(sourceRow.value),
    );
  }

  consolidateActiveOverdueReceipts([...rowsByKey.values()], input.dates);

  const sortedRows = [...rowsByKey.values()].sort((left, right) => {
    if (left.sequence !== right.sequence) {
      return left.sequence - right.sequence;
    }
    if (left.description === FLUXO_MENSAL_DESCRIPTIONS.initialBalance) {
      return -1;
    }
    if (right.description === FLUXO_MENSAL_DESCRIPTIONS.initialBalance) {
      return 1;
    }
    return left.description.localeCompare(right.description);
  });

  const signedGroupRows = sortedRows.filter(isSignedMainGroupRow);
  const finalBalanceRow: FluxoMensalDetailRow = {
    description: FLUXO_MENSAL_DESCRIPTIONS.finalBalance,
    sequence: FINAL_BALANCE_SEQUENCE,
    isGroup: true,
    values: Object.fromEntries(input.dates.map((date) => [date.iso, 0])),
  };

  let previousFinalBalance = roundMoney(input.initialBalance.total);
  input.dates.forEach((date, index) => {
    const openingBalance =
      index === 0
        ? roundMoney(input.initialBalance.total)
        : previousFinalBalance;
    const movementBalance = signedGroupRows.reduce((total, row) => {
      const value = numericValue(row.values[date.iso]);
      return row.description.startsWith("( + )")
        ? total + value
        : total - value;
    }, 0);
    const finalBalance = roundMoney(openingBalance + movementBalance);

    initialBalanceRow.values[date.iso] = openingBalance;
    finalBalanceRow.values[date.iso] = finalBalance;
    previousFinalBalance = finalBalance;
  });

  return [...sortedRows, finalBalanceRow];
}

export function buildFluxoMensalSummary(input: {
  dates: FluxoMensalDate[];
  detailRows: FluxoMensalDetailRow[];
  initialBalanceTotal: number;
}): FluxoMensalResponse["summary"] {
  const rowsByDescription = new Map(
    input.detailRows.map((row) => [row.description, row]),
  );
  const previousBalance = roundMoney(input.initialBalanceTotal);
  const previousBalanceReal = previousBalance;
  let accumulatedBalance = previousBalanceReal;

  const daily = input.dates.map((date) => {
    const credit = roundMoney(
      CREDIT_DESCRIPTIONS.reduce(
        (total, description) =>
          total + valueForDate(rowsByDescription.get(description), date.iso),
        0,
      ),
    );
    const forecastCredit = valueForDate(
      rowsByDescription.get(FLUXO_MENSAL_DESCRIPTIONS.cashSale),
      date.iso,
    );
    const debit = valueForDate(
      rowsByDescription.get(FLUXO_MENSAL_DESCRIPTIONS.supplierPayment),
      date.iso,
    );
    const operationalBalance = roundMoney(credit + forecastCredit - debit);
    accumulatedBalance = roundMoney(accumulatedBalance + operationalBalance);

    return {
      date: date.iso,
      label: date.label,
      credit,
      forecastCredit,
      debit,
      operationalBalance,
      accumulatedBalance,
    };
  });

  return {
    previousBalance,
    previousBalanceReal,
    daily,
    totals: {
      credit: roundMoney(daily.reduce((total, row) => total + row.credit, 0)),
      forecastCredit: roundMoney(
        daily.reduce((total, row) => total + row.forecastCredit, 0),
      ),
      debit: roundMoney(daily.reduce((total, row) => total + row.debit, 0)),
      operationalBalance: roundMoney(
        daily.reduce((total, row) => total + row.operationalBalance, 0),
      ),
      accumulatedBalance:
        daily[daily.length - 1]?.accumulatedBalance ?? previousBalanceReal,
    },
  };
}

export function buildFluxoMensalResponse(input: {
  storeIds: number[];
  initialDate: string;
  finalDate: string;
  initialBalanceRows: FluxoMensalInitialBalanceRawRow[];
  flowRows: FluxoMensalRawRow[];
  forecastRows: FluxoMensalForecastRawRow[];
}): FluxoMensalResponse {
  const dates = buildFluxoMensalDates(input.initialDate, input.finalDate);
  const initialBalance = sumInitialBalance(input.initialBalanceRows);
  const forecastRows = mapCashSaleForecastToDates(input.forecastRows, dates);
  const detailRows = buildFluxoMensalDetailRows({
    dates,
    initialBalance,
    flowRows: input.flowRows,
    forecastRows,
  });

  return {
    filters: {
      storeIds: input.storeIds,
      storeId: input.storeIds[0],
      initialDate: input.initialDate,
      finalDate: input.finalDate,
    },
    dates,
    initialBalance,
    detailRows,
    summary: buildFluxoMensalSummary({
      dates,
      detailRows,
      initialBalanceTotal: initialBalance.total,
    }),
  };
}

function isGroupDescription(description: string) {
  return (
    description === FLUXO_MENSAL_DESCRIPTIONS.initialBalance ||
    /^\( [+-] \)/.test(description)
  );
}

function isSignedMainGroupRow(row: FluxoMensalDetailRow) {
  return (
    row.isGroup &&
    (row.description.startsWith("( + )") || row.description.startsWith("( - )"))
  );
}

function consolidateActiveOverdueReceipts(
  rows: FluxoMensalDetailRow[],
  dates: FluxoMensalDate[],
) {
  const groupRow = rows.find(
    (row) =>
      row.sequence === ACTIVE_OVERDUE_GROUP_SEQUENCE &&
      row.description === FLUXO_MENSAL_DESCRIPTIONS.activeOverdueReceipts,
  );
  if (!groupRow) {
    return;
  }

  const detailRows = rows.filter(
    (row) => !row.isGroup && ACTIVE_OVERDUE_DETAIL_SEQUENCES.has(row.sequence),
  );

  for (const date of dates) {
    groupRow.values[date.iso] = roundMoney(
      detailRows.reduce(
        (total, row) => total + numericValue(row.values[date.iso]),
        0,
      ),
    );
  }
}

function valueForDate(row: FluxoMensalDetailRow | undefined, date: string) {
  return roundMoney(numericValue(row?.values[date]));
}

function numericValue(value: unknown) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatRawDate(value: string | Date) {
  if (value instanceof Date) {
    return [
      value.getUTCFullYear().toString().padStart(4, "0"),
      (value.getUTCMonth() + 1).toString().padStart(2, "0"),
      value.getUTCDate().toString().padStart(2, "0"),
    ].join("-");
  }

  return String(value).slice(0, 10);
}
