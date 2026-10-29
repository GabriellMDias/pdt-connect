import { Prisma } from '@prisma/client';
import seedDailyResultConfig from '../../../../prisma/seed/modules/06-daily-result-config';
import { prisma } from '../../../../prisma/seed/helpers';
import { DEFAULT_DAILY_RESULT_LINE_CONFIG } from './default-daily-result-line-config';

jest.mock('../../../../prisma/seed/helpers', () => ({
  prisma: { dailyResultLineConfig: { upsert: jest.fn() } },
}));

describe('Daily result startup seed', () => {
  const upsert = prisma.dailyResultLineConfig.upsert as jest.Mock;
  let rows: Map<string, Prisma.DailyResultLineConfigUncheckedCreateInput>;

  beforeEach(() => {
    rows = new Map();
    upsert.mockReset().mockImplementation(async ({ where, create, update }) => {
      const current = rows.get(where.lineId);
      const row = current ? { ...current, ...update } : { ...create };
      rows.set(where.lineId, row);
      return row;
    });
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('creates missing defaults and can run repeatedly without changing them', async () => {
    await seedDailyResultConfig();
    expect(rows.size).toBe(DEFAULT_DAILY_RESULT_LINE_CONFIG.length);
    for (const line of DEFAULT_DAILY_RESULT_LINE_CONFIG) {
      expect(rows.get(line.lineId)).toMatchObject({
        lineId: line.lineId,
        label: line.label,
        order: line.order,
        sourceType: line.sourceType,
        active: line.active ?? true,
      });
    }
    const initialRows = [...rows.entries()];
    await seedDailyResultConfig();
    expect([...rows.entries()]).toEqual(initialRows);
  });

  it('preserves saved order and all custom settings while filling missing defaults', async () => {
    await seedDailyResultConfig();
    const first = DEFAULT_DAILY_RESULT_LINE_CONFIG[0];
    const custom = {
      ...rows.get(first.lineId),
      order: 999,
      label: 'Descricao personalizada',
      active: false,
      visible: false,
      bold: true,
      shade: true,
      vrDreId: 123,
      sourceConfig: { vrDreTerms: [{ vrDreId: 123, multiplier: -1 }], vrExcludedAccountIds: [3435] },
      calculationConfig: { terms: [{ lineKey: 'custom', multiplier: 1 }] },
      styleConfig: { color: '#123456' },
      detailConfig: { enabled: false },
    };
    rows.set(first.lineId, custom);
    rows.set('custom', { ...custom, lineId: 'custom' });
    const missing = DEFAULT_DAILY_RESULT_LINE_CONFIG[1];
    rows.delete(missing.lineId);
    upsert.mockClear();

    await seedDailyResultConfig();
    await seedDailyResultConfig();

    expect(rows.get(first.lineId)).toEqual(custom);
    expect(rows.get('custom')).toEqual({ ...custom, lineId: 'custom' });
    expect(rows.get(missing.lineId)).toMatchObject({ order: missing.order });
    expect(rows.size).toBe(DEFAULT_DAILY_RESULT_LINE_CONFIG.length + 1);
    for (const [args] of upsert.mock.calls) {
      expect(args.update).toEqual({});
    }
  });
});
