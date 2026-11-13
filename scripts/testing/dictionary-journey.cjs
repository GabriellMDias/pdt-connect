const { createPostgresFixture, withEnvironment } = require('./postgres.cjs');
const { createDictionaryApplication, fixtureEnvironment, seedCatalog } = require('../../apps/api/test/support/dictionary-application.cjs');
const { runDictionaryJourney } = require('../../apps/web/test/data-dictionary-journey.cjs');

async function main() {
  const fixture = await createPostgresFixture();
  try {
    await fixture.migrate(); await seedCatalog(fixture);
    await withEnvironment(fixtureEnvironment(fixture), async () => {
      const system = await createDictionaryApplication();
      try { await runDictionaryJourney({ ...system, fixture }); }
      finally { await system.close(); }
    });
  } finally { await fixture.close(); }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
