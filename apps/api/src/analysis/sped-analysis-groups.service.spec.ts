import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { SpedAnalysisGroupsService } from './sped-analysis-groups.service';

describe('SpedAnalysisGroupsService', () => {
  const spedAnalysisGroup = {
    count: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  };
  const spedAnalysisGroupAuditLog = {
    create: jest.fn(),
  };
  const analysisType = {
    upsert: jest.fn(),
  };
  const analysisField = {
    upsert: jest.fn(),
  };
  const spedRule = {
    count: jest.fn(),
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  };
  const prisma = {
    analysisType,
    analysisField,
    spedAnalysisGroup,
    spedAnalysisGroupAuditLog,
    spedRule,
    $transaction: jest.fn(async (arg: unknown) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      return (arg as (tx: unknown) => Promise<unknown>)(prisma);
    }),
  } as unknown as PrismaService;

  let service: SpedAnalysisGroupsService;

  beforeEach(() => {
    jest.clearAllMocks();
    analysisType.upsert.mockResolvedValue({ id: 10 });
    analysisField.upsert.mockResolvedValue({ id: 1 });
    spedAnalysisGroup.create.mockResolvedValue(buildGroup());
    spedRule.findUnique.mockResolvedValue({
      id: 99,
      analysisTypeId: 10,
      groupId: 1,
      source: 'FIXED_CODE',
      deletedAt: null,
    });
    service = new SpedAnalysisGroupsService(prisma);
  });

  it('lists active non-archived groups ordered by sort order', async () => {
    const group = buildGroup();
    spedAnalysisGroup.findMany.mockResolvedValue([group]);

    await expect(service.list()).resolves.toEqual([
      expect.objectContaining({
        id: group.id,
        code: group.code,
        name: group.name,
        rulesCount: 2,
        configurableRulesCount: 1,
        fixedRulesCount: 1,
      }),
    ]);

    expect(spedAnalysisGroup.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    );
  });

  it('creates a group and records audit', async () => {
    const group = buildGroup({ code: 'c170', name: 'C170' });
    spedAnalysisGroup.create.mockResolvedValue(group);
    spedAnalysisGroupAuditLog.create.mockResolvedValue({ id: 1n });

    await expect(
      service.create(
        {
          code: 'C170',
          name: 'C170',
          description: 'Itens',
          active: true,
          sortOrder: 170,
        },
        7,
      ),
    ).resolves.toMatchObject({
      code: 'c170',
      name: 'C170',
    });

    expect(spedAnalysisGroup.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        code: 'c170',
        name: 'C170',
        sortOrder: 170,
      }),
      include: expect.any(Object),
    });
    expect(spedAnalysisGroupAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'CREATED',
        userId: 7,
      }),
    });
  });

  it('returns conflict for duplicated code', async () => {
    spedAnalysisGroup.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique violation', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.create({ code: 'c170', name: 'C170' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('physically deletes a group without linked rules', async () => {
    const group = buildGroup();
    spedAnalysisGroup.findFirst.mockResolvedValue(group);
    spedRule.count.mockResolvedValue(0);
    spedAnalysisGroupAuditLog.create.mockResolvedValue({ id: 1n });
    spedAnalysisGroup.delete.mockResolvedValue(group);

    await expect(service.remove(group.id, 9)).resolves.toMatchObject({
      deleted: true,
      archived: false,
    });

    expect(spedAnalysisGroup.delete).toHaveBeenCalledWith({
      where: { id: group.id },
    });
    expect(spedAnalysisGroup.update).not.toHaveBeenCalled();
  });

  it('archives a group with linked rules', async () => {
    const group = buildGroup();
    const archived = {
      ...group,
      active: false,
      deletedAt: new Date('2026-06-19T10:00:00.000Z'),
    };
    spedAnalysisGroup.findFirst.mockResolvedValue(group);
    spedRule.count.mockResolvedValue(3);
    spedAnalysisGroup.update.mockResolvedValue(archived);
    spedAnalysisGroupAuditLog.create.mockResolvedValue({ id: 1n });

    await expect(service.remove(group.id)).resolves.toMatchObject({
      archived: true,
      active: false,
    });

    expect(spedAnalysisGroup.update).toHaveBeenCalledWith({
      where: { id: group.id },
      data: expect.objectContaining({
        active: false,
        deletedAt: expect.any(Date),
      }),
      include: expect.any(Object),
    });
    expect(spedAnalysisGroup.delete).not.toHaveBeenCalled();
  });

  it('returns not found for archived or unknown groups', async () => {
    spedAnalysisGroup.findFirst.mockResolvedValue(null);

    await expect(service.get(999)).rejects.toBeInstanceOf(NotFoundException);
  });
});

function buildGroup(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    code: 'c170',
    name: 'C170',
    description: 'Itens C170',
    active: true,
    sortOrder: 170,
    createdAt: new Date('2026-06-19T09:00:00.000Z'),
    updatedAt: new Date('2026-06-19T09:00:00.000Z'),
    deletedAt: null,
    _count: {
      rules: 2,
    },
    rules: [
      { id: 1, source: 'CONFIGURABLE', kind: 'ITEM_PREDICATE' },
      { id: 2, source: 'FIXED_CODE', kind: 'AGGREGATE_RECONCILIATION' },
    ],
    ...overrides,
  };
}
