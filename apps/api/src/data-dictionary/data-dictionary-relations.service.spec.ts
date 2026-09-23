import {
  DataDictionaryRelationType,
  DataDictionarySource,
} from "@prisma/client";
import { DataDictionaryRelationsService } from "./data-dictionary-relations.service";
import { IntrospectedRelation } from "src/report-data-sources/report-data-source.types";

describe("DataDictionaryRelationsService", () => {
  const relation: IntrospectedRelation = {
    name: "child_parent_fk",
    sourceSchemaName: "public",
    sourceObjectName: "child",
    targetSchemaName: "public",
    targetObjectName: "parent",
    relationType: DataDictionaryRelationType.MANY_TO_ONE,
    fieldPairs: [
      { sourceColumnName: "tenant_id", targetColumnName: "tenant_id" },
      { sourceColumnName: "parent_id", targetColumnName: "id" },
    ],
  };
  const entities = [
    {
      id: 1,
      schemaName: "public",
      objectName: "child",
      isPresent: true,
      fields: [
        { id: 11, columnName: "tenant_id", isPresent: true },
        { id: 12, columnName: "parent_id", isPresent: true },
      ],
    },
    {
      id: 2,
      schemaName: "public",
      objectName: "parent",
      isPresent: true,
      fields: [
        { id: 21, columnName: "tenant_id", isPresent: true },
        { id: 22, columnName: "id", isPresent: true },
      ],
    },
  ];
  function setup() {
    const tx = {
      $queryRaw: jest.fn(),
      dataDictionaryEntity: { findMany: jest.fn().mockResolvedValue(entities) },
      dataDictionaryRelation: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 100 }),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    return { tx, service: new DataDictionaryRelationsService() };
  }
  it("defers missing endpoints and creates one composite relation on reverse import", async () => {
    const { tx, service } = setup();
    tx.dataDictionaryEntity.findMany.mockResolvedValueOnce([entities[0]]);
    await service.sync(tx as never, DataDictionarySource.VRMASTER, [relation], {
      schemaName: "public",
      objectName: "child",
    });
    expect(tx.dataDictionaryRelation.create).not.toHaveBeenCalled();
    await service.sync(tx as never, DataDictionarySource.VRMASTER, [relation], {
      schemaName: "public",
      objectName: "parent",
    });
    expect(tx.dataDictionaryRelation.create).toHaveBeenCalledTimes(1);
    expect(tx.dataDictionaryRelation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sourceFieldId: 11,
        targetFieldId: 21,
        fieldPairs: relation.fieldPairs,
        origin: "POSTGRES",
        isPresent: true,
      }),
    });
  });
  it("marks only scoped automatic relations missing and restores without changing curated active", async () => {
    const { tx, service } = setup();
    tx.dataDictionaryRelation.findMany.mockResolvedValue([
      {
        id: 100,
        origin: "POSTGRES",
        sourceEntityId: 1,
        physicalKey: JSON.stringify([
          "POSTGRES",
          "public",
          "child",
          "child_parent_fk",
        ]),
        active: false,
      },
    ]);
    await service.sync(tx as never, DataDictionarySource.VRMASTER, [], {
      schemaName: "public",
      objectName: "parent",
    });
    expect(tx.dataDictionaryRelation.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        origin: { in: ["PRISMA", "POSTGRES"] },
        OR: [{ sourceEntityId: 2 }, { targetEntityId: 2 }],
      }),
    });
    expect(tx.dataDictionaryRelation.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [100] } },
      data: { isPresent: false },
    });
    await service.sync(tx as never, DataDictionarySource.VRMASTER, [relation]);
    expect(tx.dataDictionaryRelation.update).toHaveBeenCalledWith({
      where: { id: 100 },
      data: expect.objectContaining({ isPresent: true }),
    });
    expect(
      tx.dataDictionaryRelation.update.mock.calls[0][0].data,
    ).not.toHaveProperty("active");
  });
  it("does not infer partial composite relationships when a column is missing", async () => {
    const { tx, service } = setup();
    tx.dataDictionaryEntity.findMany.mockResolvedValue([
      { ...entities[0], fields: [entities[0].fields[0]] },
      entities[1],
    ]);
    await service.sync(tx as never, DataDictionarySource.VRMASTER, [relation]);
    expect(tx.dataDictionaryRelation.create).not.toHaveBeenCalled();
  });
  it("adopts physical relations for Prisma despite JSON object or pair order differences", async () => {
    const { tx, service } = setup();
    tx.dataDictionaryRelation.findMany.mockResolvedValue([
      {
        id: 100,
        origin: "POSTGRES",
        sourceEntityId: 1,
        targetEntityId: 2,
        physicalKey: "physical",
        fieldPairs: [
          { targetColumnName: "id", sourceColumnName: "parent_id" },
          { targetColumnName: "tenant_id", sourceColumnName: "tenant_id" },
        ],
        active: false,
      },
    ]);
    await service.sync(
      tx as never,
      DataDictionarySource.PDT_CONNECT,
      [relation],
      undefined,
      "PRISMA",
    );
    expect(tx.dataDictionaryRelation.create).not.toHaveBeenCalled();
    expect(tx.dataDictionaryRelation.update).toHaveBeenCalledWith({
      where: { id: 100 },
      data: expect.objectContaining({
        origin: "PRISMA",
        fieldPairs: relation.fieldPairs,
      }),
    });
  });
  it("is idempotent when the same discovery appears twice", async () => {
    const { tx, service } = setup();
    tx.dataDictionaryRelation.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: 100,
    }));
    await service.sync(tx as never, DataDictionarySource.VRMASTER, [
      relation,
      relation,
    ]);
    expect(tx.dataDictionaryRelation.create).toHaveBeenCalledTimes(1);
    expect(tx.dataDictionaryRelation.update).toHaveBeenCalledTimes(1);
  });

  it("keeps every composite field ID, curated state and relation ID across table and column mappings", async () => {
    const { tx, service } = setup();
    const saved: any[] = [];
    tx.dataDictionaryRelation.findMany.mockResolvedValue(saved);
    tx.dataDictionaryRelation.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: 100,
      active: false,
      name: "Curated name",
    }));
    await service.sync(
      tx as never,
      DataDictionarySource.PDT_CONNECT,
      [relation],
      undefined,
      "PRISMA",
    );
    expect(saved[0].physicalKey).toBe(
      JSON.stringify([
        "PRISMA",
        1,
        2,
        [
          [11, 21],
          [12, 22],
        ],
      ]),
    );
    const renamed = {
      ...relation,
      sourceSchemaName: "catalog",
      sourceObjectName: "mapped_child",
      targetObjectName: "mapped_parent",
      fieldPairs: [
        { sourceColumnName: "mapped_parent", targetColumnName: "mapped_id" },
        {
          sourceColumnName: "mapped_tenant",
          targetColumnName: "mapped_tenant",
        },
      ],
    };
    tx.dataDictionaryEntity.findMany.mockResolvedValue([
      {
        ...entities[0],
        schemaName: "catalog",
        objectName: "mapped_child",
        fields: [
          { ...entities[0].fields[0], columnName: "mapped_tenant" },
          { ...entities[0].fields[1], columnName: "mapped_parent" },
        ],
      },
      {
        ...entities[1],
        objectName: "mapped_parent",
        fields: [
          { ...entities[1].fields[0], columnName: "mapped_tenant" },
          { ...entities[1].fields[1], columnName: "mapped_id" },
        ],
      },
    ]);
    await service.sync(
      tx as never,
      DataDictionarySource.PDT_CONNECT,
      [renamed, renamed],
      undefined,
      "PRISMA",
    );
    expect(tx.dataDictionaryRelation.create).toHaveBeenCalledTimes(1);
    expect(tx.dataDictionaryRelation.update).toHaveBeenCalledTimes(2);
    expect(saved[0]).toEqual(
      expect.objectContaining({
        id: 100,
        active: false,
        name: "Curated name",
        isPresent: true,
        fieldPairs: renamed.fieldPairs,
      }),
    );
    expect(tx.dataDictionaryRelation.updateMany).not.toHaveBeenCalled();
    expect(tx.$queryRaw.mock.calls[0][0].join("")).toBe(
      "SELECT pg_advisory_xact_lock(76421831)::text",
    );
  });

  it("upgrades legacy composite Prisma identities after simultaneous table and column mappings", async () => {
    const { tx, service } = setup();
    const prior = {
      id: 100,
      origin: "PRISMA",
      sourceEntityId: 1,
      targetEntityId: 2,
      sourceFieldId: 11,
      targetFieldId: 21,
      active: false,
      name: "Curated name",
      isPresent: false,
      physicalKey: JSON.stringify([
        "PRISMA",
        "old_schema",
        "old_child",
        relation.name,
      ]),
      fieldPairs: [
        { sourceColumnName: "old_tenant", targetColumnName: "old_tenant" },
        { sourceColumnName: "old_parent", targetColumnName: "old_id" },
      ],
    };
    tx.dataDictionaryRelation.findMany.mockResolvedValue([prior]);
    await service.sync(
      tx as never,
      DataDictionarySource.PDT_CONNECT,
      [relation],
      undefined,
      "PRISMA",
    );
    expect(tx.dataDictionaryRelation.create).not.toHaveBeenCalled();
    expect(tx.dataDictionaryRelation.update).toHaveBeenCalledWith({
      where: { id: 100 },
      data: expect.objectContaining({
        physicalKey: JSON.stringify([
          "PRISMA",
          1,
          2,
          [
            [11, 21],
            [12, 22],
          ],
        ]),
        fieldPairs: relation.fieldPairs,
      }),
    });
    expect(prior).toEqual(
      expect.objectContaining({
        active: false,
        name: "Curated name",
        isPresent: true,
      }),
    );
  });

  it("does not collapse composite relations that only share the first pair", async () => {
    const { tx, service } = setup();
    const saved: any[] = [];
    tx.dataDictionaryRelation.findMany.mockResolvedValue(saved);
    tx.dataDictionaryRelation.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: saved.length + 100,
    }));
    await service.sync(
      tx as never,
      DataDictionarySource.PDT_CONNECT,
      [
        relation,
        {
          ...relation,
          name: "other_relation",
          fieldPairs: [relation.fieldPairs[0]],
        },
      ],
      undefined,
      "PRISMA",
    );
    expect(tx.dataDictionaryRelation.create).toHaveBeenCalledTimes(2);
    expect(saved[0].physicalKey).not.toEqual(saved[1].physicalKey);
  });

  it("does not guess between ambiguous legacy identities", async () => {
    const { tx, service } = setup();
    tx.dataDictionaryRelation.findMany.mockResolvedValue(
      ["old_child", "older_child"].map((name, index) => ({
        id: 100 + index,
        origin: "PRISMA",
        sourceEntityId: 1,
        targetEntityId: 2,
        sourceFieldId: 11,
        targetFieldId: 21,
        physicalKey: JSON.stringify(["PRISMA", "public", name, relation.name]),
        fieldPairs: [
          { sourceColumnName: "old_tenant", targetColumnName: "old_tenant" },
          { sourceColumnName: "old_parent", targetColumnName: "old_id" },
        ],
      })),
    );
    await service.sync(
      tx as never,
      DataDictionarySource.PDT_CONNECT,
      [relation],
      undefined,
      "PRISMA",
    );
    expect(tx.dataDictionaryRelation.update).not.toHaveBeenCalled();
    expect(tx.dataDictionaryRelation.create).not.toHaveBeenCalled();
    expect(tx.dataDictionaryRelation.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [100, 101] } },
      data: { isPresent: false },
    });
  });

  it("adopts a physical relation once and gives Prisma precedence on subsequent discovery", async () => {
    const { tx, service } = setup();
    const saved = [
      {
        id: 100,
        origin: "POSTGRES",
        sourceEntityId: 1,
        targetEntityId: 2,
        fieldPairs: relation.fieldPairs,
        physicalKey: "physical",
        active: false,
      },
    ];
    tx.dataDictionaryRelation.findMany.mockResolvedValue(saved);
    await service.sync(
      tx as never,
      DataDictionarySource.PDT_CONNECT,
      [relation, relation],
      undefined,
      "PRISMA",
    );
    await service.sync(tx as never, DataDictionarySource.PDT_CONNECT, [
      relation,
    ]);
    expect(tx.dataDictionaryRelation.create).not.toHaveBeenCalled();
    expect(tx.dataDictionaryRelation.update).toHaveBeenCalledTimes(2);
    expect(tx.dataDictionaryRelation.updateMany).not.toHaveBeenCalled();
    expect(saved[0]).toEqual(
      expect.objectContaining({ origin: "PRISMA", active: false }),
    );
  });
});
