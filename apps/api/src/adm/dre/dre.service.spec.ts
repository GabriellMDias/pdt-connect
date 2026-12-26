import { Test, TestingModule } from '@nestjs/testing';
import { DreService } from './dre.service';
import { PgService } from 'src/db/pg/pg.service';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { ParametersService } from 'src/config/parameters/parameters.service';
import { DreCostCenterSalesService } from './dre-cost-center-sales.service';
import { DailyResultConsolidationService } from './daily-result-consolidation/daily-result-consolidation.service';
import { FiscalIntegrationStatusService } from 'src/fiscal/integration/fiscal-integration-status.service';
import { DRY_GOODS_PROVISION, INVALID_DRY_GOODS_PROVISION } from 'src/config/parameters/dry-goods-provision';

describe('DreService', () => {
  let service: DreService;
  let consolidation: DailyResultConsolidationService;
  const transaction = jest.fn();
  const marker = '2.5-invalid-synthetic-percentage';
  const readParameter = jest.fn().mockResolvedValue({ value: marker });

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DreService,
        DailyResultConsolidationService,
        { provide: PgService, useValue: {} },
        { provide: PrismaService, useValue: {
          costCenter: { findMany: async () => [{ id: 10 }] },
          dailyResultLineConfig: { findMany: async () => [] },
          $transaction: transaction,
        } },
        { provide: FiscalIntegrationStatusService, useValue: {
          validateFiscalIntegrationFinalizedForDateRange: async () => ({ status: 'OK', missingDates: [] }),
        } },
        { provide: ParametersService, useValue: { getEffectiveByCode: readParameter } },
        { provide: DreCostCenterSalesService, useValue: { getCostCenterSales: jest.fn() } },
      ],
    }).compile();

    service = module.get<DreService>(DreService);
    consolidation = module.get(DailyResultConsolidationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it.each(['dryRun', 'confirm'] as const)('stops %s before monthly writes on an invalid provision', async (operation) => {
    jest.spyOn(service, 'getCostCenterSales').mockResolvedValue([
      { costCenterId: 10, saleValue: 300, costWithoutTax: 0, taxValue: 0 },
    ]);
    jest.spyOn(service, 'getLossAndConsumption').mockResolvedValue([{ costCenterId: 10, totalValue: -9 }]);
    jest.spyOn(service, 'getCouponReturn').mockResolvedValue([]);
    jest.spyOn(service, 'getPackagingCost').mockResolvedValue([]);
    jest.spyOn(service, 'getCommercialRevenue').mockResolvedValue([]);
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(consolidation[operation]({ storeId: 1, month: '2026-10' })).rejects.toMatchObject({
        status: 500,
        message: expect.not.stringContaining(marker),
      });
      expect(readParameter).toHaveBeenCalledWith(DRY_GOODS_PROVISION);
      expect(transaction).not.toHaveBeenCalled();
      const diagnostics = log.mock.calls.flat().join(' ');
      expect(diagnostics).toContain(INVALID_DRY_GOODS_PROVISION);
      expect(diagnostics).not.toContain(marker);
    } finally {
      jest.restoreAllMocks();
    }
  });
});
