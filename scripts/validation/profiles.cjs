// CI and local validation use these same repository-owned commands.
const app = (name, script, ...args) => ['--filter', `./apps/${name}`, 'run', script, ...args];
const webUnit = ['data-dictionary', 'mobile-devices', 'permissions', 'parameters', 'display-product-listings', 'display-themes', 'fluxo-real', 'report-builder', 'dashboards'];
module.exports = {
  foundation: [
    ['Documentation freshness', ['run', 'docs:check']],
    ['Documentation validators', ['run', 'docs:test']],
    ['Validation policy', ['exec', 'node', '--test', 'scripts/validation/policy.test.cjs']],
  ],
  api: [
    ['API build', ['run', 'build:api']],
    ['API lint (read-only)', ['--filter', './apps/api', 'exec', 'eslint', '{src,apps,libs,test}/**/*.ts']],
    ['API unit tests shard 1/2', ['run', 'test:api', '--runInBand', '--shard=1/2']],
    ['API unit tests shard 2/2', ['run', 'test:api', '--runInBand', '--shard=2/2']],
    ['Prisma dictionary generator', ['--filter', './apps/api', 'exec', 'node', '--test', 'prisma/data-dictionary-generator.test.cjs']],
  ],
  web: [
    ['Web lint', ['run', 'lint:web']],
    ['Web build', ['run', 'build:web']],
    ['Web component example types', app('web', 'test:components:types')],
    ...webUnit.map((name) => [`Web ${name}`, app('web', `test:${name}`)]),
  ],
  mobile: [
    ['Mobile typecheck', app('mobile', 'typecheck')],
    ['Mobile lint', app('mobile', 'lint')],
    ['Mobile tests', app('mobile', 'test')],
    ['Android build scripts', app('mobile', 'test:android-build')],
  ],
  display: [
    ['Display typecheck', app('pdt-display', 'typecheck')],
    ['Display tests', app('pdt-display', 'test')],
    ['Display content continuity on disk', ['run', 'test:display:continuity']],
    ['Display release scripts', app('pdt-display', 'test:android-release')],
  ],
  integration: [
    ['HTTP/OpenAPI contracts', ['run', 'test:contracts']],
    ['Mobile sync concurrency and recovery', ['run', 'test:mobile-sync:postgres']],
    ['Backup recovery on PostgreSQL 16', app('api', 'test:backup:integration')],
    ['Database upgrade from the published API baseline', ['run', 'test:database:upgrade']],
    ['PostgreSQL 16 schema parity', ['run', 'docs:postgres16']],
    ['Dictionary browser/API journey', ['run', 'test:journey:dictionary']],
    ['Daily result browser/API journey', ['run', 'test:journey:daily-result']],
    ['Fluxo Real browser/API journey', ['run', 'test:journey:fluxo-real']],
    ['Manual allocation notification recovery in the browser', ['run', 'test:journey:cost-center-types']],
    ['Permission changes and recovery in the browser', ['run', 'test:journey:permissions']],
    ['Parameter scope and recovery in the browser', ['run', 'test:journey:parameters']],
    ['Shared Web component examples', app('web', 'test:components:browser')],
    ['Manual allocation creation retries', app('web', 'test:cost-center-types')],
    ['Documentation portal browser journeys', app('web', 'test:documentation')],
    ['Documentation product build isolation', app('web', 'test:documentation:build')],
    ['Storage browser regression', app('web', 'test:storage')],
    ['Backup browser regression', app('web', 'test:backup')],
    ['Report Builder browser regression', app('web', 'test:report-builder:browser')],
  ],
  'node20-build': [
    ['API on deployment runtime', ['run', 'build:api']],
    ['Web on deployment runtime', ['run', 'build:web']],
  ],
};
