export const STOCK_WRITE_OFFS = {
  breakage: {
    label: 'Quebra',
    slug: 'quebra',
    observation: 'PDT MOBILE QUEBRA',
    permission: 'stock-breakage:lancar',
    eventType: 'breakage.item.recorded',
  },
  loss: {
    label: 'Perda',
    slug: 'perda',
    observation: 'PDT MOBILE PERDA',
    permission: 'stock-loss:lancar',
    eventType: 'loss.item.recorded',
  },
} as const;

export type StockWriteOffRoutine = keyof typeof STOCK_WRITE_OFFS;
