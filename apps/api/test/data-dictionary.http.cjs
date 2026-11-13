const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createPostgresFixture, withEnvironment } = require('../../../scripts/testing/postgres.cjs');
const { createDictionaryApplication, fixtureEnvironment, seedCatalog } = require('./support/dictionary-application.cjs');
const { dictionaryOpenApi } = require('../scripts/data-dictionary-openapi.cjs');
const request = require('supertest');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

test('dictionary HTTP contract, real JWT/permissions, Prisma transactions and read-only catalog on disposable PostgreSQL 16', { timeout: 180000 }, async (t) => {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate();
    await seedCatalog(fixture);
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createDictionaryApplication();
      try {
        const http = request(system.app.getHttpServer());
        const specification = await dictionaryOpenApi();
        const ajv = new Ajv({ strict: false, allErrors: true });
        addFormats(ajv);
        ajv.addSchema({ ...specification, $id: 'pdt-dictionary' });
        const validateResponse = (method, route, response) => {
          const schema = specification.paths['/api/data-dictionary'+route][method].responses[response.status]?.content?.['application/json']?.schema;
          assert(schema, `Undocumented ${response.status} response for ${method} ${route}`);
          const validate = ajv.compile({ ...schema, components: specification.components });
          assert(validate(response.body), JSON.stringify(validate.errors));
        };
        const checked = async (method, route, actual, status, token, body) => {
          let operation = http[method]('/api/data-dictionary'+actual);
          if (token) operation = operation.auth(token, { type: 'bearer' });
          if (body !== undefined) operation = operation.send(body);
          const response = await operation.expect(status);
          validateResponse(method, route, response);
          return response.body;
        };
        const tokens = {};
        await t.test('authenticates real seeded users without administrator bypass', async () => {
          for (const role of ['writer', 'reader', 'denied']) {
            const login = await http.post('/api/auth/login').send({ email: system.users[role].email, password: system.password }).expect(201);
            assert.equal(typeof login.body.accessToken, 'string'); tokens[role] = login.body.accessToken;
          }
          await http.post('/api/auth/login').send({ email: system.users.writer.email, password: 'wrong-password' }).expect(401);
          await http.post('/api/auth/login').send({ email: system.users.inactive.email, password: system.password }).expect(401);
        });
        await t.test('enforces JWT and distinct read/maintain permissions before writes', async () => {
          await checked('get', '/entities', '/entities', 401);
          await checked('get', '/entities', '/entities', 401, 'invalid.jwt.value');
          await checked('get', '/entities', '/entities', 403, tokens.denied);
          await checked('post', '/entities/import', '/entities/import', 403, tokens.reader, {});
          await checked('post', '/sync/pdt-connect', '/sync/pdt-connect', 403, tokens.reader);
          const existing = await checked('get', '/entities', '/entities', 200, tokens.reader);
          assert.equal(existing.length, 76); // Real onApplicationBootstrap reconciled all owned models.
          assert.equal((await checked('get', '/sync/status', '/sync/status', 200, tokens.reader)).state, 'success');
          await system.prisma.user.update({ where: { id: system.users.denied.id }, data: { activeStatus: false } });
          await checked('get', '/entities', '/entities', 401, tokens.denied);
        });
        await t.test('validates DTOs, identifier boundaries and query conversion', async () => {
          await checked('get', '/introspection/schemas', '/introspection/schemas?source=INVALID', 400, tokens.writer);
          await checked('post', '/introspection/preview', '/introspection/preview', 400, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'child;DROP TABLE fixture.parent' });
          await checked('get', '/introspection/objects', '/introspection/objects?source=VRMASTER&schemaName=public', 400, tokens.writer);
          await checked('get', '/entities', '/entities?active=not-a-boolean', 400, tokens.writer);
          await checked('get', '/entities/{id}', '/entities/not-a-number', 400, tokens.writer);
          await checked('get', '/entities/{id}', '/entities/999999', 404, tokens.writer);
          assert.deepEqual(await checked('get', '/entities', '/entities?active=false', 200, tokens.reader), []);
        });
        let child, parent;
        await t.test('previews without persistence and imports real composite foreign keys', async () => {
          const before = await system.prisma.dataDictionaryEntity.count();
          assert.deepEqual(await checked('get', '/introspection/schemas', '/introspection/schemas?source=VRMASTER', 200, tokens.writer), ['fixture']);
          const objects = await checked('get', '/introspection/objects', '/introspection/objects?source=VRMASTER&schemaName=fixture', 200, tokens.writer);
          assert.deepEqual(objects.map((o) => o.objectName).sort(), ['child', 'parent']);
          const preview = await checked('post', '/introspection/preview', '/introspection/preview', 201, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'child' });
          assert.equal(preview.relations[0].fieldPairs.length, 2);
          assert(!JSON.stringify(preview).includes('synthetic-never-exposed'));
          assert.equal(await system.prisma.dataDictionaryEntity.count(), before);
          child = await checked('post', '/entities/import', '/entities/import', 201, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'child', label: 'Filhos sintéticos', injectedUnknown: 'stripped by real whitelist' });
          assert.equal(Object.hasOwn(child, 'injectedUnknown'), false);
          parent = await checked('post', '/entities/import', '/entities/import', 201, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'parent', label: 'Pais sintéticos' });
          assert.equal(parent.targetRelations[0].fieldPairs.length, 2);
          await checked('post', '/entities/import', '/entities/import', 409, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'parent', label: 'Duplicado' });
          const safe = child.fields.find((f) => f.columnName === 'password');
          assert.deepEqual([safe.sensitive, safe.visible, safe.searchable, safe.filterable, safe.sortable], [true, false, false, false, false]);
          await checked('patch', '/fields/{id}', `/fields/${safe.id}`, 400, tokens.writer, { visible: true });
          await checked('patch', '/entities/{id}', `/entities/${child.id}`, 403, tokens.reader, { label: 'Unauthorized change' });
        });
        await t.test('preserves IDs, curation and disabled relations across physical drift/retry', async () => {
          const title = child.fields.find((f) => f.columnName === 'title');
          const edited = await checked('patch', '/fields/{id}', `/fields/${title.id}`, 200, tokens.writer, { label: 'Título curado', displayOrder: 42 });
          assert.equal(edited.fields.find((f) => f.id === title.id).label, 'Título curado');
          const relation = parent.targetRelations[0];
          await checked('patch', '/relations/{id}', `/relations/${relation.id}`, 200, tokens.writer, { active: false });
          await fixture.client.query('ALTER TABLE fixture.child ADD COLUMN extra TEXT');
          let refreshed = await checked('post', '/entities/{id}/refresh', `/entities/${child.id}/refresh`, 201, tokens.writer);
          assert.equal(refreshed.fields.find((f) => f.columnName === 'title').id, title.id);
          assert.equal(refreshed.fields.find((f) => f.id === title.id).label, 'Título curado');
          assert(refreshed.fields.some((f) => f.columnName === 'extra' && f.isPresent));
          assert.equal(refreshed.sourceRelations[0].active, false);
          await fixture.client.query('ALTER TABLE fixture.child DROP CONSTRAINT fixture_parent_fk');
          refreshed = await checked('post', '/entities/{id}/refresh', `/entities/${child.id}/refresh`, 201, tokens.writer);
          assert.equal(refreshed.sourceRelations[0].isPresent, false);
          await fixture.client.query('ALTER TABLE fixture.child ADD CONSTRAINT fixture_parent_fk FOREIGN KEY(tenant_id,parent_id) REFERENCES fixture.parent(tenant_id,id)');
          refreshed = await checked('post', '/entities/{id}/refresh', `/entities/${child.id}/refresh`, 201, tokens.writer);
          assert.equal(refreshed.sourceRelations[0].id, relation.id);
          assert.equal(refreshed.sourceRelations[0].active, false);
          assert.equal(refreshed.sourceRelations[0].isPresent, true);
          const manual = await checked('post', '/relations', '/relations', 201, tokens.writer, {
            name: 'Manual title link', sourceEntityId: child.id, sourceFieldId: title.id,
            targetEntityId: parent.id, targetFieldId: parent.fields.find((f) => f.columnName === 'title').id, relationType: 'MANY_TO_ONE',
          });
          assert.equal(manual.origin, 'MANUAL');
          assert((await checked('get', '/relations', `/relations?entityId=${child.id}`, 200, tokens.reader)).some((r) => r.id === manual.id));
          await checked('get', '/entities/{id}', `/entities/${child.id}`, 200, tokens.reader);
          const status = await checked('post', '/sync/pdt-connect', '/sync/pdt-connect', 201, tokens.writer);
          assert.equal(status.state, 'success');
          const list = await checked('get', '/entities', '/entities?source=VRMASTER&search=Filhos', 200, tokens.reader);
          assert.equal(list[0].id, child.id);
        });
        await t.test('rolls back failed imports and refuses writes at the catalog database role', async () => {
          await fixture.client.query('CREATE TABLE fixture.invalid_import (id INTEGER PRIMARY KEY, reject_me TEXT)');
          await fixture.client.query('GRANT SELECT ON fixture.invalid_import TO pdt_catalog');
          const before = await system.prisma.dataDictionaryEntity.count();
          await checked('post', '/entities/import', '/entities/import', 400, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'invalid_import', label: 'Inválido', fields: [{ columnName: 'missing_column' }] });
          assert.equal(await system.prisma.dataDictionaryEntity.count(), before);
          // Force a database failure after the nested entity/field write starts, beyond DTO validation.
          await fixture.client.query(`ALTER TABLE "DataDictionaryField" ADD CONSTRAINT fixture_reject_field CHECK ("columnName" <> 'reject_me')`);
          const errorLog = console.error;
          try {
            console.error = () => {}; // Expected driver failure; do not print SQL/payloads.
            await checked('post', '/entities/import', '/entities/import', 500, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'invalid_import', label: 'SQL rollback' });
          } finally { console.error = errorLog; await fixture.client.query('ALTER TABLE "DataDictionaryField" DROP CONSTRAINT fixture_reject_field'); }
          assert.equal(await system.prisma.dataDictionaryEntity.count(), before, 'Nested write failure must not leave the entity behind');
          await checked('post', '/entities/import', '/entities/import', 201, tokens.writer, { source: 'VRMASTER', schemaName: 'fixture', objectName: 'invalid_import', label: 'Retry after SQL failure' });
          const { Client } = require('pg');
          const catalog = new Client({ connectionString: fixture.catalogUrl });
          await catalog.connect();
          try { await assert.rejects(catalog.query('DELETE FROM fixture.parent'), (e) => ['25006', '42501'].includes(e.code)); }
          finally { await catalog.end(); }
        });
      } finally { await system.close(); }
    });
  } finally { await fixture.close(); }
});
