const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const fs = require('node:fs');
const puppeteer = require('puppeteer');
const xlsx = require('xlsx');
const { bundleComponentExamples, componentExampleDocument } = require('./components/browser-host.cjs');

async function click(page, name) {
  const button = await page.waitForSelector(`::-p-aria([name="${name}"][role="button"])`);
  await button.scrollIntoView();
  await page.waitForFunction((element) => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x+rect.width/2, rect.y+rect.height/2);
    return !element.disabled && (hit === element || element.contains(hit));
  }, {}, button);
  await button.click();
  await button.dispose();
}
async function output(page, label, expected) {
  await page.waitForFunction((label, expected) => document.querySelector(`output[aria-label="${label}"]`)?.textContent === expected, {}, label, expected);
}

test('living Web component examples use real React, MUI and PDT CSS without API or network', { timeout: 120000 }, async (t) => {
  const bundle = await bundleComponentExamples();
  // A new catalogued example must be registered deliberately in the test host, never eval'ed from metadata.
  const metadata = JSON.parse(fs.readFileSync(path.join(__dirname, '../components.docs.json'), 'utf8'));
  for (const entry of Object.values(metadata.components)) for (const example of entry.examples ?? []) {
    if (example.source) assert(Object.keys(bundle.metafile.inputs).some((file) => path.resolve(file) === path.resolve(__dirname, '../../..', example.source)), `Example missing from browser host: ${example.source}`);
  }
  const document = await componentExampleDocument();
  const browser = await puppeteer.launch({ headless: true });
  let page;
  const errors = [], requests = [];
  try {
    t.beforeEach(async () => {
      page = await browser.newPage();
      await page.bringToFront();
      await page.setViewport({ width: 1280, height: 1000 });
      page.setDefaultTimeout(15000);
      page.on('pageerror', (error) => errors.push(error.message));
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        if (/^(data:|about:)/.test(request.url())) return request.continue();
        requests.push(request.url()); return request.abort();
      });
      await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body>${document}</body></html>`);
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.waitForSelector('[data-pdt-component-examples]');
    });
    t.afterEach(async () => { await page?.close(); });

    await t.test('button submits once per enabled activation and blocks repeat clicks while pending', async () => {
      await click(page, 'Salvar exemplo'); await output(page, 'Envios confirmados', '1');
      await page.focus('[data-example="button"] button[type="submit"]');
      await page.keyboard.press('Enter'); await output(page, 'Envios confirmados', '2');
      await click(page, 'Simular envio');
      await page.waitForSelector('[data-example="button"] button[type="submit"]:disabled');
      await page.click('[data-example="button"] button[type="submit"]');
      await output(page, 'Envios confirmados', '2');
      await click(page, 'Liberar ação'); await click(page, 'Salvar exemplo');
      await output(page, 'Envios confirmados', '3');
    });

    await t.test('input exposes its supplied accessible name and preserves controlled text when disabled', async () => {
      const input = await page.waitForSelector('::-p-aria([name="Descrição sintética"][role="textbox"])');
      await output(page, 'Descrição recebida', 'Sem descrição');
      await input.type('Descrição de exemplo'); await output(page, 'Descrição recebida', 'Descrição de exemplo');
      await click(page, 'Alternar campo');
      assert.equal(await input.evaluate((element) => element.disabled), true);
      assert.equal(await input.evaluate((element) => element.value), 'Descrição de exemplo');
      await click(page, 'Alternar campo'); await input.type(' revisada');
      await output(page, 'Descrição recebida', 'Descrição de exemplo revisada');
    });

    await t.test('select emits numeric values and migrates URL keys without discarding unrelated parameters', async () => {
      await output(page, 'Tipo e seleção', 'number:2');
      const query = new URLSearchParams(await page.$eval('output[aria-label="Consulta local"]', (element) => element.textContent));
      assert.equal(query.get('exampleStore'), '2'); assert.equal(query.get('preserve'), 'yes'); assert.equal(query.has('oldStore'), false);
      const select = await page.waitForSelector('::-p-aria([name="Loja sintética"][role="combobox"])');
      await select.select('1'); await output(page, 'Tipo e seleção', 'number:1');
      await select.focus(); await page.keyboard.press('ArrowDown'); await output(page, 'Tipo e seleção', 'number:2');
      await page.keyboard.press('ArrowDown'); await output(page, 'Tipo e seleção', 'number:2');
      assert.equal(await page.$eval('select option[value="3"]', (option) => option.disabled), true);
      assert.equal(new URLSearchParams(await page.$eval('output[aria-label="Consulta local"]', (element) => element.textContent)).get('preserve'), 'yes');
    });

    await t.test('MultiSelect keeps controlled IDs, selects all enabled local options and preserves missing values', async () => {
      await output(page, 'Valores locais', 'number:1');
      await click(page, 'Seleção local sintética');
      const search = await page.waitForSelector('input[aria-label="Buscar Seleção local sintética"]');
      await search.type('Beta');
      await page.waitForFunction(() => document.querySelectorAll('[data-example="multiselect"] [role="option"]').length === 1);
      await (await page.waitForSelector('::-p-aria([name="Beta"][role="option"])')).click();
      await output(page, 'Valores locais', 'string:1,string:2');
      await click(page, 'Selecionar todas');
      await output(page, 'Valores locais', 'string:1,string:2,string:4');
      await click(page, 'Desmarcar todas'); await output(page, 'Valores locais', 'vazia');
      await search.click({ clickCount: 3 }); await page.keyboard.press('Backspace');
      const unavailable = await page.waitForSelector('::-p-aria([name="Indisponível"][role="option"])');
      assert.equal(await unavailable.evaluate(element => element.disabled), true);
      await unavailable.click(); await output(page, 'Valores locais', 'vazia');
      await (await page.waitForSelector('::-p-aria([name="Alfa"][role="option"])')).click();
      await output(page, 'Valores locais', 'string:1');
      await click(page, 'Limpar seleção'); await output(page, 'Valores locais', 'vazia');
      await search.type('zz_sem_opcoes');
      await page.waitForFunction(() => document.querySelector('[data-example="multiselect"] [role="listbox"]')?.textContent.includes('Sem opções'));
      await search.click({ clickCount: 3 }); await page.keyboard.press('Backspace');
      await (await page.waitForSelector('::-p-aria([name="Alfa"][role="option"])')).click();
      await click(page, 'Modo local');
      await page.waitForSelector('[data-example="multiselect"] button[aria-expanded="false"]');
      await click(page, 'Alternar opções vazias');
      await output(page, 'Valores locais', 'string:1');
      await page.waitForSelector('[data-example="multiselect"] button[aria-expanded="false"]');
      await click(page, 'Seleção local sintética');
      await page.waitForFunction(() => document.querySelector('[data-example="multiselect"] [role="listbox"]')?.textContent.includes('Sem opções'));
      await page.keyboard.press('Escape');
      await click(page, 'Alternar disponibilidade');
      const trigger = await page.waitForSelector('[data-example="multiselect"] button[aria-label="Seleção local sintética"]:disabled');
      await trigger.click();
      assert.equal(await trigger.evaluate(element => element.getAttribute('aria-expanded')), 'false');
      await output(page, 'Valores locais', 'string:1');
    });

    await t.test('MultiSelect keyboard distinguishes search input, enabled options and disabled rows', async () => {
      const trigger = await page.waitForSelector('button[aria-label="Seleção local sintética"]');
      await trigger.scrollIntoView(); await trigger.focus(); await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar Seleção local sintética');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'number:1');
      const focused = label => page.waitForFunction(label => document.activeElement?.getAttribute('role') === 'option' && document.activeElement.textContent === label, {}, label);
      await page.keyboard.press('ArrowDown'); await focused('Alfa');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'vazia');
      await page.keyboard.press('ArrowDown'); await focused('Beta');
      await page.keyboard.press('Space'); await output(page, 'Valores locais', 'string:2');
      await page.keyboard.press('ArrowDown'); await focused('Gama');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'string:2,string:4');
      await page.keyboard.press('ArrowUp'); await focused('Beta');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'string:4');
      await page.focus('input[aria-label="Buscar Seleção local sintética"]');
      await page.keyboard.type('Indisponível');
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar Seleção local sintética');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'string:4');
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-example="multiselect"] button[aria-expanded="false"]');
    });

    await t.test('MultiSelect activates the focused option after Tab even when the pointer hovers another row', async () => {
      const trigger = await page.waitForSelector('button[aria-label="Seleção local sintética"]');
      await trigger.scrollIntoView(); await trigger.focus(); await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar Seleção local sintética');
      await page.keyboard.press('Tab');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Alfa');
      await (await page.waitForSelector('::-p-aria([name="Beta"][role="option"])')).hover();
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'vazia');
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Beta');
      await page.keyboard.press('Space'); await output(page, 'Valores locais', 'string:2');
      await (await page.waitForSelector('::-p-aria([name="Gama"][role="option"])')).hover();
      await page.keyboard.press('Space'); await output(page, 'Valores locais', 'vazia');
    });

    await t.test('MultiSelect inline dismissal restores the trigger without overriding an outside click', async () => {
      const trigger = await page.waitForSelector('button[aria-label="Seleção local sintética"]');
      const focusedTrigger = () => page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Seleção local sintética');
      await trigger.scrollIntoView(); await trigger.focus(); await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar Seleção local sintética');
      await page.keyboard.type('a'); await page.keyboard.press('Escape'); await focusedTrigger();
      await page.waitForSelector('[data-example="multiselect"] [role="listbox"]', { hidden: true });
      await page.keyboard.press('Enter');
      const search = await page.waitForSelector('input[aria-label="Buscar Seleção local sintética"]');
      assert.equal(await search.evaluate(input => input.value), 'a');
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Alfa');
      await page.keyboard.press('Escape'); await focusedTrigger();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar Seleção local sintética');
      await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Limpar seleção');
      await page.keyboard.press('Escape'); await focusedTrigger();
      await page.keyboard.press('Enter');
      await page.waitForSelector('[data-example="multiselect"] [role="listbox"]');
      await click(page, 'Alternar opções vazias');
      await page.waitForSelector('[data-example="multiselect"] [role="listbox"]', { hidden: true });
      await page.waitForFunction(() => document.activeElement?.textContent === 'Alternar opções vazias');
      await output(page, 'Valores locais', 'number:1');
    });

    await t.test('MultiSelect native bulk actions accept Enter and Space without selecting the highlighted option', async () => {
      const trigger = await page.waitForSelector('button[aria-label="Seleção local sintética"]');
      await trigger.scrollIntoView(); await trigger.focus(); await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar Seleção local sintética');
      await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Selecionar todas');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'string:1,string:2,string:4');
      await page.keyboard.press('Space'); await output(page, 'Valores locais', 'vazia');
      await page.keyboard.press('Space'); await output(page, 'Valores locais', 'string:1,string:2,string:4');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'vazia');
    });

    await t.test('MultiSelect native clear action accepts Enter and Space with the whole selection', async () => {
      const trigger = await page.waitForSelector('button[aria-label="Seleção local sintética"]');
      await trigger.scrollIntoView(); await trigger.focus(); await page.keyboard.press('Enter');
      await click(page, 'Selecionar todas'); await output(page, 'Valores locais', 'string:1,string:2,string:4');
      await page.focus('input[aria-label="Buscar Seleção local sintética"]');
      await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Limpar seleção');
      await page.keyboard.press('Enter'); await output(page, 'Valores locais', 'vazia');
      await click(page, 'Selecionar todas'); await output(page, 'Valores locais', 'string:1,string:2,string:4');
      await page.focus('input[aria-label="Buscar Seleção local sintética"]');
      await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
      await page.keyboard.press('Space'); await output(page, 'Valores locais', 'vazia');
    });

    await t.test('MultiSelect remote pages preserve cached selection, virtualize rows and expose retry and limits', async () => {
      const popup = '.MuiPopover-root';
      const list = '[role="listbox"][aria-label="Seleção remota sintética"]';
      const close = async () => {
        await (await page.waitForSelector('input[aria-label="Buscar Seleção remota sintética"]')).click();
        await page.keyboard.press('Escape');
        await page.waitForSelector(popup, { hidden: true });
      };
      const scrollEnd = () => page.evaluate(async selector => {
        const node = document.querySelector(selector);
        node.scrollTop = node.scrollHeight;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, list);
      await click(page, 'Modo remoto'); await output(page, 'Valores remotos', 'number:9001');
      await click(page, 'Seleção remota sintética');
      await page.waitForSelector(popup + ' [role="status"]');
      assert.equal(await page.$eval(popup + ' button', element => element.disabled), true);
      await close(); await click(page, 'Concluir página sintética');
      await output(page, 'Opções carregadas', '120');
      await click(page, 'Seleção remota sintética');
      await page.waitForSelector(list + ' [role="option"]');
      const mounted = await page.$$eval(list + ' [role="option"]', elements => elements.length);
      assert.ok(mounted > 0 && mounted < 120);
      await click(page, 'Selecionar carregadas'); await output(page, 'Total selecionado', '121');
      await click(page, 'Desmarcar carregadas'); await output(page, 'Valores remotos', 'string:9001');
      await close(); await click(page, 'Alternar limite de opções');
      await click(page, 'Seleção remota sintética');
      await page.waitForFunction(() => document.querySelector('.MuiPopover-root')?.textContent.includes('Refine a busca'));
      assert.equal(await page.$('button::-p-text(Carregar mais)'), null);
      await scrollEnd(); await output(page, 'Consultas sintéticas', '1');
      await close(); await click(page, 'Alternar limite de opções');
      await click(page, 'Seleção remota sintética'); await scrollEnd();
      await output(page, 'Consultas sintéticas', '2'); await page.waitForSelector(popup + ' [role="status"]');
      await scrollEnd(); await output(page, 'Consultas sintéticas', '2');
      await close(); await click(page, 'Falhar página sintética');
      await click(page, 'Seleção remota sintética');
      await page.waitForSelector(popup + ' [role="alert"]');
      await output(page, 'Opções carregadas', '120');
      await click(page, 'Tentar novamente'); await output(page, 'Consultas sintéticas', '3');
      await page.waitForSelector(popup + ' [role="status"]');
      await close(); await click(page, 'Concluir página sintética');
      await output(page, 'Opções carregadas', '240');
      await click(page, 'Seleção remota sintética');
      assert.match(await page.$eval('button[aria-label="Seleção remota sintética"]', element => element.textContent), /9001 - Item preservado/);
      assert.equal(await page.$('button::-p-text(Carregar mais)'), null);
      await page.type('input[aria-label="Buscar Seleção remota sintética"]', 'zz_sem_opcoes');
      await output(page, 'Busca remota', 'zz_sem_opcoes');
      await close(); await click(page, 'Concluir página sintética');
      await output(page, 'Opções carregadas', '0');
      await click(page, 'Seleção remota sintética');
      await page.waitForFunction(() => document.querySelector('.MuiPopover-root [role="listbox"]')?.textContent.includes('Sem opções'));
      await output(page, 'Valores remotos', 'string:9001');
      await click(page, 'Limpar seleção'); await output(page, 'Valores remotos', 'vazia');
    });

    await t.test('MultiSelect single mode keeps numeric IDs and fits its portal at a narrow viewport', async () => {
      await page.setViewport({ width: 390, height: 844 });
      await click(page, 'Modo único'); await click(page, 'Seleção única sintética');
      const list = await page.waitForSelector('[role="listbox"][aria-label="Seleção única sintética"]');
      assert.equal(await list.evaluate(element => element.getAttribute('aria-multiselectable')), 'false');
      await page.waitForFunction(() => {
        const rect = document.querySelector('.MuiPopover-paper')?.getBoundingClientRect();
        return rect && rect.x >= 0 && rect.right <= innerWidth && rect.width <= innerWidth - 16;
      });
      await (await page.waitForSelector('::-p-aria([name="2 - Beta"][role="option"])')).click();
      await output(page, 'Valor único', 'number:2');
      await page.waitForSelector('button[aria-label="Seleção única sintética"][aria-expanded="false"]');
      await click(page, 'Seleção única sintética');
      await click(page, 'Limpar seleção'); await output(page, 'Valor único', 'vazia');
      await page.waitForSelector('button[aria-label="Seleção única sintética"][aria-expanded="true"]');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Seleção única sintética');
    });

    await t.test('ConfirmModal cancellation never confirms and only the direct backdrop dismisses', async () => {
      assert.equal(await page.$('[role="dialog"]'), null);
      await click(page, 'Abrir confirmação padrão');
      await output(page, 'Tentativas de confirmação', '0'); await output(page, 'Efeitos confirmados', '0');
      assert.ok(await page.$('button::-p-text(Confirmar)'));
      const message = await page.$eval('[role="dialog"] p', node => ({ text: node.textContent, whiteSpace: getComputedStyle(node).whiteSpace }));
      assert.deepEqual(message, { text: 'Texto <strong>literal</strong>.\nSegunda linha da confirmação.', whiteSpace: 'pre-line' });
      assert.equal(await page.$('[role="dialog"] strong'), null);
      await page.click('[role="dialog"] h2');
      assert.ok(await page.$('[role="dialog"]'));
      await click(page, 'Cancelar'); await output(page, 'Cancelamentos de confirmação', '1');
      await click(page, 'Abrir confirmação padrão'); await click(page, 'Fechar');
      await output(page, 'Cancelamentos de confirmação', '2');
      await click(page, 'Abrir confirmação padrão');
      await page.click('[role="dialog"]', { offset: { x: 3, y: 3 } });
      await output(page, 'Cancelamentos de confirmação', '3');
      await page.waitForSelector('[role="dialog"]', { hidden: true });
      await output(page, 'Tentativas de confirmação', '0'); await output(page, 'Efeitos confirmados', '0');
    });

    await t.test('ConfirmModal keyboard activation blocks pending interactions and leaves retry to the consumer', async () => {
      await click(page, 'Abrir confirmação padrão');
      const confirm = await page.waitForSelector('::-p-aria([name="Confirmar"][role="button"])');
      await confirm.focus(); await page.keyboard.press('Enter');
      await output(page, 'Tentativas de confirmação', '1');
      await page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] button')].every(button => button.disabled));
      for (const button of await page.$$('[role="dialog"] button')) await button.click();
      await page.keyboard.press('Enter');
      await page.click('[role="dialog"]', { offset: { x: 3, y: 3 } });
      await output(page, 'Tentativas de confirmação', '1'); await output(page, 'Efeitos confirmados', '0');
      await output(page, 'Cancelamentos de confirmação', '0'); assert.ok(await page.$('[role="dialog"]'));
      await click(page, 'Falhar confirmação sintética');
      await output(page, 'Resposta de confirmação', 'Falha sintética; confirme novamente para tentar outra vez.');
      await page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] button')].every(button => !button.disabled));
      await click(page, 'Confirmar'); await output(page, 'Tentativas de confirmação', '2');
      await click(page, 'Concluir confirmação sintética');
      await page.waitForSelector('[role="dialog"]', { hidden: true }); await output(page, 'Efeitos confirmados', '1');
    });

    await t.test('ConfirmModal keeps the destructive label disabled until the consumer completes the effect', async () => {
      await click(page, 'Abrir exclusão sintética'); await click(page, 'Excluir');
      const confirm = await page.waitForSelector('::-p-aria([name="Excluindo..."][role="button"])');
      assert.equal(await confirm.evaluate(button => button.disabled), true);
      await confirm.click(); await output(page, 'Tentativas de confirmação', '1');
      await click(page, 'Concluir confirmação sintética');
      await page.waitForSelector('[role="dialog"]', { hidden: true });
      await output(page, 'Efeitos confirmados', '1'); await output(page, 'Cancelamentos de confirmação', '0');
    });

    await t.test('notification details handle missing recipients and render plain text without changing read state', async () => {
      assert.equal(await page.$('[role="dialog"]'), null);
      await click(page, 'Abrir sem destinatário'); assert.equal(await page.$('[role="dialog"]'), null);
      await click(page, 'Ver aviso sintético');
      const dialog = await page.waitForSelector('[role="dialog"]');
      assert.equal(await dialog.$eval('h2', node => node.textContent), 'Aviso sintético <b>literal</b>');
      assert.equal(await dialog.$('b,strong'), null);
      assert.match(await dialog.evaluate(node => node.textContent), /Mensagem <strong>literal<\/strong>\.\nSegunda linha do aviso\./);
      assert.equal(await dialog.$eval('p.whitespace-pre-line', node => getComputedStyle(node).whiteSpace), 'pre-line');
      const displayedDate = await page.evaluate(() => new Date('2026-11-18T12:30:00.000Z').toLocaleString());
      assert.ok((await dialog.evaluate(node => node.textContent)).includes(displayedDate));
      assert.equal((await dialog.evaluate(node => node.textContent)).includes('synthetic-only'), false);
      await output(page, 'Leitura do aviso', 'Não lida'); await output(page, 'Fechamentos de detalhes', '0');
    });

    await t.test('notification details preserve invalid dates and close by the button keyboard or direct backdrop', async () => {
      await click(page, 'Ver aviso com data inválida');
      await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('data legada inválida'));
      await page.click('[role="dialog"] h2'); await output(page, 'Fechamentos de detalhes', '0');
      const close = await page.waitForSelector('button[aria-label="Fechar"]');
      await close.focus(); await page.keyboard.press('Space'); await output(page, 'Fechamentos de detalhes', '1');
      await page.waitForSelector('[role="dialog"]', { hidden: true });
      await click(page, 'Ver aviso sintético');
      await page.click('[role="dialog"]', { offset: { x: 3, y: 3 } });
      await output(page, 'Fechamentos de detalhes', '2'); await output(page, 'Leitura do aviso', 'Não lida');
    });

    await t.test('confirmation and notification examples fit a narrow viewport with PDT light and dark surfaces', async () => {
      await page.setViewport({ width: 390, height: 844 });
      const fits = async () => {
        await page.waitForFunction(() => {
          const rect = document.querySelector('[role="dialog"] > div')?.getBoundingClientRect();
          return rect && rect.x >= 15.5 && rect.right <= innerWidth - 15.5 && rect.y >= 0 && rect.bottom <= innerHeight;
        });
      };
      await click(page, 'Abrir confirmação padrão'); await fits(); await click(page, 'Cancelar');
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await click(page, 'Ver aviso sintético'); await fits();
      const target = path.resolve(__dirname, '../../../.temp/pdt-connect-local/living-modal-examples.png');
      fs.mkdirSync(path.dirname(target), { recursive: true }); await page.screenshot({ path: target });
      await click(page, 'Fechar'); await output(page, 'Fechamentos de detalhes', '1');
    });

    await t.test('dialog names itself, restores focus and respects busy/nested close restrictions', async () => {
      await click(page, 'Abrir área de exemplo');
      await page.waitForSelector('::-p-aria([name="Área sintética"][role="dialog"])');
      // MUI initially focuses its modal container, which encloses the dialog paper.
      await page.waitForFunction(() => document.querySelector('.MuiDialog-container')?.contains(document.activeElement));
      await page.keyboard.press('Tab');
      await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      await page.waitForFunction(() => document.activeElement?.textContent === 'Abrir área de exemplo');
      await click(page, 'Abrir área de exemplo'); await click(page, 'Iniciar envio');
      assert.equal(await page.$eval('[aria-label="Fechar Área sintética"]', (button) => button.disabled), true);
      await page.keyboard.press('Escape');
      await page.click('.MuiDialog-container', { offset: { x: 3, y: 3 } });
      assert(await page.$('[role="dialog"]'));
      await click(page, 'Concluir envio'); await click(page, 'Simular contexto aninhado');
      await page.keyboard.press('Escape');
      assert.equal(await page.$eval('[aria-label="Fechar Área sintética"]', (button) => button.disabled), true);
      await click(page, 'Encerrar contexto aninhado'); await click(page, 'Fechar Área sintética');
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
      await click(page, 'Abrir área de exemplo');
      await page.click('.MuiDialog-container', { offset: { x: 3, y: 3 } });
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    });

    await t.test('loader mounts only during loading and exposes a polite status with decorative image', async () => {
      assert.equal(await page.$('[data-example="loader"] [role="status"]'), null);
      await click(page, 'Iniciar carga');
      const status = await page.waitForSelector('[data-example="loader"] [role="status"]');
      assert.equal(await status.evaluate((element) => element.getAttribute('aria-live')), 'polite');
      assert.match(await status.evaluate((element) => element.textContent), /Consultando exemplo/);
      assert.equal(await status.$eval('img', (image) => image.alt), '');
      await click(page, 'Concluir carga');
      await page.waitForFunction(() => !document.querySelector('[data-example="loader"] [role="status"]'));
    });

    await t.test('table preserves empty/loading/failure states, local sorting and row callback', async () => {
      await page.waitForFunction(() => document.querySelector('[data-example="table"] tbody')?.textContent.includes('Nenhuma linha sintética'));
      await click(page, 'Carregar tabela');
      await page.waitForFunction(() => document.querySelector('[data-example="table"] tbody')?.textContent.includes('Carregando...'));
      await click(page, 'Simular falha');
      await page.waitForSelector('[data-example="table"] [role="alert"]');
      await click(page, 'Mostrar linhas');
      await page.waitForFunction(() => document.querySelectorAll('[data-example="table"] tbody tr').length === 2);
      await page.click('[data-example="table"] th');
      await page.waitForFunction(() => document.querySelector('[data-example="table"] tbody tr')?.textContent === 'Alfa');
      await page.click('[data-example="table"] tbody tr'); await output(page, 'Linha escolhida', 'Alfa');
      await click(page, 'Limpar linhas');
      await page.waitForFunction(() => document.querySelector('[data-example="table"] tbody')?.textContent.includes('Nenhuma linha sintética'));
    });

    await t.test('table exports sorted synthetic rows as a PDF in the browser', async () => {
      await click(page, 'Mostrar linhas');
      await page.waitForSelector('[data-example="table"] tbody tr');
      await page.click('[data-example="table"] th');
      await page.waitForFunction(() => document.querySelector('[data-example="table"] tbody tr')?.textContent === 'Alfa');
      await page.evaluate(() => {
        const createObjectURL = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => {
          if (blob.type === 'application/pdf') {
            blob.text().then((text) => { window.tablePdfText = text; });
          }
          return createObjectURL(blob);
        };
      });
      await click(page, 'Exportar PDF (.pdf)');
      const result = await page.waitForFunction(() => window.tablePdfText);
      const pdf = await result.jsonValue();
      await result.dispose();
      assert.match(pdf, /^%PDF-/);
      assert.match(pdf, /\(Alfa\) Tj[\s\S]*\(Beta\) Tj/);
    });

    await t.test('SimpleTable downloads an Excel workbook in the displayed order', async () => {
      await click(page, 'Mostrar linhas');
      await page.waitForFunction(() => document.querySelectorAll('[data-example="table"] tbody tr').length === 2);
      await page.click('[data-example="table"] th');
      await page.waitForFunction(() => document.querySelector('[data-example="table"] tbody tr')?.textContent === 'Alfa');
      await page.evaluate(() => {
        const createObjectURL = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => {
          if (blob.type === 'application/octet-stream' ||
              blob.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
            blob.arrayBuffer().then((bytes) => {
              window.tableXlsxBytes = Array.from(new Uint8Array(bytes));
            });
          }
          return createObjectURL(blob);
        };
      });
      await click(page, 'Exportar Excel (.xlsx)');
      const result = await page.waitForFunction(() => window.tableXlsxBytes);
      const bytes = Buffer.from(await result.jsonValue());
      await result.dispose();
      assert.equal(bytes.subarray(0, 4).toString('hex'), '504b0304');
      const workbook = xlsx.read(bytes, { type: 'buffer' });
      assert.deepEqual(workbook.SheetNames, ['Dados']);
      assert.deepEqual(xlsx.utils.sheet_to_json(workbook.Sheets.Dados, { header: 1 }), [
        ['Nome sintético'], ['Alfa'], ['Beta'],
      ]);
    });

    const grid = '[data-example="gridform"]';
    const readyGrid = async () => {
      await click(page, 'Concluir consulta sintética');
      await page.waitForFunction(selector => document.querySelectorAll(selector + ' tbody tr').length === 3, {}, grid);
    };
    const gridText = async text => page.waitForFunction((selector, text) =>
      document.querySelector(selector)?.textContent.includes(text), {}, grid, text);

    await t.test('GridForm exposes initial loading, a rejected callback and retry without losing its real empty state', async () => {
      const loading = await page.waitForSelector(grid + ' [role="status"]');
      assert.match(await loading.evaluate(element => element.textContent), /Carregando cadastro sintético/);
      await click(page, 'Falhar consulta sintética');
      await gridText('Consulta sintética recusada');
      assert.equal(await page.$(grid + ' table'), null);
      await click(page, 'Tentar novamente');
      await page.waitForFunction(selector => document.querySelectorAll(selector + ' tbody tr').length === 3, {}, grid);
      const search = await page.waitForSelector(grid + ' input[aria-label="Buscar"]');
      await search.type('zz_sem_cadastro');
      await output(page, 'Consulta solicitada', 'zz_sem_cadastro');
      await gridText('Nada por aqui');
      assert.equal(await page.$(grid + ' table'), null);
      await output(page, 'Efeitos do cadastro', '0');
    });

    await t.test('GridForm preserves a rejected form, blocks pending submit and passes the selected ID to update', async () => {
      await readyGrid();
      await click(page, 'Incluir');
      const input = await page.waitForSelector('::-p-aria([name="Descrição do cadastro sintético"][role="textbox"])');
      await input.type('Novo cadastro');
      await click(page, 'Salvar cadastro sintético');
      await page.waitForSelector(grid + ' button[type="submit"]:disabled');
      assert.equal(await input.evaluate(element => element.disabled), true);
      await page.click(grid + ' button[type="submit"]');
      await output(page, 'Tentativas do cadastro', '1');
      await click(page, 'Falhar gravação sintética');
      await gridText('Gravação sintética recusada');
      assert.equal(await input.evaluate(element => element.value), 'Novo cadastro');
      await output(page, 'Efeitos do cadastro', '0');
      await click(page, 'Salvar cadastro sintético');
      await output(page, 'Tentativas do cadastro', '2');
      await click(page, 'Concluir gravação sintética');
      await output(page, 'Efeitos do cadastro', '1');
      const created = await page.waitForSelector(grid + ' #row-4');
      assert.match(await created.evaluate(element => element.textContent), /Novo cadastro/);
      await created.click({ clickCount: 2 });
      const edit = await page.waitForSelector(grid + ' form input');
      assert.equal(await edit.evaluate(element => element.value), 'Novo cadastro');
      await edit.click({ clickCount: 3 });
      await edit.type('Cadastro revisado');
      await click(page, 'Salvar cadastro sintético');
      await click(page, 'Concluir gravação sintética');
      await output(page, 'Efeitos do cadastro', '2');
      await page.waitForFunction(selector => document.querySelector(selector + ' #row-4')?.textContent.includes('Cadastro revisado'), {}, grid);
      assert.equal(await page.$$eval(grid + ' tbody tr', rows => rows.length), 4);
      await output(page, 'Tentativas do cadastro', '3');
    });

    await t.test('GridForm deletion confirms, cancels, preserves callback failure and reloads after success', async () => {
      await readyGrid();
      await page.click(grid + ' #row-1');
      await click(page, 'Excluir');
      await page.waitForSelector('::-p-aria([name="Confirmar exclusão"][role="dialog"])');
      await click(page, 'Cancelar');
      await output(page, 'Tentativas do cadastro', '0');
      assert.ok(await page.$(grid + ' #row-1'));
      await click(page, 'Recusar próxima exclusão');
      await click(page, 'Excluir');
      const confirmation = await page.waitForSelector('[role="dialog"] button[title="Excluir"]');
      await confirmation.click();
      await gridText('Exclusão sintética recusada');
      assert.ok(await page.$(grid + ' #row-1'));
      await output(page, 'Efeitos do cadastro', '0');
      await click(page, 'Excluir');
      await page.click('[role="dialog"] button[title="Excluir"]');
      await page.waitForFunction(selector => !document.querySelector(selector + ' #row-1') &&
        document.querySelectorAll(selector + ' tbody tr').length === 2, {}, grid);
      await output(page, 'Efeitos do cadastro', '1');
      await output(page, 'Tentativas do cadastro', '2');
    });

    await t.test('GridForm confirmation names its decision, starts on cancel and contains keyboard focus', async () => {
      await readyGrid();
      await page.click(grid + ' #row-1');
      const origin = await page.waitForSelector(grid + ' button[title="Excluir"]');
      await click(page, 'Excluir');
      const dialog = await page.waitForSelector('::-p-aria([name="Confirmar exclusão"][role="dialog"])');
      assert.equal(await dialog.evaluate(element => element.getAttribute('aria-modal')), 'true');
      assert.match(await dialog.evaluate(element => document.getElementById(element.getAttribute('aria-describedby'))?.textContent), /Excluir registro 1/);
      const focused = title => page.waitForFunction(title => document.activeElement?.getAttribute('title') === title, {}, title);
      await focused('Cancelar');
      await page.keyboard.press('Enter');
      await page.waitForSelector('[role="dialog"]', { hidden: true });
      await page.waitForFunction(element => document.activeElement === element, {}, origin);
      await output(page, 'Tentativas do cadastro', '0');
      await click(page, 'Excluir'); await focused('Cancelar');
      await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
      await focused('Excluir');
      await page.keyboard.press('Tab'); await focused('Cancelar');
      await page.keyboard.press('Tab'); await focused('Excluir');
      await page.keyboard.press('Tab'); await focused('Cancelar');
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role="dialog"]', { hidden: true });
      await page.waitForFunction(element => document.activeElement === element, {}, origin);
      await output(page, 'Tentativas do cadastro', '0');
      await output(page, 'Efeitos do cadastro', '0');
      assert.ok(await page.$(grid + ' #row-1'));
    });

    await t.test('GridForm confirmation preserves PDT surfaces and backdrop cancellation at a narrow viewport', async () => {
      await readyGrid();
      await page.setViewport({ width: 390, height: 844 });
      await page.click(grid + ' #row-1'); await click(page, 'Excluir');
      await page.waitForSelector('::-p-aria([name="Confirmar exclusão"][role="dialog"])');
      await page.waitForFunction(() => {
        const rect = document.querySelector('[role="dialog"]')?.getBoundingClientRect();
        return rect && rect.x >= 15.5 && rect.right <= innerWidth - 15.5 && rect.bottom <= innerHeight;
      });
      const light = await page.$eval('[role="dialog"]', element => getComputedStyle(element).backgroundColor);
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForFunction(light => getComputedStyle(document.querySelector('[role="dialog"]')).backgroundColor !== light, {}, light);
      await page.click('.MuiDialog-container', { offset: { x: 3, y: 3 } });
      await page.waitForSelector('[role="dialog"]', { hidden: true });
      await output(page, 'Tentativas do cadastro', '0');
      await output(page, 'Efeitos do cadastro', '0');
      assert.ok(await page.$(grid + ' #row-1'));
    });

    await t.test('GridForm combines per-row and read-only gates with real search, sorting and keyboard submit', async () => {
      await readyGrid();
      await page.click(grid + ' #row-3', { clickCount: 2 });
      assert.equal(await page.$(grid + ' form'), null);
      assert.equal(await page.$eval(grid + ' button[title="Excluir"]', element => element.disabled), true);
      await page.click(grid + ' input[type="checkbox"]');
      assert.equal(await page.$eval(grid + ' button[title="Incluir"]', element => element.disabled), true);
      await page.click(grid + ' #row-1', { clickCount: 2 });
      assert.equal(await page.$(grid + ' form'), null);
      await output(page, 'Tentativas do cadastro', '0');
      await page.click(grid + ' input[type="checkbox"]');
      await page.click(grid + ' th button');
      assert.match(await page.$eval(grid + ' tbody tr', row => row.textContent), /Alfa sintético/);
      const search = await page.waitForSelector(grid + ' input[aria-label="Buscar"]');
      await search.type('Beta');
      await output(page, 'Consulta solicitada', 'Beta');
      assert.equal(await page.$$eval(grid + ' tbody tr', rows => rows.length), 1);
      await page.click(grid + ' #row-1', { clickCount: 2 });
      const edit = await page.waitForSelector(grid + ' form input');
      await edit.click({ clickCount: 3 });
      await edit.type('Beta por teclado');
      await page.keyboard.press('Enter');
      await output(page, 'Tentativas do cadastro', '1');
      await click(page, 'Concluir gravação sintética');
      await output(page, 'Efeitos do cadastro', '1');
      await gridText('Beta por teclado');
    });

    await t.test('GridForm keyboard separates focused and selected rows and opens the selected edit without submitting', async () => {
      await readyGrid();
      const table = await page.waitForSelector('::-p-aria([name="Cadastro sintético"][role="table"])');
      const helpId = await table.evaluate(element => element.getAttribute('aria-describedby'));
      assert.match(await page.$eval(grid + ' #row-1', row => document.getElementById(row.getAttribute('aria-describedby'))?.textContent), /Tab.*Espaço.*Enter/);
      assert.equal(await page.$eval(grid + ' #row-1', row => row.getAttribute('aria-describedby')), helpId);
      const focused = id => page.waitForFunction((selector, id) => document.activeElement === document.querySelector(selector + ' #row-' + id), {}, grid, id);
      await page.focus(grid + ' th button'); await page.keyboard.press('Tab'); await focused(1);
      assert.equal(await page.$$eval(grid + ' tbody tr[aria-selected="true"]', rows => rows.length), 0);
      const style = await page.$eval(grid + ' #row-1', row => ({ width: getComputedStyle(row).outlineWidth, style: getComputedStyle(row).outlineStyle }));
      assert.equal(style.width, '2px'); assert.equal(style.style, 'solid');
      await page.keyboard.press('Space');
      await page.waitForSelector(grid + ' #row-1[aria-selected="true"]');
      assert.equal(await page.$(grid + ' form'), null);
      await page.keyboard.press('Tab'); await focused(2);
      assert.equal(await page.$eval(grid + ' #row-1', row => row.getAttribute('aria-selected')), 'true');
      await page.keyboard.press('Space'); await page.waitForSelector(grid + ' #row-2[aria-selected="true"]');
      await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift'); await focused(1);
      await page.keyboard.press('Enter');
      const input = await page.waitForSelector(grid + ' form input');
      const formRegion = await page.waitForSelector('::-p-aria([name="Editar: 1"][role="region"])');
      await page.waitForFunction(element => document.activeElement === element, {}, formRegion);
      await page.keyboard.press('Tab');
      await page.waitForFunction(element => document.activeElement === element, {}, input);
      assert.equal(await input.evaluate(element => element.value), 'Beta sintético');
      await output(page, 'Tentativas do cadastro', '0'); await output(page, 'Efeitos do cadastro', '0');
      await click(page, 'Cancelar cadastro');
      await page.waitForFunction(() => document.activeElement === document.querySelector('section[aria-label="Grade: Cadastro sintético"]'));
      await page.keyboard.press('Tab');
      await page.waitForFunction(selector => document.activeElement === document.querySelector(selector + ' input[aria-label="Buscar"]'), {}, grid);
    });

    await t.test('GridForm keyboard selection respects protected rows and the current read-only gate', async () => {
      await readyGrid();
      const focused = id => page.waitForFunction((selector, id) => document.activeElement === document.querySelector(selector + ' #row-' + id), {}, grid, id);
      await page.focus(grid + ' th button');
      for (let index = 0; index < 3; index++) await page.keyboard.press('Tab');
      await focused(3); await page.keyboard.press('Enter');
      await page.waitForSelector(grid + ' #row-3[aria-selected="true"]');
      assert.equal(await page.$(grid + ' form'), null);
      assert.equal(await page.$eval(grid + ' button[title="Excluir"]', button => button.disabled), true);
      await page.click(grid + ' input[type="checkbox"]');
      await page.focus(grid + ' th button'); await page.keyboard.press('Tab'); await focused(1);
      await page.keyboard.down('Control'); await page.keyboard.press('Enter'); await page.keyboard.up('Control');
      assert.equal(await page.$eval(grid + ' #row-3', row => row.getAttribute('aria-selected')), 'true');
      await page.keyboard.press('Enter'); await page.waitForSelector(grid + ' #row-1[aria-selected="true"]');
      assert.equal(await page.$(grid + ' form'), null);
      await output(page, 'Tentativas do cadastro', '0'); await output(page, 'Efeitos do cadastro', '0');
    });

    await t.test('actual theme utilities and dialog geometry remain usable in a narrow viewport', async () => {
      const light = await page.$eval('[data-example="input"] input', (input) => getComputedStyle(input).backgroundColor);
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForFunction((previous) => getComputedStyle(document.querySelector('[data-example="input"] input')).backgroundColor !== previous, {}, light);
      const dark = await page.$eval('[data-example="input"] input', (input) => getComputedStyle(input).backgroundColor);
      assert.notEqual(light, dark);
      await page.setViewport({ width: 390, height: 844 });
      await click(page, 'Abrir área de exemplo');
      await page.waitForFunction(() => {
        const rect = document.querySelector('[role="dialog"]')?.getBoundingClientRect();
        return rect && rect.width <= innerWidth-16 && rect.x >= 0 && rect.right <= innerWidth;
      });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    });
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  } finally { await browser.close(); }
});

test('GridForm form focus follows user opening and preserves consumer focus', { timeout: 120000 }, async t => {
  const bundle = await bundleComponentExamples({ entryPoint: path.join(__dirname, 'components/grid-form-focus.fixture.tsx') });
  const document = await componentExampleDocument();
  const browser = await puppeteer.launch({ headless: true });
  let page;
  const errors = [], requests = [];
  const focused = selector => page.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, selector);
  try {
    t.beforeEach(async () => {
      page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 1000 });
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => errors.push(error.message));
      await page.setRequestInterception(true);
      page.on('request', request => {
        if (/^(data:|about:)/.test(request.url())) return request.continue();
        requests.push(request.url()); return request.abort();
      });
      await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body>${document}</body></html>`);
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.waitForSelector('#row-1');
    });
    t.afterEach(async () => { await page?.close(); });

    await t.test('opening create or edit focuses the named form region and Tab reaches the first field', async () => {
      await click(page, 'Incluir');
      const create = await page.waitForSelector('::-p-aria([name="Novo registro"][role="region"])');
      await page.waitForFunction(element => document.activeElement === element, {}, create);
      await page.keyboard.press('Tab'); await focused('input[aria-label="Descrição de foco"]');
      await page.keyboard.type('Texto sem envio'); await output(page, 'Mutações da fixture', '0');
      await click(page, 'Cancelar foco sintético'); await page.waitForSelector('#row-1');
      await page.focus('#row-1'); await page.keyboard.press('Enter');
      const edit = await page.waitForSelector('::-p-aria([name="Editar: 1"][role="region"])');
      await page.waitForFunction(element => document.activeElement === element, {}, edit);
      await page.keyboard.press('Tab'); await focused('input[aria-label="Descrição de foco"]');
      assert.equal(await page.$eval('input[aria-label="Descrição de foco"]', input => input.value), 'Registro sintético');
      await output(page, 'Focos na região', '2'); await output(page, 'Mutações da fixture', '0');
    });

    await t.test('consumer autofocus and an explicitly chosen outside control keep priority', async () => {
      await (await page.waitForSelector('select[aria-label="Foco do consumidor"]')).select('field');
      await click(page, 'Incluir'); await focused('input[aria-label="Descrição de foco"]');
      await output(page, 'Focos na região', '0');
      await click(page, 'Cancelar foco sintético'); await page.waitForSelector('#row-1');
      await (await page.waitForSelector('select[aria-label="Foco do consumidor"]')).select('outside');
      await click(page, 'Incluir'); await focused('input[aria-label="Controle externo"]');
      await output(page, 'Focos na região', '0'); await output(page, 'Mutações da fixture', '0');
    });

    await t.test('mounting directly in form mode preserves the focus outside the new GridForm', async () => {
      await click(page, 'Montar formulário inicial');
      await page.waitForSelector('input[aria-label="Descrição de foco"]');
      await page.waitForSelector('::-p-aria([name="Novo registro"][role="region"])');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Montar formulário inicial');
      await output(page, 'Focos na região', '0'); await output(page, 'Mutações da fixture', '0');
    });
    const gridRegion = 'section[aria-label="Grade: Foco sintético"]';
    const formInput = 'input[aria-label="Descrição de foco"]';
    const outsideInput = 'input[aria-label="Controle externo"]';
    await t.test('cancel returns focus to the named grid while an explicit consumer destination takes priority', async () => {
      await click(page, 'Incluir'); await page.waitForSelector(formInput);
      await click(page, 'Cancelar foco sintético'); await focused(gridRegion);
      await page.keyboard.press('Tab'); await focused('input[aria-label="Buscar"]');
      await page.focus('#row-1'); await page.keyboard.press('Enter');
      await page.waitForSelector(formInput); await click(page, 'Cancelar foco sintético'); await focused(gridRegion);
      await (await page.waitForSelector('::-p-aria([name="Foco externo ao cancelar"][role="checkbox"])')).click();
      await click(page, 'Incluir'); await page.waitForSelector(formInput);
      await click(page, 'Cancelar foco sintético'); await focused(outsideInput);
      await (await page.waitForSelector('::-p-aria([name="Foco externo ao cancelar"][role="checkbox"])')).click();
      await click(page, 'Montar formulário inicial');
      await page.waitForSelector(formInput); await click(page, 'Cancelar foco sintético'); await focused(gridRegion);
      await output(page, 'Mutações da fixture', '0'); await output(page, 'Tentativas da fixture', '0');
    });
    await t.test('create and edit return focus only after write and reload, while a rejected write preserves the form', async () => {
      await click(page, 'Incluir'); await page.waitForSelector(formInput);
      await page.type(formInput, 'Texto preservado');
      await click(page, 'Salvar foco sintético'); await output(page, 'Fase da fixture', 'gravando');
      assert.ok(await page.$(formInput + ':disabled')); assert.equal(await page.$(gridRegion), null);
      await page.evaluate(() => window.gridFocusFixture.completeWrite());
      await output(page, 'Fase da fixture', 'recarregando');
      assert.ok(await page.$(formInput)); assert.equal(await page.$(gridRegion), null);
      await page.evaluate(() => window.gridFocusFixture.completeReload()); await focused(gridRegion);
      await output(page, 'Mutações da fixture', '1');
      await page.focus('#row-1'); await page.keyboard.press('Enter'); await page.waitForSelector(formInput);
      await click(page, 'Salvar foco sintético'); await output(page, 'Fase da fixture', 'gravando');
      await page.evaluate(() => window.gridFocusFixture.failWrite());
      await page.waitForSelector(formInput + ':enabled');
      await page.waitForFunction(() => document.body.textContent.includes('Gravação de foco recusada'));
      assert.equal(await page.$eval(formInput, input => input.value), 'Registro sintético');
      assert.equal(await page.$(gridRegion), null); await output(page, 'Mutações da fixture', '1');
      await click(page, 'Salvar foco sintético'); await output(page, 'Fase da fixture', 'gravando');
      await page.evaluate(() => window.gridFocusFixture.completeWrite()); await output(page, 'Fase da fixture', 'recarregando');
      await page.evaluate(() => window.gridFocusFixture.completeReload()); await focused(gridRegion);
      await output(page, 'Mutações da fixture', '2'); await output(page, 'Tentativas da fixture', '3');
    });
    await t.test('focus moved outside during write or reload remains with that control after returning to the grid', async () => {
      for (const phase of ['gravando', 'recarregando']) {
        await click(page, 'Incluir'); await page.waitForSelector(formInput);
        await click(page, 'Salvar foco sintético'); await output(page, 'Fase da fixture', 'gravando');
        if (phase === 'gravando') await page.click(outsideInput);
        await page.evaluate(() => window.gridFocusFixture.completeWrite()); await output(page, 'Fase da fixture', 'recarregando');
        if (phase === 'recarregando') await page.click(outsideInput);
        await page.evaluate(() => window.gridFocusFixture.completeReload());
        await page.waitForSelector('#row-1'); await focused(outsideInput);
        await page.keyboard.type('Continua aqui'); await focused(outsideInput);
      }
      await output(page, 'Mutações da fixture', '2'); await output(page, 'Tentativas da fixture', '2');
    });
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  } finally { await browser.close(); }
});

test('GridForm keyboard fixture preserves cell controls and rendered row order', { timeout: 120000 }, async t => {
  const bundle = await bundleComponentExamples({ entryPoint: path.join(__dirname, 'components/grid-form-keyboard.fixture.tsx') });
  const document = await componentExampleDocument();
  const browser = await puppeteer.launch({ headless: true });
  let page;
  const errors = [], requests = [];
  const focused = id => page.waitForFunction(id => document.activeElement === document.querySelector('#row-' + id), {}, id);
  const enterRows = async id => { await page.focus('thead button:not(:disabled)'); await page.keyboard.press('Tab'); await focused(id); };
  try {
    t.beforeEach(async () => {
      page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 1000 });
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => errors.push(error.message));
      await page.setRequestInterception(true);
      page.on('request', request => {
        if (/^(data:|about:)/.test(request.url())) return request.continue();
        requests.push(request.url()); return request.abort();
      });
      await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body>${document}</body></html>`);
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.waitForSelector('#row-1');
    });
    t.afterEach(async () => { await page?.close(); });

    await t.test('native button and input events inside a row keep their own keyboard behavior', async () => {
      await enterRows(1);
      await page.keyboard.press('Tab');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Detalhe sintético 1');
      await page.keyboard.press('Enter'); await output(page, 'Ações da célula', '1');
      await page.keyboard.press('Space'); await output(page, 'Ações da célula', '2');
      await page.keyboard.press('Tab');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Nota sintética 1');
      await page.keyboard.type('nota'); await page.keyboard.press('Space'); await page.keyboard.press('Enter');
      assert.equal(await page.$eval('input[aria-label="Nota sintética 1"]', input => input.value), 'nota ');
      assert.equal(await page.$eval('main', element => element.textContent.includes('Registro em edição:')), false);
      await output(page, 'Última edição fechada', 'nenhuma');
      await output(page, 'Ações da célula', '2');
    });

    await t.test('tab visits only the current page and activation follows current sorting and filtering', async () => {
      assert.equal(await page.$$eval('tbody tr[tabindex="0"]', rows => rows.length), 20);
      await click(page, 'Próxima'); await page.waitForSelector('#row-21');
      assert.equal(await page.$$eval('tbody tr[tabindex="0"]', rows => rows.length), 3);
      assert.equal(await page.$('#row-1'), null);
      await enterRows(21); await page.keyboard.press('Space'); await page.waitForSelector('#row-21[aria-selected="true"]');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.body.textContent.includes('Registro em edição: 21'));
      await click(page, 'Fechar edição sintética'); await output(page, 'Última edição fechada', '21');
      await page.waitForSelector('#row-21');
      await page.click('thead button:not(:disabled)'); await page.click('thead button:not(:disabled)');
      await page.waitForFunction(() => document.querySelector('tbody tr')?.id === 'row-23');
      await enterRows(23); await page.keyboard.press('Space'); await page.waitForSelector('#row-23[aria-selected="true"]');
      await (await page.waitForSelector('input[aria-label="Buscar"]')).type('Item 007');
      await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1 && !!document.querySelector('#row-7'));
      await enterRows(7); await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.body.textContent.includes('Registro em edição: 7'));
      await output(page, 'Ações da célula', '0');
    });
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  } finally { await browser.close(); }
});

test('MultiSelect availability follows current props without resetting controlled state', { timeout: 120000 }, async t => {
  const bundle = await bundleComponentExamples({ entryPoint: path.join(__dirname, 'components/multi-select-state.fixture.tsx') });
  const document = await componentExampleDocument();
  const browser = await puppeteer.launch({ headless: true });
  let page;
  const errors = [], requests = [];
  const trigger = 'button[aria-label="Seleção controlada sintética"]';
  const search = 'input[aria-label="Buscar Seleção controlada sintética"]';
  const list = '[role="listbox"][aria-label="Seleção controlada sintética"]';
  const disable = async () => {
    await page.evaluate(() => window.multiSelectStateFixture.setDisabled(true));
    await page.waitForSelector(trigger + ':disabled[aria-expanded="false"]');
    await page.waitForSelector(list, { hidden: true });
    await page.waitForSelector('.MuiPopover-root', { hidden: true });
  };
  const enable = async () => {
    await page.evaluate(() => window.multiSelectStateFixture.setDisabled(false));
    await page.waitForSelector(trigger + ':enabled[aria-expanded="false"]');
    assert.equal(await page.$(list), null);
  };
  try {
    t.beforeEach(async () => {
      page = await browser.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => errors.push(error.message));
      await page.setRequestInterception(true);
      page.on('request', request => {
        if (/^(data:|about:)/.test(request.url())) return request.continue();
        requests.push(request.url()); return request.abort();
      });
      await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body>${document}</body></html>`);
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await output(page, 'Transições do menu', 'fechado');
    });
    t.afterEach(async () => { await page?.close(); });

    await t.test('disabling an open inline menu preserves selection and local search until an explicit reopening', async () => {
      await click(page, 'Seleção controlada sintética');
      await (await page.waitForSelector(search)).type('Item sintético 00');
      await (await page.waitForSelector('::-p-aria([name="Item sintético 001"][role="option"])')).click();
      await output(page, 'Valores controlados', 'string:9001,string:1001');
      await page.focus(search);
      await disable();
      await output(page, 'Transições do menu', 'fechado,aberto,fechado');
      await page.click(trigger); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Space');
      await output(page, 'Mudanças de seleção', '1');
      await output(page, 'Valores controlados', 'string:9001,string:1001');
      await enable();
      await output(page, 'Transições do menu', 'fechado,aberto,fechado');
      await (await page.$(trigger)).focus(); await page.keyboard.press('Enter');
      await page.waitForSelector(list + ' [role="option"]');
      assert.equal(await page.$eval(search, input => input.value), 'Item sintético 00');
      await (await page.waitForSelector('::-p-aria([name="Item sintético 002"][role="option"])')).click();
      await output(page, 'Valores controlados', 'string:9001,string:1001,string:1002');
      await output(page, 'Mudanças de seleção', '2');
      await output(page, 'Consultas controladas', '0');
    });

    await t.test('a portal closes during a pending page and accepts its result without reopening or clearing values', async () => {
      await page.evaluate(() => { window.multiSelectStateFixture.setPortal(true); window.multiSelectStateFixture.setRemote(true); });
      await click(page, 'Seleção controlada sintética');
      await page.waitForSelector('.MuiPopover-root ' + list + ' [role="option"]');
      await (await page.waitForSelector('::-p-aria([name="Item sintético 001"][role="option"])')).click();
      await output(page, 'Valores controlados', 'string:9001,string:1001');
      await (await page.waitForSelector(search)).type('Item');
      await output(page, 'Buscas controladas', '4');
      await click(page, 'Carregar mais'); await output(page, 'Consultas controladas', '1');
      await page.waitForSelector('.MuiPopover-root [role="status"]');
      await page.focus(search); await disable();
      await page.evaluate(() => window.multiSelectStateFixture.completeLoad());
      await output(page, 'Opções controladas', '240');
      await output(page, 'Transições do menu', 'fechado,aberto,fechado');
      await output(page, 'Valores controlados', 'string:9001,string:1001');
      await output(page, 'Consultas controladas', '1');
      await output(page, 'Buscas controladas', '4');
      await enable(); await click(page, 'Seleção controlada sintética');
      await page.waitForSelector(list + ' [role="option"]');
      assert.equal(await page.$eval(search, input => input.value), 'Item');
      assert.ok(await page.$$eval(list + ' [role="option"]', rows => rows.length > 0 && rows.length < 240));
      await output(page, 'Transições do menu', 'fechado,aberto,fechado,aberto');
      await output(page, 'Consultas controladas', '1');
      await click(page, 'Limpar seleção'); await output(page, 'Valores controlados', 'vazia');
      await output(page, 'Mudanças de seleção', '2');
    });

    await t.test('an error arriving while disabled remains available for explicit retry after reopening', async () => {
      await page.evaluate(() => { window.multiSelectStateFixture.setPortal(true); window.multiSelectStateFixture.setRemote(true); });
      await click(page, 'Seleção controlada sintética');
      await click(page, 'Carregar mais'); await output(page, 'Consultas controladas', '1');
      await disable();
      await page.evaluate(() => window.multiSelectStateFixture.failLoad());
      await output(page, 'Consultas controladas', '1');
      await output(page, 'Valores controlados', 'number:9001');
      await output(page, 'Mudanças de seleção', '0');
      await enable(); await click(page, 'Seleção controlada sintética');
      await page.waitForSelector('.MuiPopover-root [role="alert"]');
      await output(page, 'Consultas controladas', '1');
      await click(page, 'Tentar novamente'); await output(page, 'Consultas controladas', '2');
      await page.evaluate(() => window.multiSelectStateFixture.completeLoad());
      await page.waitForSelector(list + ' [role="option"]');
      assert.equal(await page.$('.MuiPopover-root [role="alert"]'), null);
      await output(page, 'Mudanças de seleção', '0');
      await output(page, 'Valores controlados', 'number:9001');
    });
    for (const portal of [false, true]) {
      await t.test(`remote menu actions preserve selection through keyboard load and retry (${portal ? 'portal' : 'inline'})`, async () => {
        await page.evaluate(portal => { window.multiSelectStateFixture.setPortal(portal); window.multiSelectStateFixture.setRemote(true); }, portal);
        await (await page.waitForSelector(trigger)).focus(); await page.keyboard.press('Enter');
        await page.waitForSelector(search);
        await page.keyboard.press('ArrowDown');
        await (await page.waitForSelector('button::-p-text(Carregar mais)')).focus();
        await page.keyboard.press(portal ? 'Space' : 'Enter');
        await output(page, 'Consultas controladas', '1');
        await output(page, 'Mudanças de seleção', '0'); await output(page, 'Valores controlados', 'number:9001');
        await page.waitForSelector('[role="status"]');
        await page.evaluate(() => window.multiSelectStateFixture.failLoad());
        await page.waitForSelector('[role="alert"]');
        await (await page.waitForSelector('button::-p-text(Tentar novamente)')).focus();
        await page.keyboard.press(portal ? 'Enter' : 'Space');
        await output(page, 'Consultas controladas', '2');
        await output(page, 'Mudanças de seleção', '0'); await output(page, 'Valores controlados', 'number:9001');
        await page.evaluate(() => window.multiSelectStateFixture.completeLoad());
        await output(page, 'Opções controladas', '240');
        await page.waitForSelector(list + ' [role="option"]');
        assert.equal(await page.$('[role="alert"]'), null);
        await page.focus(search);
        await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
        await page.waitForFunction(() => document.activeElement?.textContent === 'Selecionar todas');
        await page.keyboard.press('Space'); await output(page, 'Mudanças de seleção', '1');
        assert.equal(await page.$eval('output[aria-label="Valores controlados"]', output => output.textContent.split(',').length), 241);
        await page.keyboard.press('Enter'); await output(page, 'Mudanças de seleção', '2');
        await output(page, 'Valores controlados', 'string:9001');
        await output(page, 'Consultas controladas', '2');
      });
    }
    for (const portal of [false, true]) {
      await t.test(`virtual option focus crosses unmounted rows and resets with filtering (${portal ? 'portal' : 'inline'})`, async () => {
        await page.evaluate(portal => { window.multiSelectStateFixture.setPortal(portal); window.multiSelectStateFixture.completeLoad(); }, portal);
        await output(page, 'Opções controladas', '240');
        await (await page.waitForSelector(trigger)).focus(); await page.keyboard.press('Enter');
        await page.waitForFunction(search => document.activeElement === document.querySelector(search), {}, search);
        const focused = label => page.waitForFunction(label => document.activeElement?.getAttribute('role') === 'option' && document.activeElement.textContent === label, {}, label);
        await page.keyboard.press('ArrowUp'); await focused('Item sintético 240');
        assert.ok(await page.$$eval(list + ' [role="option"]', rows => rows.length > 0 && rows.length < 240));
        await page.keyboard.press('Enter'); await output(page, 'Valores controlados', 'string:9001,string:1240');
        await page.keyboard.press('ArrowDown'); await focused('Item sintético 240');
        await page.keyboard.press('ArrowUp'); await focused('Item sintético 239');
        await page.keyboard.press('Space'); await output(page, 'Valores controlados', 'string:9001,string:1240,string:1239');
        await page.focus(search); await page.keyboard.type('Item sintético 00');
        await page.keyboard.press('ArrowDown'); await focused('Item sintético 001');
        await page.keyboard.press('Enter'); await output(page, 'Valores controlados', 'string:9001,string:1240,string:1239,string:1001');
        await page.focus(search); await page.keyboard.type('sem resultado');
        await page.waitForFunction(list => document.querySelector(list)?.textContent.includes('Sem opções'), {}, list);
        await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
        await page.waitForFunction(search => document.activeElement === document.querySelector(search), {}, search);
        await output(page, 'Mudanças de seleção', '3');
        await output(page, 'Consultas controladas', '0');
      });
    }
    for (const portal of [false, true]) {
      await t.test(`single selection restores focus after native option activation (${portal ? 'portal' : 'inline'})`, async () => {
        await page.evaluate(portal => { window.multiSelectStateFixture.setPortal(portal); window.multiSelectStateFixture.setSingle(true); }, portal);
        for (const key of ['Enter', 'Space']) {
          await (await page.waitForSelector(trigger)).focus(); await page.keyboard.press('Enter');
          await page.waitForFunction(search => document.activeElement === document.querySelector(search), {}, search);
          await page.keyboard.press('ArrowDown');
          await page.waitForFunction(() => document.activeElement?.textContent === 'Item sintético 001');
          await page.keyboard.press(key); await output(page, 'Valores controlados', 'number:1001');
          await page.waitForSelector(trigger + '[aria-expanded="false"]');
          await page.waitForSelector(list, { hidden: true });
          await page.waitForFunction(trigger => document.activeElement === document.querySelector(trigger), {}, trigger);
        }
        await output(page, 'Mudanças de seleção', '2');
        await output(page, 'Consultas controladas', '0');
      });
    }
    await t.test('inline single selection preserves focus explicitly chosen by its consumer', async () => {
      await page.evaluate(() => { window.multiSelectStateFixture.setSingle(true); window.multiSelectStateFixture.setMoveFocusOnChange(true); });
      await (await page.waitForSelector(trigger)).focus(); await page.keyboard.press('Enter');
      await page.waitForFunction(search => document.activeElement === document.querySelector(search), {}, search);
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Item sintético 001');
      await page.keyboard.press('Enter'); await output(page, 'Valores controlados', 'number:1001');
      await page.waitForSelector(trigger + '[aria-expanded="false"]');
      await page.waitForFunction(() => document.activeElement?.textContent === 'Próxima ação sintética');
      await output(page, 'Mudanças de seleção', '1');
    });
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  } finally { await browser.close(); }
});

test('GridForm deletion coordinates deferred callbacks and current client gates', { timeout: 120000 }, async t => {
  const bundle = await bundleComponentExamples({ entryPoint: path.join(__dirname, 'components/grid-form-delete.fixture.tsx') });
  const document = await componentExampleDocument();
  const browser = await puppeteer.launch({ headless: true });
  const errors = [], requests = [];
  let page;
  const dialog = '[role="dialog"]';
  const busy = () => page.waitForSelector(dialog + '[aria-busy="true"]');
  const confirm = () => page.click(dialog + ' button[title="Excluir"]');
  const complete = action => page.evaluate(action => window.gridDeleteFixture[action](), action);
  try {
    t.beforeEach(async () => {
      page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 1000 });
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(error.message));
      await page.setRequestInterception(true);
      page.on('request', request => {
        if (/^(data:|about:)/.test(request.url())) return request.continue();
        requests.push(request.url()); return request.abort();
      });
      await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body>${document}</body></html>`);
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.waitForSelector('#row-11');
      await page.click('#row-11'); await click(page, 'Excluir');
      await page.waitForSelector('::-p-aria([name="Confirmar exclusão"][role="dialog"])');
    });
    t.afterEach(async () => { await page?.close(); });

    await t.test('repeat activation and dismissal stay blocked until deletion and reload both finish', async () => {
      await page.click(dialog + ' button[title="Excluir"]', { clickCount: 2 });
      await busy(); await output(page, 'Fase da operação', 'excluindo');
      await output(page, 'Tentativas de exclusão', '1');
      assert.equal(await page.$$eval(dialog + ' button', buttons => buttons.every(button => button.disabled)), true);
      assert.match(await page.$eval(dialog + ' [role="status"]', element => element.textContent), /Processando/);
      await page.click(dialog + ' button[title="Cancelar"]');
      await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
      await page.click('.MuiDialog-container', { offset: { x: 3, y: 3 } });
      await busy(); await output(page, 'Tentativas de exclusão', '1');
      await complete('completeDelete');
      await output(page, 'Fase da operação', 'recarregando');
      await output(page, 'Exclusões concluídas', '1'); await busy();
      await page.click(dialog + ' button[title="Excluir"]');
      await page.keyboard.press('Escape'); await busy();
      await output(page, 'Tentativas de exclusão', '1');
      await complete('completeReload');
      await page.waitForSelector(dialog, { hidden: true });
      await page.waitForFunction(() => !document.querySelector('#row-11') && !!document.querySelector('#row-22'));
      await output(page, 'Tentativas de exclusão', '1');
      await output(page, 'Consultas do cadastro', '2');
      await output(page, 'Chave excluída', '11');
    });

    await t.test('a rejected deletion preserves the row and permits one explicit retry', async () => {
      await confirm(); await busy();
      await complete('failDelete');
      await page.waitForSelector(dialog, { hidden: true });
      await page.waitForFunction(() => document.body.textContent.includes('Exclusão sintética recusada'));
      assert.ok(await page.$('#row-11'));
      await output(page, 'Tentativas de exclusão', '1');
      await output(page, 'Exclusões concluídas', '0');
      await output(page, 'Consultas do cadastro', '1');
      await click(page, 'Excluir'); await confirm(); await busy();
      await output(page, 'Tentativas de exclusão', '2');
      await complete('completeDelete'); await output(page, 'Fase da operação', 'recarregando');
      await complete('completeReload');
      await page.waitForSelector(dialog, { hidden: true });
      await page.waitForFunction(() => !document.querySelector('#row-11'));
      await output(page, 'Exclusões concluídas', '1');
      await output(page, 'Tentativas de exclusão', '2');
    });

    await t.test('a gate revoked after opening prevents the callback and can recover on a later confirmation', async () => {
      await page.evaluate(() => window.gridDeleteFixture.setAllowed(false));
      await page.waitForSelector('button[title="Excluir"]:disabled');
      await confirm();
      await page.waitForSelector(dialog, { hidden: true });
      await page.waitForFunction(() => document.body.textContent.includes('Sem permissão para excluir.'));
      await output(page, 'Tentativas de exclusão', '0');
      await output(page, 'Exclusões concluídas', '0');
      assert.ok(await page.$('#row-11'));
      await page.evaluate(() => window.gridDeleteFixture.setAllowed(true));
      await click(page, 'Excluir'); await confirm(); await busy();
      await complete('completeDelete'); await output(page, 'Fase da operação', 'recarregando');
      await complete('completeReload');
      await page.waitForSelector(dialog, { hidden: true });
      await page.waitForFunction(() => !document.querySelector('#row-11'));
      await output(page, 'Tentativas de exclusão', '1');
      await output(page, 'Exclusões concluídas', '1');
    });
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  } finally { await browser.close(); }
});
