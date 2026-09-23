import { DataDictionarySource } from "@prisma/client";
import { ReportBuilderService } from "./report-builder.service";
import { ConflictException } from "@nestjs/common";
import { DEFAULT_PAGE_CONFIG, defaultLayout } from "./report-layout.types";

describe("ReportBuilderService dynamic permissions", () => {
  const reportId = "11111111-1111-4111-8111-111111111111";

  it("creates a report permission from the immutable report UUID", async () => {
    const tx = {
      report: {
        create: jest.fn().mockResolvedValue({
          id: reportId,
          key: "sales-report",
          name: "Relatório de Venda",
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      permission: { create: jest.fn().mockResolvedValue({}) },
      reportVersion: {
        create: jest.fn().mockResolvedValue({ id: "draft-1" }),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new ReportBuilderService(prisma as never);

    await service.create({
      key: "sales-report",
      name: "Relatório de Venda",
      dataSource: DataDictionarySource.PDT_CONNECT,
      controlAccess: true,
    });

    expect(tx.permission.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        code: `reports:execute:${reportId}`,
        label: "Relatório de Venda",
        groupPath: "Relatórios",
        sourceType: "REPORT",
        sourceId: reportId,
        active: true,
      }),
    });
  });

  it("renames the friendly label without changing the permission code", async () => {
    const permissionCode = `reports:execute:${reportId}`;
    const tx = {
      report: {
        findUnique: jest.fn().mockResolvedValue({
          id: reportId,
          name: "Nome antigo",
          description: null,
          active: true,
          controlAccess: true,
          permissionCode,
        }),
        update: jest.fn().mockResolvedValue({ id: reportId }),
      },
      permission: {
        upsert: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new ReportBuilderService(prisma as never);

    await service.update(reportId, { name: "Novo nome" });

    expect(tx.permission.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { code: permissionCode },
        update: expect.objectContaining({ label: "Novo nome" }),
      }),
    );
    expect(tx.report.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ permissionCode }),
      }),
    );
  });

  it("soft-deletes the report and deactivates its managed permission", async () => {
    const permissionCode = `reports:execute:${reportId}`;
    const tx = {
      report: {
        findUnique: jest.fn().mockResolvedValue({
          id: reportId,
          name: "Relatório",
          description: null,
          active: true,
          controlAccess: true,
          permissionCode,
        }),
        update: jest.fn().mockResolvedValue({ id: reportId, active: false }),
      },
      permission: {
        upsert: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const prisma = {
      $transaction: jest.fn((callback) => callback(tx)),
    };
    const service = new ReportBuilderService(prisma as never);

    await service.remove(reportId);

    expect(tx.permission.updateMany).toHaveBeenCalledWith({
      where: { code: permissionCode, sourceType: "REPORT" },
      data: { active: false },
    });
    expect(tx.report.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ active: false }),
      }),
    );
  });
});

describe("ReportBuilderService version consistency", () => {
  const version = {
    id: "22222222-2222-4222-8222-222222222222",
    reportId: "11111111-1111-4111-8111-111111111111",
    version: 1,
    revision: 3,
    status: "DRAFT",
    schemaVersion: 1,
    sqlText: "select 1 as value",
    pageConfig: DEFAULT_PAGE_CONFIG,
    layout: defaultLayout(),
    parameters: [],
    fields: [],
    variables: [],
    groups: [],
  };
  function fixture() {
    const report = {
      id: version.reportId,
      draftVersionId: version.id,
      draftVersion: version,
      publishedVersion: null,
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: report.id }]),
      report: {
        findUnique: jest.fn().mockResolvedValue(report),
        update: jest.fn().mockResolvedValue(report),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      reportVersion: {
        aggregate: jest.fn().mockResolvedValue({ _max: { version: 1 } }),
        create: jest
          .fn()
          .mockResolvedValue({ ...version, id: "new-draft", version: 2 }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ ...version, status: "PUBLISHED" }),
      },
    };
    const prisma = {
      report: { findUnique: jest.fn().mockResolvedValue(report) },
      reportVersion: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      $transaction: jest.fn((callback) => callback(tx)),
    };
    return {
      report,
      tx,
      prisma,
      service: new ReportBuilderService(prisma as never),
    };
  }

  it("publishes only the same draft revision used for its checksum", async () => {
    const { tx, service } = fixture();
    await service.publish(version.reportId);
    expect(tx.reportVersion.updateMany).toHaveBeenCalledWith({
      where: {
        id: version.id,
        reportId: version.reportId,
        status: "DRAFT",
        revision: 3,
      },
      data: {
        status: "PUBLISHED",
        publishedAt: expect.any(Date),
        checksum: expect.stringMatching(/^[a-f0-9]{64}$/),
      },
    });
    expect(tx.report.updateMany).toHaveBeenCalledWith({
      where: { id: version.reportId, draftVersionId: version.id },
      data: { publishedVersionId: version.id, draftVersionId: null },
    });
  });

  it("rejects a publish when another save or publication won the race", async () => {
    const { tx, service } = fixture();
    tx.reportVersion.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.publish(version.reportId)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.report.updateMany).not.toHaveBeenCalled();
  });

  it("rejects publication if the report no longer points to that draft", async () => {
    const { tx, service } = fixture();
    tx.report.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.publish(version.reportId)).rejects.toThrow(
      ConflictException,
    );
  });

  it.each([
    { versionId: "33333333-3333-4333-8333-333333333333", revision: 3 },
    { versionId: version.id, revision: 2 },
  ])(
    "rejects stale publication requests before the transaction",
    async (expected) => {
      const { tx, service } = fixture();
      await expect(service.publish(version.reportId, expected)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.reportVersion.updateMany).not.toHaveBeenCalled();
    },
  );

  it("reuses the draft created by a concurrent request after acquiring the report lock", async () => {
    const { tx, prisma, service, report } = fixture();
    prisma.report.findUnique.mockResolvedValue({
      ...report,
      draftVersion: null,
      publishedVersion: version,
    } as never);
    const result = await service.draft(version.reportId);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(result.version.id).toBe(version.id);
    expect(tx.reportVersion.create).not.toHaveBeenCalled();
  });

  it("copies the publication read under the report lock when allocating a draft", async () => {
    const { tx, prisma, service, report } = fixture();
    prisma.report.findUnique.mockResolvedValue({
      ...report,
      draftVersion: null,
      publishedVersion: version,
    } as never);
    tx.report.findUnique.mockResolvedValue({
      ...report,
      draftVersion: null,
      publishedVersion: { ...version, sqlText: "select 2 as value" },
    } as never);
    await service.draft(version.reportId);
    expect(tx.reportVersion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sqlText: "select 2 as value",
        version: 2,
      }),
    });
  });

  it("rejects stale editors even when the replacement draft has the same revision", async () => {
    const { prisma, service } = fixture();
    await expect(
      service.saveDraft(version.reportId, {
        ...version,
        versionId: "33333333-3333-4333-8333-333333333333",
      }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.reportVersion.updateMany).not.toHaveBeenCalled();
  });

  it("acknowledges exactly the revision saved under the transaction lock", async () => {
    const { tx, prisma, service } = fixture();
    const saved = { ...version, revision: 4 };
    tx.reportVersion.findUniqueOrThrow.mockResolvedValue(saved);
    const response = await service.saveDraft(version.reportId, {
      ...version,
      versionId: version.id,
    });
    expect(response.version).toEqual(saved);
    expect(tx.reportVersion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: version.id, status: "DRAFT", revision: 3 },
      }),
    );
    expect(tx.reportVersion.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id: version.id },
    });
    expect(prisma.report.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.reportVersion.updateMany).not.toHaveBeenCalled();
  });

  it("does not acknowledge a stale save or fetch another editor's revision", async () => {
    const { tx, service } = fixture();
    tx.reportVersion.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.saveDraft(version.reportId, {
        ...version,
        versionId: version.id,
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.reportVersion.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});
