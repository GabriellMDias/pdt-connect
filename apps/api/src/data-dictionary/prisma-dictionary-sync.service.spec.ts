import { Logger } from '@nestjs/common';
import { PrismaDictionarySyncService } from './prisma-dictionary-sync.service';
import type { PrismaDictionaryManifest } from './prisma-dictionary.types';

const model = (extra: object = {}) => ({ name: 'Store', objectName: 'Store', schemaName: null, metadata: {}, fields: [{ name: 'id', columnName: 'id', type: 'Int', isList: false, metadata: {} }], relations: [], ...extra });
const manifest = (models = [model()]): PrismaDictionaryManifest => ({ version: 1, hash: 'fixture', models });
const column = (extra: object = {}) => ({ schemaName: 'public', objectName: 'Store', objectType: 'TABLE', columnName: 'id', databaseType: 'integer', nullable: false, primaryKey: true, displayOrder: 0, ...extra });
const field = (extra: object = {}) => ({ id: 12, entityId: 7, columnName: 'id', prismaField: 'id', schemaMetadata: {}, sensitive: false, isPresent: true, databaseType: 'integer', nullable: false, primaryKey: true, label: 'Meu identificador', description: 'Curado', logicalType: 'TEXT', visible: false, searchable: false, filterable: false, sortable: false, defaultFormat: '000', displayOrder: 99, ...extra });
const entity = (extra: object = {}) => ({ id: 7, source: 'PDT_CONNECT', schemaName: 'public', objectName: 'Store', objectType: 'TABLE', prismaModel: 'Store', schemaMetadata: {}, isPresent: true, label: 'Minhas lojas', description: 'Curado', active: false, fields: [field()], ...extra });

function fixture(initial = [entity()], initialColumns = [column()]) {
  const entities: any[] = structuredClone(initial);
  let columns = initialColumns;
  let nextId = 100;
  const tx = {
    $queryRaw: jest.fn().mockImplementation((strings) => Promise.resolve(strings.join('').includes('current_schema') ? [{ schema: 'public' }] : [])),
    $queryRawUnsafe: jest.fn().mockImplementation(() => Promise.resolve(columns)),
    dataDictionaryEntity: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(structuredClone(entities))),
      create: jest.fn().mockImplementation(({ data }) => { const row = { id: nextId++, fields: [], active: true, ...data }; entities.push(row); return Promise.resolve(row); }),
      update: jest.fn().mockImplementation(({ where, data }) => { const row = entities.find(e => e.id === where.id); Object.assign(row, data); return Promise.resolve(row); }),
      updateMany: jest.fn().mockImplementation(({ where, data }) => { entities.filter(e => where.id.in.includes(e.id)).forEach(e => Object.assign(e, data)); return Promise.resolve({ count: 1 }); }),
    },
    dataDictionaryField: {
      create: jest.fn().mockImplementation(({ data }) => { const row = { id: nextId++, ...data }; entities.find(e => e.id === data.entityId).fields.push(row); return Promise.resolve(row); }),
      update: jest.fn().mockImplementation(({ where, data }) => { const row = entities.flatMap(e => e.fields).find(f => f.id === where.id); Object.assign(row, data); return Promise.resolve(row); }),
      updateMany: jest.fn().mockImplementation(({ where, data }) => { entities.flatMap(e => e.fields).filter(f => where.id ? where.id.in.includes(f.id) : where.entityId.in.includes(f.entityId)).forEach(f => Object.assign(f, data)); return Promise.resolve({ count: 1 }); }),
    },
    dataDictionaryRelation: { count: jest.fn().mockResolvedValue(0) },
  };
  const prisma = { $transaction: jest.fn().mockImplementation(callback => callback(tx)) };
  const relations = { sync: jest.fn().mockResolvedValue(undefined) };
  return { service: new PrismaDictionarySyncService(prisma as never, relations as never), tx, entities, prisma, relations, setColumns: (value) => { columns = value; } };
}

describe('PrismaDictionarySyncService reconciliation', () => {
  beforeEach(() => { jest.spyOn(Logger.prototype, 'log').mockImplementation(); jest.spyOn(Logger.prototype, 'error').mockImplementation(); });
  afterEach(() => jest.restoreAllMocks());

  it('preserves IDs and all curated presentation settings with no redundant entity/field writes', async () => {
    const f = fixture();
    const before = structuredClone(f.entities);
    await f.service.reconcile(manifest());
    await f.service.reconcile(manifest());
    expect(f.entities).toEqual(before);
    for (const delegate of [f.tx.dataDictionaryEntity, f.tx.dataDictionaryField]) {
      expect(delegate.update).not.toHaveBeenCalled(); expect(delegate.create).not.toHaveBeenCalled();
    }
    expect(f.relations.sync).toHaveBeenCalledTimes(2);
  });

  it('makes annotated labels authoritative while preserving unannotated curation', async () => {
    const f = fixture();
    await f.service.reconcile(manifest([model({ metadata: { label: 'Lojas' }, fields: [{ ...model().fields[0], metadata: { description: 'Chave oficial' } }] })]));
    expect(f.entities[0]).toMatchObject({ id: 7, label: 'Lojas', description: 'Curado', active: false });
    expect(f.entities[0].fields[0]).toMatchObject({ id: 12, label: 'Meu identificador', description: 'Chave oficial', defaultFormat: '000', displayOrder: 99 });
  });

  it('adopts manually imported physical metadata without replacing IDs', async () => {
    const f = fixture([entity({ prismaModel: null, fields: [field({ prismaField: null })] })]);
    await f.service.reconcile(manifest());
    expect(f.entities[0]).toMatchObject({ id: 7, prismaModel: 'Store' });
    expect(f.entities[0].fields[0]).toMatchObject({ id: 12, prismaField: 'id' });
    expect(f.tx.dataDictionaryEntity.create).not.toHaveBeenCalled();
  });

  it('preserves stable IDs after physical table and column mappings change', async () => {
    const f = fixture([entity()], [column({ objectName: 'branches', columnName: 'branch_id' })]);
    await f.service.reconcile(manifest([model({ objectName: 'branches', fields: [{ ...model().fields[0], columnName: 'branch_id' }] })]));
    expect(f.entities[0]).toMatchObject({ id: 7, objectName: 'branches', isPresent: true });
    expect(f.entities[0].fields[0]).toMatchObject({ id: 12, columnName: 'branch_id', isPresent: true });
  });

  it('marks disappeared tables and fields unavailable and restores them on return', async () => {
    const f = fixture();
    f.setColumns([]);
    expect(await f.service.reconcile(manifest())).toMatchObject({ unavailableModels: 1, fields: 0 });
    expect(f.entities[0].isPresent).toBe(false);
    expect(f.entities[0].fields[0].isPresent).toBe(false);
    f.setColumns([column()]);
    await f.service.reconcile(manifest());
    expect(f.entities[0].isPresent).toBe(true);
    expect(f.entities[0].fields[0]).toMatchObject({ id: 12, isPresent: true, visible: false });
  });

  it('marks removed model fields unavailable but preserves unrelated manually imported entities', async () => {
    const f = fixture([entity({ fields: [field(), field({ id: 13, columnName: 'old', prismaField: 'old' })] }), entity({ id: 8, objectName: 'manual', prismaModel: null, fields: [] })]);
    await f.service.reconcile(manifest());
    expect(f.entities[0].fields[1].isPresent).toBe(false);
    expect(f.entities[1].isPresent).toBe(true);
  });

  it('forces credential fields hidden even when annotated sensitive false', async () => {
    const f = fixture([], [column({ objectName: 'User', columnName: 'password' })]);
    await f.service.reconcile(manifest([model({ name: 'User', objectName: 'User', fields: [{ name: 'password', columnName: 'password', type: 'String', isList: false, metadata: { sensitive: false } }] })]));
    expect(f.entities[0].fields[0]).toMatchObject({ sensitive: true, visible: false, searchable: false, filterable: false, sortable: false });
  });

  it('inherits model sensitivity while allowing explicit safe field opt-in', async () => {
    const f = fixture([], [column(), column({ columnName: 'public_code' })]);
    await f.service.reconcile(manifest([model({ metadata: { sensitive: true }, fields: [
      model().fields[0],
      { name: 'publicCode', columnName: 'public_code', type: 'Int', isList: false, metadata: { sensitive: false } },
    ] })]));
    expect(f.entities[0].fields[0]).toMatchObject({ sensitive: true, visible: false });
    expect(f.entities[0].fields[1]).toMatchObject({ sensitive: false, visible: true });
  });

  it.each(['DbScriptRun', 'CodeJobRun'])('hides previously imported %s logs without replacing IDs', async (name) => {
    const f = fixture([entity({ prismaModel: name, objectName: name, fields: [field({ columnName: 'log', prismaField: 'log', visible: true, searchable: true, filterable: true, sortable: true })] })], [column({ objectName: name, columnName: 'log', databaseType: 'text' })]);
    await f.service.reconcile(manifest([model({ name, objectName: name, fields: [{ name: 'log', columnName: 'log', type: 'String', isList: false, metadata: {} }] })]));
    expect(f.entities[0].fields[0]).toMatchObject({ id: 12, sensitive: true, visible: false, searchable: false, filterable: false, sortable: false });
  });

  it('coalesces overlapping sync requests and sanitizes failure before allowing retry', async () => {
    const f = fixture();
    let reject!: (error: Error) => void;
    const reconcile = jest.spyOn(f.service, 'reconcile').mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const first = f.service.synchronize();
    expect(f.service.synchronize()).toBe(first);
    expect(f.service.status().state).toBe('running');
    reject(new Error('secret connection details'));
    await expect(first).rejects.toThrow('Não foi possível sincronizar');
    expect(JSON.stringify(f.service.status())).not.toContain('secret');
    reconcile.mockResolvedValueOnce({ entities: 1, fields: 1, relations: 0, unavailableModels: 0 });
    await expect(f.service.synchronize()).resolves.toMatchObject({ state: 'success' });
    expect(reconcile).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid manifests before opening a transaction', async () => {
    const f = fixture();
    await expect(f.service.reconcile(manifest([]))).rejects.toThrow('Invalid dictionary manifest');
    expect(f.prisma.$transaction).not.toHaveBeenCalled();
  });
});
