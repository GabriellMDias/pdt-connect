import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { OkrCompradoresController } from './okr-compradores.controller';
import { OkrCompradoresService } from './okr-compradores.service';

describe('OKR HTTP permissions and target contract', () => {
  let app: INestApplication;
  let codes: string[];
  const service = { salvarMeta: jest.fn().mockResolvedValue({ saved: true }), resumo: jest.fn().mockResolvedValue([]) };
  const findMany = jest.fn().mockImplementation(({ where }) => Promise.resolve(
    codes.filter(code => where.permission.code.in.includes(code)).map(code => ({ permission: { code } })),
  ));

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [OkrCompradoresController],
      providers: [
        { provide: OkrCompradoresService, useValue: service },
        { provide: PrismaService, useValue: { userPermission: { findMany } } },
      ],
    }).overrideGuard(JwtAuthGuard).useValue({ canActivate(context) {
      context.switchToHttp().getRequest().user = { id: 2 };
      return true;
    } }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => { codes = []; jest.clearAllMocks(); });
  afterAll(async () => { await app.close(); });

  it('rejects reads without the consultation grant', async () => {
    await request(app.getHttpServer()).get('/okr-compradores/resumo').expect(403);
    expect(service.resumo).not.toHaveBeenCalled();
  });
  it('consultation permission cannot write targets', async () => {
    codes = ['okr-compradores:consultar'];
    await request(app.getHttpServer()).post('/okr-compradores/metas').send({}).expect(403);
    expect(service.salvarMeta).not.toHaveBeenCalled();
    expect(findMany.mock.calls[0][0].where.permission.active).toBe(true);
  });
  it.each(['WEEKLY', 'MONTHLY'])('saves a valid %s target with the editor permission', async (periodType) => {
    codes = ['okr-compradores:editar-metas'];
    const target = { mercadologico1: 10, periodType, referenceDate: '2026-10-04', marginOnSale: 25 };
    await request(app.getHttpServer()).post('/okr-compradores/metas').send({ ...target, unexpected: 'removed' }).expect(201);
    expect(service.salvarMeta).toHaveBeenCalledWith(2, target);
  });
  it('rejects an invalid period before writing', async () => {
    codes = ['okr-compradores:editar-metas'];
    await request(app.getHttpServer()).post('/okr-compradores/metas').send({ mercadologico1: 10, periodType: 'DAILY', referenceDate: '2026-10-04', marginOnSale: 25 }).expect(400);
    expect(service.salvarMeta).not.toHaveBeenCalled();
  });
});
