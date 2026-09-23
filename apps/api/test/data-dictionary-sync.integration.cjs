// Run from any cwd: node --test apps/api/test/data-dictionary-sync.integration.cjs
// Requires local PostgreSQL DATABASE_URL. All fixture DDL, data and sequences
// belong to a random schema created and rolled back in ONE transaction.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const apiRoot = resolve(__dirname, '..');
require('dotenv').config({ path: resolve(apiRoot, '.env'), quiet: true });
require('dotenv').config({ path: resolve(apiRoot, '../../.env'), quiet: true });
require('ts-node').register({ project: resolve(apiRoot, 'tsconfig.json'), transpileOnly: true });
require('tsconfig-paths').register({ baseUrl: apiRoot, paths: { 'src/*': ['src/*'] } });
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const { PrismaDictionarySyncService } = require('../src/data-dictionary/prisma-dictionary-sync.service');
const { DataDictionaryRelationsService } = require('../src/data-dictionary/data-dictionary-relations.service');
const { DataDictionaryService } = require('../src/data-dictionary/data-dictionary.service');
const { DataDictionaryIntrospectionService } = require('../src/data-dictionary/data-dictionary-introspection.service');
const { PostgresCatalogAdapter } = require('../src/report-data-sources/postgres-catalog.adapter');

test('real PrismaPg dictionary sync and PostgreSQL FK import preserve IDs and curation; all changes roll back', { timeout: 120000 }, async () => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is required for this explicit integration test');
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname), 'Only a local PostgreSQL fixture database is allowed');
  const schema = `dd_audit_${randomBytes(12).toString('hex')}`;
  assert.match(schema, /^dd_audit_[a-f0-9]{24}$/);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  let transactionClient;
  pool.on('acquire', client => { transactionClient = client; });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool, { schema, disposeExternalPool: true }) });
  const rollback = new Error('ROLLBACK_DICTIONARY_FIXTURE');
  let completed = false;
  let stage = 'fixture schema';
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
      await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema}"`);
      // The migration's permission seed also writes only into this fixture.
      await tx.$executeRawUnsafe('CREATE TABLE "Permission" ("code" TEXT PRIMARY KEY, "label" TEXT, "useStorePermission" BOOLEAN)');
      for (const migration of ['20260919120000_data_dictionary', '20260921220000_data_dictionary_sync']) {
        const sql = readFileSync(resolve(apiRoot, 'prisma/migrations', migration, 'migration.sql'), 'utf8');
        for (const statement of sql.split(';').map(value => value.trim()).filter(Boolean)) {
          await tx.$executeRawUnsafe(statement);
        }
      }
      await tx.$executeRawUnsafe('CREATE TABLE parent (tenant_id INTEGER NOT NULL, id INTEGER NOT NULL, title TEXT, PRIMARY KEY (tenant_id, id))');
      await tx.$executeRawUnsafe('CREATE TABLE child (id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL, parent_id INTEGER NOT NULL, title TEXT, password TEXT, CONSTRAINT child_parent_fk FOREIGN KEY (tenant_id, parent_id) REFERENCES parent (tenant_id, id))');
      // Services reuse this transaction; Prisma's actual SQL adapter and all
      // metadata delegates are untouched and address only the fixture schema.
      const scoped = new Proxy(tx, { get(target, property) {
        if (property === '$transaction') return async operation => typeof operation === 'function' ? operation(scoped) : Promise.all(operation);
        return target[property];
      } });
      const relations = new DataDictionaryRelationsService();
      const sync = new PrismaDictionarySyncService(scoped, relations);
      const scalar = (name, columnName = name, type = 'Int') => ({ name, columnName, type, isList: false, metadata: {} });
      const manifest = { version: 1, hash: 'real-postgres-fixture', models: [
        { name: 'FixtureParent', objectName: 'parent', schemaName: schema, metadata: { label: 'Pais', description: 'Entidade anotada' }, fields: [scalar('tenantId', 'tenant_id'), scalar('id'), scalar('title', 'title', 'String')], relations: [] },
        { name: 'FixtureChild', objectName: 'child', schemaName: schema, metadata: {}, fields: [scalar('id'), scalar('tenantId', 'tenant_id'), scalar('parentId', 'parent_id'), scalar('title', 'title', 'String'), scalar('password', 'password', 'String')], relations: [{ name: 'FixtureChildToParent', targetModel: 'FixtureParent', from: ['tenantId', 'parentId'], to: ['tenantId', 'id'], oneToOne: false }] },
      ] };
      const entities = () => tx.dataDictionaryEntity.findMany({ where: { source: 'PDT_CONNECT' }, include: { fields: true }, orderBy: { id: 'asc' } });
      const inferred = () => tx.dataDictionaryRelation.findMany({ where: { origin: 'PRISMA' }, orderBy: { id: 'asc' } });

      stage = 'initial sync with real composite relation';
      assert.deepEqual(await sync.reconcile(manifest), { entities: 2, fields: 8, relations: 1, unavailableModels: 0 });
      const initial = await entities();
      const parent = initial.find(value => value.prismaModel === 'FixtureParent');
      const child = initial.find(value => value.prismaModel === 'FixtureChild');
      assert.equal(parent.label, 'Pais');
      const password = child.fields.find(value => value.prismaField === 'password');
      assert.deepEqual([password.sensitive, password.visible, password.searchable, password.filterable, password.sortable], [true, false, false, false, false]);
      const title = child.fields.find(value => value.prismaField === 'title');
      const [relationship] = await inferred();
      assert.equal(relationship.fieldPairs.length, 2);
      await tx.dataDictionaryEntity.update({ where: { id: child.id }, data: { label: 'Filhos curados', active: false } });
      await tx.dataDictionaryField.update({ where: { id: title.id }, data: { label: 'Título curado', description: 'Preservar', displayOrder: 42, visible: false, defaultFormat: 'custom' } });
      await tx.dataDictionaryRelation.update({ where: { id: relationship.id }, data: { active: false } });
      stage = 'idempotence and curation';
      const before = await entities();
      await sync.reconcile(manifest);
      assert.deepEqual(await entities(), before);
      assert.equal((await inferred())[0].active, false);

      stage = 'table and field rename preserving IDs and relation curation';
      await tx.$executeRawUnsafe('ALTER TABLE child RENAME TO child_renamed');
      await tx.$executeRawUnsafe('ALTER TABLE child_renamed RENAME COLUMN parent_id TO parent_key');
      manifest.models[1].objectName = 'child_renamed';
      manifest.models[1].fields.find(value => value.name === 'parentId').columnName = 'parent_key';
      await sync.reconcile(manifest);
      const renamed = (await entities()).find(value => value.id === child.id);
      assert.equal(renamed.objectName, 'child_renamed');
      assert.equal(renamed.label, 'Filhos curados');
      assert.equal(renamed.fields.find(value => value.prismaField === 'parentId').id, child.fields.find(value => value.prismaField === 'parentId').id);
      assert.equal((await inferred()).length, 1);
      assert.equal((await inferred())[0].id, relationship.id);
      assert.equal((await inferred())[0].active, false);
      assert.equal((await inferred())[0].fieldPairs[1].sourceColumnName, 'parent_key');

      stage = 'disappearance and restoration';
      await tx.$executeRawUnsafe('ALTER TABLE child_renamed RENAME TO child_unavailable');
      await sync.reconcile(manifest);
      assert.equal((await entities()).find(value => value.id === child.id).isPresent, false);
      assert.equal((await inferred())[0].isPresent, false);
      await tx.$executeRawUnsafe('ALTER TABLE child_unavailable RENAME TO child_renamed');
      await sync.reconcile(manifest);
      assert.equal((await entities()).find(value => value.id === child.id).isPresent, true);
      assert.equal((await inferred())[0].id, relationship.id);
      assert.equal((await inferred())[0].active, false);

      // Use production catalog SQL in the same fixture transaction. Only its
      // outer read-only transaction wrapper is replaced to avoid nested rollback.
      class FixtureCatalog extends PostgresCatalogAdapter {
        source = 'VRMASTER';
        allowedSchemas = [schema];
        async readOnly(callback) { return callback(transactionClient); }
      }
      const catalog = new FixtureCatalog();
      const introspection = new DataDictionaryIntrospectionService({ get: () => catalog });
      const dictionary = new DataDictionaryService(scoped, introspection, relations);
      stage = 'real FK introspection, child-first import and deferred composite relation';
      const importedChild = await dictionary.importEntity({ source: 'VRMASTER', schemaName: schema, objectName: 'child_renamed', label: 'Filhos VR' });
      assert.equal(importedChild.sourceRelations.length, 0);
      const importedParent = await dictionary.importEntity({ source: 'VRMASTER', schemaName: schema, objectName: 'parent', label: 'Pais VR' });
      assert.equal(importedParent.targetRelations.length, 1);
      assert.equal(importedParent.targetRelations[0].fieldPairs.length, 2);
      assert.equal(importedParent.targetRelations[0].origin, 'POSTGRES');
      const importedRelation = importedParent.targetRelations[0];
      const importedTitle = importedChild.fields.find(value => value.columnName === 'title');
      await dictionary.updateField(importedTitle.id, { label: 'Título VR curado', displayOrder: 51 });
      await dictionary.updateRelation(importedRelation.id, { active: false });
      stage = 'refresh import after physical column and FK drift';
      await tx.$executeRawUnsafe('ALTER TABLE child_renamed ADD COLUMN extra TEXT');
      let refreshed = await dictionary.refreshEntity(importedChild.id);
      assert.equal(refreshed.fields.find(value => value.columnName === 'title').id, importedTitle.id);
      assert.equal(refreshed.fields.find(value => value.columnName === 'title').label, 'Título VR curado');
      assert.ok(refreshed.fields.some(value => value.columnName === 'extra' && value.isPresent));
      assert.equal(refreshed.sourceRelations[0].id, importedRelation.id);
      assert.equal(refreshed.sourceRelations[0].active, false);
      await tx.$executeRawUnsafe('ALTER TABLE child_renamed DROP CONSTRAINT child_parent_fk');
      refreshed = await dictionary.refreshEntity(importedChild.id);
      assert.equal(refreshed.sourceRelations[0].isPresent, false);
      await tx.$executeRawUnsafe('ALTER TABLE child_renamed ADD CONSTRAINT child_parent_fk FOREIGN KEY (tenant_id, parent_key) REFERENCES parent (tenant_id, id)');
      refreshed = await dictionary.refreshEntity(importedParent.id);
      assert.equal(refreshed.targetRelations[0].id, importedRelation.id);
      assert.equal(refreshed.targetRelations[0].isPresent, true);
      assert.equal(refreshed.targetRelations[0].active, false);
      completed = true;
      throw rollback;
    }, { timeout: 100000, maxWait: 10000 });
    assert.fail('Fixture transaction must never commit');
  } catch (error) {
    if (error !== rollback) {
      // Never dump driver connection objects or credentials from environment.
      throw new Error(`Dictionary integration failed during ${stage}: ${error.code || error.name}${error.name === 'AssertionError' ? `: ${error.message}` : ''}`);
    }
    assert.ok(completed);
  } finally {
    try {
      const remaining = await prisma.$queryRaw`SELECT count(*)::int AS count FROM pg_namespace WHERE nspname = ${schema}`;
      assert.equal(remaining[0].count, 0, 'Rollback must remove fixture schema, tables, enums and sequences');
    } finally {
      await prisma.$disconnect();
    }
  }
});
