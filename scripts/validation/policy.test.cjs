const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const profiles = require('./profiles.cjs');
const { selectedProfiles, pnpmInvocation, validationEnvironment } = require('./run.cjs');
const { requireSuccess } = require('./gate.cjs');
const root = path.resolve(__dirname, '../..');

function results() {
  return { validate: { result: 'success' }, integration: { result: 'success' }, 'node20-build': { result: 'success' }, 'dependency-review': { result: 'skipped' } };
}

test('launcher supports JavaScript and native pnpm installations without shell interpolation', () => {
  const args = ['--filter', './apps/api', 'run', 'test'];
  assert.deepEqual(pnpmInvocation('C:/Program Files/pnpm/pnpm.exe', args), { command: 'C:/Program Files/pnpm/pnpm.exe', args });
  assert.deepEqual(pnpmInvocation('/opt/pnpm/bin/pnpm.cjs', args), { command: process.execPath, args: ['/opt/pnpm/bin/pnpm.cjs', ...args] });
});
test('compiler heap matches Docker while preserving explicit operator options', () => {
  assert.equal(validationEnvironment({}).NODE_OPTIONS, '--max-old-space-size=4096');
  assert.equal(validationEnvironment({ NODE_OPTIONS: '--trace-warnings' }).NODE_OPTIONS, '--trace-warnings --max-old-space-size=4096');
  assert.equal(validationEnvironment({ NODE_OPTIONS: '--max_old_space_size=2048 --trace-warnings' }).NODE_OPTIONS, '--max_old_space_size=2048 --trace-warnings');
});

test('required gate rejects failure, cancellation, skipped or missing primary capabilities', () => {
  requireSuccess(results());
  for (const capability of ['validate', 'integration', 'node20-build']) {
    for (const status of ['failure', 'cancelled', 'skipped', undefined]) {
      const state = results(); state[capability].result = status;
      assert.throws(() => requireSuccess(state), /Required CI capability/);
    }
  }
});
test('opt-in dependency review cannot silently skip or fail on pull requests', () => {
  const context = { event: 'pull_request', dependencyReviewEnabled: 'true' };
  assert.throws(() => requireSuccess(results(), context), /dependency-review/);
  const state = results(); state['dependency-review'].result = 'success'; requireSuccess(state, context);
  for (const status of ['failure', 'cancelled', undefined]) {
    const state = results(); state['dependency-review'].result = status;
    assert.throws(() => requireSuccess(state));
  }
});
test('default local validation covers CI profiles and keeps Node 20 compatibility explicit', () => {
  assert(!selectedProfiles([]).includes('node20-build'));
  assert(selectedProfiles([]).includes('integration'));
  assert.throws(() => selectedProfiles(['not-a-profile']), /Unknown/);
  const yaml = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  const matrix = yaml.match(/profile:\s*\[([^\]]+)\]/)[1].split(',').map((s) => s.trim()).sort();
  assert.deepEqual(matrix, Object.keys(profiles).filter((p) => !['integration', 'node20-build'].includes(p)).sort());
  for (const profile of Object.keys(profiles)) {
    assert(profiles[profile].length);
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts['validate:'+profile], 'node scripts/validation/run.cjs '+profile);
    for (const [, command] of profiles[profile]) {
      assert(!command.includes('--fix'));
      assert(!command.some((s) => /^(db:migrate:api|docker:up|backup:restore|mobile:build:apk|display:build:apk)$/.test(s)));
    }
  }
});
test('workflow actions are immutable, credentials are ephemeral and checks cannot be softened', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  const setup = fs.readFileSync(path.join(root, '.github/actions/setup/action.yml'), 'utf8');
  for (const yaml of [workflow, setup]) {
    for (const match of yaml.matchAll(/uses:\s*([^\s#]+)/g)) {
      assert(match[1].startsWith('./') || /@[a-f0-9]{40}$/.test(match[1]), match[1]);
    }
    assert(!/continue-on-error|pull_request_target|secrets\.|contents:\s*write|id-token:\s*write/.test(yaml));
  }
  const checkouts = [...workflow.matchAll(/uses: actions\/checkout@/g)].length;
  assert.equal([...workflow.matchAll(/persist-credentials: false/g)].length, checkouts);
  assert.match(workflow, /contents: read/);
  assert.match(setup, /pnpm install --frozen-lockfile/);
  assert.match(workflow, /if: \$\{\{ always\(\) \}\}/);
});

test('the default validation includes browser/API journeys, portal checks and artifact isolation', () => {
  const checks = selectedProfiles([]).flatMap(profile => profiles[profile]);
  for (const script of ['test:journey:dictionary', 'test:journey:daily-result', 'test:journey:fluxo-real', 'test:journey:cost-center-types', 'test:journey:permissions', 'test:journey:parameters']) {
    assert.ok(checks.some(([, command]) => command.includes(script)), script);
  }
  for (const script of ['test:documentation', 'test:documentation:build', 'test:cost-center-types']) {
    assert.ok(checks.some(([, command]) => command.includes('./apps/web') && command.includes(script)), script);
  }
});
