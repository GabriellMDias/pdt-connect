function requireSuccess(results, { event, dependencyReviewEnabled } = {}) {
  const expected = ['validate', 'integration', 'node20-build'];
  if (event === 'pull_request' && dependencyReviewEnabled === 'true') expected.push('dependency-review');
  for (const key of expected) {
    if (results[key]?.result !== 'success') throw new Error(`Required CI capability ${key}: ${results[key]?.result ?? 'missing'}`);
  }
  if (!expected.includes('dependency-review') && !['success', 'skipped'].includes(results['dependency-review']?.result)) {
    throw new Error('Optional dependency review must conclude successfully or be explicitly skipped.');
  }
}
module.exports = { requireSuccess };
if (require.main === module) {
  try {
    requireSuccess(JSON.parse(process.env.PDT_CI_RESULTS ?? '{}'), { event: process.env.PDT_CI_EVENT, dependencyReviewEnabled: process.env.PDT_DEPENDENCY_REVIEW });
    console.log('All required validation capabilities succeeded.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
