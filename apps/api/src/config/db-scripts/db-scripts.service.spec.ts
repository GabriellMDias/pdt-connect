import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { CronJob } from 'cron';
import { IntegrationClientService } from '../../auth/integrations/integration-client.service';
import { IntegrationService } from '../../auth/integrations/integration.service';
import { PrismaService } from '../../db/prisma/prisma.service';
import { PgService } from '../../db/pg/pg.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { DbScriptsService } from './db-scripts.service';

describe('DbScriptsService com scheduler real', () => {
  let app: INestApplication;
  let scheduler: SchedulerRegistry;
  let service: DbScriptsService;
  const prisma = { dbScript: { findMany: jest.fn() } };

  beforeEach(async () => {
    prisma.dbScript.findMany.mockResolvedValue([]);
    const module = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        DbScriptsService,
        IntegrationService,
        IntegrationClientService,
        { provide: ConfigService, useValue: { get: () => undefined } },
        { provide: PrismaService, useValue: prisma },
        { provide: PgService, useValue: {} },
        { provide: NotificationsService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    scheduler = module.get(SchedulerRegistry);
    service = module.get(DbScriptsService);
  });

  afterEach(async () => { await app.close(); });

  it('inicializa com o intervalo de limpeza de identidade registrado', async () => {
    await app.init();
    // @Interval da IntegrationService é registrado mesmo com clientes desabilitados.
    expect(scheduler.getIntervals()).toHaveLength(1);
    expect(scheduler.getIntervals()[0]).not.toMatch(/^dbscript:/);
  });

  it('recarrega apenas jobs dbscript sem remover intervalos/crons de outros módulos', async () => {
    prisma.dbScript.findMany.mockResolvedValue([
      { id: 7, enabled: true, scheduleType: 'INTERVAL', intervalSeconds: 3600 },
      { id: 8, enabled: true, scheduleType: 'CRON', cronExpression: '0 0 1 1 *' },
    ]);
    await app.init();
    const cleanupName = scheduler.getIntervals().find((name) => !name.startsWith('dbscript:'))!;
    const cleanupHandle = scheduler.getInterval(cleanupName);
    const oldScriptHandle = scheduler.getInterval('dbscript:7');
    const foreignCron = new CronJob('0 0 1 1 *', () => undefined);
    scheduler.addCronJob('other:cron', foreignCron as unknown as ReturnType<SchedulerRegistry['getCronJob']>);

    prisma.dbScript.findMany.mockResolvedValue([
      { id: 7, enabled: true, scheduleType: 'INTERVAL', intervalSeconds: 3600 },
    ]);
    await service.loadAndRegisterAll();
    expect(scheduler.doesExist('cron', 'dbscript:8')).toBe(false);
    expect(scheduler.getCronJob('other:cron')).toBe(foreignCron);
    expect(scheduler.getInterval(cleanupName)).toBe(cleanupHandle);
    expect(scheduler.getInterval('dbscript:7')).not.toBe(oldScriptHandle);
    expect(scheduler.getIntervals().sort()).toEqual([cleanupName, 'dbscript:7'].sort());

    // Um segundo recarregamento não acumula intervalos.
    await service.loadAndRegisterAll();
    expect(scheduler.getIntervals()).toHaveLength(2);
    expect(scheduler.getInterval(cleanupName)).toBe(cleanupHandle);
  });
});
