import { DailyResultLineFormat, DailyResultLineSourceType } from '@prisma/client';
import { DailyResultConfigService } from './daily-result-config.service';
import { readVrExcludedAccountIds } from '../vrmaster-account-exclusions';

describe('VRMaster accounting exclusions', () => {
  const dto = {
    lineId: 'recCom',
    label: 'RECEITAS COMERCIAIS',
    order: 8,
    sourceType: DailyResultLineSourceType.DIRECT_FIELD,
    format: DailyResultLineFormat.money,
    sourceConfig: {
      sourceField: 'recCom',
      vrDreTerms: [{ vrDreId: 6, multiplier: 1 }],
      vrExcludedAccountIds: [3435, 3430],
    },
  };

  const makeService = () => {
    const prisma = {
      dailyResultLineConfig: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => data),
        update: jest.fn().mockImplementation(({ data }) => data),
      },
    };
    return {
      prisma,
      service: new DailyResultConfigService(prisma as never, {} as never),
    };
  };

  it('saves exceptions in the existing sourceConfig JSON', async () => {
    const { service, prisma } = makeService();
    const result = await service.create(dto);
    expect(result.sourceConfig).toEqual(dto.sourceConfig);
    expect(prisma.dailyResultLineConfig.create).toHaveBeenCalledTimes(1);
  });

  it('preserves exceptions on partial updates and allows clearing them', async () => {
    const { service, prisma } = makeService();
    prisma.dailyResultLineConfig.findUnique.mockResolvedValue({ id: 1, ...dto });
    await service.update(1, { label: 'Receitas' });
    expect(prisma.dailyResultLineConfig.update).toHaveBeenLastCalledWith({
      where: { id: 1 },
      data: { label: 'Receitas' },
    });
    const sourceConfig = { ...dto.sourceConfig, vrExcludedAccountIds: [] };
    await service.update(1, { sourceConfig });
    expect(prisma.dailyResultLineConfig.update).toHaveBeenLastCalledWith({
      where: { id: 1 }, data: { sourceConfig },
    });
  });

  it.each([null, '3435', {}, [0], [-1], [1.5], ['3435'], [true], [2147483648]])(
    'rejects malformed exclusion lists before saving: %p',
    async (vrExcludedAccountIds) => {
      const { service, prisma } = makeService();
      await expect(service.create({
        ...dto,
        sourceConfig: { ...dto.sourceConfig, vrExcludedAccountIds },
      })).rejects.toThrow('vrExcludedAccountIds');
      expect(prisma.dailyResultLineConfig.create).not.toHaveBeenCalled();
    },
  );

  it('keeps configurations without exceptions compatible', () => {
    expect(readVrExcludedAccountIds(null)).toEqual([]);
    expect(readVrExcludedAccountIds({ sourceField: 'recCom' })).toEqual([]);
    expect(readVrExcludedAccountIds({ vrExcludedAccountIds: [] })).toEqual([]);
    expect(readVrExcludedAccountIds({ vrExcludedAccountIds: [3435, 3430, 3435] }))
      .toEqual([3430, 3435]);
  });

  it('rejects exceptions on calculated lines', async () => {
    const { service } = makeService();
    await expect(service.create({
      ...dto,
      sourceType: DailyResultLineSourceType.SUM,
      calculationConfig: { terms: [{ lineKey: 'recBruta', multiplier: 1 }] },
    })).rejects.toThrow('Campo Direto');
  });
});
