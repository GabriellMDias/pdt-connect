import { BadRequestException, NotFoundException } from "@nestjs/common";
import {
  DataDictionaryLogicalType,
  DataDictionaryObjectType,
  DataDictionaryRelationType,
  DataDictionarySource,
} from "@prisma/client";
import { DataDictionaryIntrospectionService } from "./data-dictionary-introspection.service";
import { DataDictionaryService } from "./data-dictionary.service";

describe("DataDictionaryService", () => {
  function createService() {
    const prisma = {
      $queryRaw: jest.fn(),
      dataDictionaryEntity: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      dataDictionaryField: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
      },
      dataDictionaryRelation: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    const introspection = {
      preview: jest.fn(),
    };
    prisma.$transaction.mockImplementation((work) =>
      typeof work === "function" ? work(prisma) : Promise.all(work),
    );
    const relations = { sync: jest.fn() };
    const service = new DataDictionaryService(
      prisma as never,
      introspection as unknown as DataDictionaryIntrospectionService,
      relations as never,
    );
    return { service, prisma, introspection, relations };
  }

  it("reintrospects the selected object before persisting curated metadata", async () => {
    const { service, prisma, introspection } = createService();
    prisma.dataDictionaryEntity.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 10,
        fields: [],
        sourceRelations: [],
        targetRelations: [],
      });
    prisma.dataDictionaryEntity.create.mockResolvedValue({ id: 10 });
    introspection.preview.mockResolvedValue({
      source: DataDictionarySource.VRMASTER,
      schemaName: "public",
      objectName: "loja",
      objectType: DataDictionaryObjectType.TABLE,
      suggestedLabel: "Loja",
      fields: [
        {
          columnName: "id_loja",
          databaseType: "integer",
          logicalType: DataDictionaryLogicalType.INTEGER,
          nullable: false,
          primaryKey: true,
          displayOrder: 0,
          suggestedLabel: "Id loja",
        },
      ],
    });

    await service.importEntity({
      source: DataDictionarySource.VRMASTER,
      schemaName: "public",
      objectName: "loja",
      label: "Lojas",
      fields: [
        {
          columnName: "id_loja",
          label: "Código",
          logicalType: DataDictionaryLogicalType.INTEGER,
        },
      ],
    });

    expect(introspection.preview).toHaveBeenCalledWith(
      DataDictionarySource.VRMASTER,
      "public",
      "loja",
    );
    expect(prisma.$queryRaw.mock.calls[0][0].join("")).toBe(
      "SELECT pg_advisory_xact_lock(76421831)::text",
    );
    expect(prisma.dataDictionaryEntity.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          source: DataDictionarySource.VRMASTER,
          schemaName: "public",
          objectName: "loja",
          fields: {
            create: [
              expect.objectContaining({
                columnName: "id_loja",
                databaseType: "integer",
                nullable: false,
                primaryKey: true,
                label: "Código",
              }),
            ],
          },
        }),
      }),
    );
  });

  it("rejects logical relations across different data sources", async () => {
    const { service, prisma } = createService();
    prisma.$transaction.mockResolvedValue([
      { id: 1, source: DataDictionarySource.VRMASTER },
      { id: 2, source: DataDictionarySource.PDT_CONNECT },
      { id: 11, entityId: 1 },
      { id: 22, entityId: 2 },
    ]);

    await expect(
      service.createRelation({
        name: "cross_source",
        sourceEntityId: 1,
        sourceFieldId: 11,
        targetEntityId: 2,
        targetFieldId: 22,
        relationType: DataDictionaryRelationType.MANY_TO_ONE,
        active: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.dataDictionaryRelation.create).not.toHaveBeenCalled();
  });

  it("refreshes physical attributes while preserving curated labels and logical settings", async () => {
    const { service, prisma, introspection, relations } = createService();
    prisma.dataDictionaryEntity.findUnique.mockResolvedValue({
      id: 1,
      source: DataDictionarySource.VRMASTER,
      schemaName: "public",
      objectName: "loja",
      fields: [
        { id: 11, columnName: "id", label: "Custom", logicalType: "TEXT" },
        { id: 12, columnName: "removed" },
      ],
    });
    introspection.preview.mockResolvedValue({
      source: DataDictionarySource.VRMASTER,
      schemaName: "public",
      objectName: "loja",
      objectType: "TABLE",
      fields: [
        {
          columnName: "id",
          databaseType: "bigint",
          nullable: false,
          primaryKey: true,
        },
        {
          columnName: "new",
          databaseType: "text",
          logicalType: "TEXT",
          nullable: true,
          primaryKey: false,
          displayOrder: 2,
        },
      ],
      relations: [],
    });
    await service.refreshEntity(1);
    expect(prisma.$queryRaw.mock.calls[0][0].join("")).toBe(
      "SELECT pg_advisory_xact_lock(76421831)::text",
    );
    expect(prisma.dataDictionaryField.update).toHaveBeenCalledWith({
      where: { id: 11 },
      data: {
        databaseType: "bigint",
        nullable: false,
        primaryKey: true,
        isPresent: true,
      },
    });
    expect(prisma.dataDictionaryField.updateMany).toHaveBeenCalledWith({
      where: { entityId: 1, columnName: { notIn: ["id", "new"] } },
      data: { isPresent: false },
    });
    expect(prisma.dataDictionaryField.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        entityId: 1,
        columnName: "new",
        isPresent: true,
      }),
    });
    expect(relations.sync).toHaveBeenCalled();
  });

  it("rejects changes to annotation labels and exposing sensitive fields", async () => {
    const { service, prisma } = createService();
    prisma.dataDictionaryEntity.findUnique.mockResolvedValue({
      schemaMetadata: { label: "Schema label" },
    });
    await expect(
      service.updateEntity(1, { label: "Custom" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.dataDictionaryField.findUnique.mockResolvedValue({
      id: 1,
      entityId: 1,
      sensitive: true,
      schemaMetadata: {},
    });
    await expect(
      service.updateField(1, { visible: true }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.dataDictionaryField.update).not.toHaveBeenCalled();
  });

  it("marks missing physical objects unavailable using an adapter-compatible lock", async () => {
    const { service, prisma, introspection, relations } = createService();
    prisma.dataDictionaryEntity.findUnique.mockResolvedValue({
      id: 1,
      source: DataDictionarySource.VRMASTER,
      schemaName: "public",
      objectName: "missing",
      fields: [],
    });
    introspection.preview.mockRejectedValue(new NotFoundException());
    await service.refreshEntity(1);
    expect(prisma.$queryRaw.mock.calls[0][0].join("")).toBe(
      "SELECT pg_advisory_xact_lock(76421831)::text",
    );
    expect(prisma.dataDictionaryRelation.updateMany).toHaveBeenCalledWith({
      where: {
        origin: { not: "MANUAL" },
        OR: [{ sourceEntityId: 1 }, { targetEntityId: 1 }],
      },
      data: { isPresent: false },
    });
    expect(relations.sync).not.toHaveBeenCalled();
  });

  it("rejects structural edits to inferred relationships", async () => {
    const { service, prisma } = createService();
    prisma.dataDictionaryRelation.findUnique.mockResolvedValue({
      id: 1,
      origin: "POSTGRES",
    });
    await expect(
      service.updateRelation(1, { sourceFieldId: 2 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.dataDictionaryRelation.update).not.toHaveBeenCalled();
  });
});
