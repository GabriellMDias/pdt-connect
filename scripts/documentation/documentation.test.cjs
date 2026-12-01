const test = require('node:test');
const assert = require('node:assert/strict');
const { validateDatabase } = require('./generate.cjs');
const { slug, anchors, checkLinks } = require('./links.cjs');
const { collectComponents, collectApi } = require('./source.cjs');
const { loadSource } = require('./runtime.cjs');

function fixture() {
  return {
    catalog: { tables: [{ store: 'api', schema: 'public', name: 'Example', columns: [{ name: 'id', nullable: false }, { name: 'memo', nullable: true }] }], enums: [] },
    semantics: { tables: { 'api:public.Example': { owner: 'Example', description: 'Example domain', lifecycle: 'Kept by example', classification: 'INTERNAL', columns: {
      id: { description: 'Stable identity', classification: 'INTERNAL' },
      memo: { description: 'Optional note', classification: 'INTERNAL', nullMeaning: 'No note supplied' },
    } } }, enums: {} },
    datamodel: { models: [{ name: 'Example', fields: [{ name: 'id', kind: 'scalar' }, { name: 'memo', kind: 'scalar' }] }] },
  };
}
const validate = ({ catalog, semantics, datamodel }) => validateDatabase(catalog, semantics, datamodel);

test('rejects a new table without semantic ownership', () => {
  const f = fixture(); f.catalog.tables.push({ store: 'api', schema: 'public', name: 'Missing', columns: [] });
  assert.throws(() => validate(f), /Missing table metadata/);
});
test('rejects columns without meaning, classification or null semantics', () => {
  for (const property of ['description', 'classification', 'nullMeaning']) {
    const f = fixture(); delete f.semantics.tables['api:public.Example'].columns.memo[property];
    assert.throws(() => validate(f), /Incomplete column metadata/);
  }
  const f = fixture(); delete f.semantics.tables['api:public.Example'].columns.memo;
  assert.throws(() => validate(f), /Missing column metadata/);
});
test('rejects stale metadata and mismatched Prisma/migration columns', () => {
  const f = fixture(); f.semantics.tables['api:public.Example'].columns.old = { description: 'Removed' };
  assert.throws(() => validate(f), /Stale column metadata/);
  const g = fixture(); g.datamodel.models[0].fields.push({ name: 'notMigrated', kind: 'scalar' });
  assert.throws(() => validate(g), /Prisma\/migration column mismatch/);
});
test('rejects undocumented enum values', () => {
  const f = fixture(); f.catalog.enums.push({ name: 'State', value: 'NEW' });
  f.semantics.enums.State = { description: 'State', values: { OLD: 'Old state' } };
  assert.throws(() => validate(f), /Enum values mismatch/);
});
test('uses Prisma annotations as the canonical Store meaning', () => {
  const f = fixture(); f.semantics.tables['api:public.Example'].descriptionFromPrisma = true;
  f.datamodel.models[0].documentation = '@dictionary.description Meaning from schema';
  validate(f); assert.equal(f.semantics.tables['api:public.Example'].description, 'Meaning from schema');
});
test('refuses imports of real database providers from the source sandbox', () => {
  assert.throws(() => loadSource('apps/api/src/db/pg/pg.service.ts'), /Import not allowed/);
});
test('shared UI exports require documentation and removed exports fail validation', () => {
  assert.throws(() => collectComponents({}), /Component metadata missing/);
  const metadata = Object.assign({}, ...['web', 'mobile', 'pdt-display'].map((app) => require(`../../apps/${app}/components.docs.json`).components));
  const inventory = collectComponents(metadata);
  assert(inventory.some((c) => c.exports.includes('SidebarItem')));
  metadata['apps/web/src/components/InfoHint.tsx'].exports = ['RemovedName'];
  assert.throws(() => collectComponents(metadata), /Component exports changed/);
});
test('route inventory includes device and dictionary contracts without importing controllers', () => {
  const catalog = collectApi();
  assert(catalog.controllers.some((c) => c.name === 'DataDictionaryController' && c.routes.some((r) => r.method === 'GET')));
  assert(catalog.controllers.some((c) => c.name === 'MobileDeviceController'));
  const stream = catalog.controllers.find(c => c.name === 'NotificationsController').routes.find(r => r.handler === 'stream');
  assert.equal(stream.method, 'GET'); assert.equal(stream.path, '/api/notifications/stream');
  assert(stream.policy.some(policy => policy === "@Sse('stream')"));
  assert(catalog.dtos.some((d) => d.fields.some((f) => f.decorators.length)));
});
test('checks real navigation, ignores fenced examples, and retains GitHub anchor semantics', () => {
  assert.equal(slug('public.User'), 'publicuser');
  assert.equal(slug('main.sync_jobs'), 'mainsync_jobs');
  assert.equal(slug('Validação'), 'validação');
  assert.deepEqual([...anchors('# Title\n## Title\n```md\n## Not a heading\n```\n')], ['title', 'title-1']);
  assert.deepEqual(checkLinks(), []);
});
