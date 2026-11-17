const path = require('node:path');
const { build } = require('esbuild');
const { dashboardTestDocument } = require('../../src/features/dashboard-builder/browser-test-support.cjs');

function bundleComponentExamples({ minify = false, entryPoint = path.join(__dirname, '../components.fixture.tsx') } = {}) {
  return build({
    entryPoints: [entryPoint],
    bundle: true,
    write: false,
    minify,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    logLevel: 'warning',
    loader: { '.gif': 'dataurl', '.svg': 'text' },
    define: { 'process.env.NODE_ENV': minify ? '"production"' : '"test"', 'import.meta.env': '{}' },
    metafile: true,
  });
}

function componentExampleDocument() {
  return dashboardTestDocument('body{color:#171717}#root{height:auto;margin:0;padding:24px}');
}

module.exports = { bundleComponentExamples, componentExampleDocument };
