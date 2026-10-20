const assert = require('node:assert/strict');
const { build } = require('esbuild');
const puppeteer = require('../../../../../../api/node_modules/puppeteer');

async function main() {
  const mocks = {
    Layout: "import React from 'react'; export default ({children}) => <main>{children}</main>;",
    PermissionGate: "import React from 'react'; export default ({children}) => <>{children}</>;",
    useAuth: "export const useAuth = () => ({token:'synthetic',permissions:[],userId:0});",
    api: `window.restores=[]; export const jobsApi = {
      storageUsage:async()=>({measuredAt:new Date().toISOString(),mode:'centralized',cacheSeconds:30,complete:true,domains:[{name:'sped',bytes:'1048576',files:2,available:true}],persistentFilesBytes:'1048576',databaseBytes:'2097152',temporaryBytes:'0',additionalFilesBytes:'0',localBackupArtifactsBytes:'0',totalOccupiedReferenceBytes:'3145728',backup:{referenceBytes:'3145728',compressedBytes:null,note:'O dump lógico e a compressão alteram o tamanho final.'}}),
      getGoogleDriveBackupConfig:async()=>({hasClientId:true,hasClientSecret:true,hasRefreshToken:true,hasFolderId:true,folderId:'folder',fullBackup:{ready:true,message:'Backup completo criptografado configurado.'},retentionCount:3}),
      getGoogleDriveFolderDetails:async()=>({id:'folder',name:'Backup',parents:[]}),
      listGoogleDriveBackupFiles:async()=>({items:[{id:'full-id',name:'full.pdtbackup',kind:'complete',verified:true,restoreMode:'offline'},{id:'legacy-id',name:'source_old.dump',kind:'database',verified:false,restoreMode:'database'}]}),
      restoreGoogleDriveBackup:async(dto)=>{window.restores.push(dto);return {fileName:'source_old.dump',database:'test',restoredAt:new Date().toISOString()};}
    };`,
  };
  const bundle = await build({
    stdin: { contents: "import React from 'react';import {createRoot} from 'react-dom/client';import Page from './BackupGoogleDrivePage';createRoot(document.getElementById('root')).render(<Page/>);", resolveDir: __dirname, loader: 'tsx' },
    bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', write: false, logLevel: 'warning',
    define: { 'process.env.NODE_ENV': '"development"' },
    plugins: [{ name: 'isolated-api-and-session', setup(builder) {
      builder.onResolve({ filter: /(?:\/)(Layout|PermissionGate|useAuth|jobs\/api)$/ }, (args) => ({ path: args.path.endsWith('jobs/api') ? 'api' : args.path.split('/').pop(), namespace: 'backup-test' }));
      builder.onLoad({ filter: /.*/, namespace: 'backup-test' }, (args) => ({ contents: mocks[args.path], loader: 'tsx', resolveDir: __dirname }));
    } }],
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', (request) => request.respond({ status: 200, contentType: 'text/html', body: '<html><body><div id="root"></div></body></html>' }));
    await page.goto('http://backup.test/');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForFunction(() => document.body.textContent.includes('Backup completo criptografado configurado.'));
    await page.waitForFunction(() => document.body.textContent.includes('Armazenamento centralizado'));
    const usage = await page.$eval('[aria-label="Espaço ocupado"]', (node) => node.textContent);
    assert.ok(usage.includes('1,00 MiB') && usage.includes('2,00 MiB') && usage.includes('3,00 MiB'));
    assert.ok(usage.includes('dump lógico') && usage.includes('tamanho final'));
    assert.ok(await page.evaluate(() => document.body.textContent.includes('últimas 3 gerações completas')));
    const click = async (text) => { const found = await page.evaluate((label) => { const button = [...document.querySelectorAll('button')].find((node) => node.textContent.trim() === label); button?.click(); return !!button; }, text); assert.ok(found, `Missing ${text}`); };
    await click('Ver backups');
    await page.waitForFunction(() => document.body.textContent.includes('full.pdtbackup'));
    assert.ok(await page.evaluate(() => document.body.textContent.includes('Banco apenas · dump antigo')));
    await page.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent.includes('full.pdtbackup')).click());
    await page.waitForSelector('a[href="https://drive.google.com/file/d/full-id/view"]');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent.trim() === 'Prosseguir para confirmacao').disabled), true);
    assert.deepEqual(await page.evaluate(() => window.restores), []);
    await page.evaluate(() => [...document.querySelectorAll('button')].find((node) => node.textContent.includes('source_old.dump')).click());
    await click('Prosseguir para confirmacao');
    await page.waitForFunction(() => document.querySelectorAll('[role="dialog"]').length === 2);
    await click('Confirmar restauracao');
    await page.waitForFunction(() => window.restores.length === 1);
    assert.deepEqual(await page.evaluate(() => window.restores), [{fileId:'legacy-id'}]);
    assert.deepEqual(errors, []);
    console.info('PASS Backup browser: full packages require offline recovery; legacy dumps retain confirmation; retention/readiness are visible.');
  } finally { await browser.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
