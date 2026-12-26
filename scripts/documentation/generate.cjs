const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { root, files } = require('./runtime.cjs');
const { collectDatabase } = require('./database.cjs');
const { collectApi, collectComponents } = require('./source.cjs');
const { annotations } = require('../../apps/api/prisma/data-dictionary-generator.cjs');

const GENERATED = '> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.\n\n';
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const cell = (value) => String(value ?? '—').replaceAll('|', '\\|').replaceAll('\n', '<br>');
const link = (from, to, label = to) => `[${label}](${path.posix.relative(path.posix.dirname(from), to)})`;
const { slug } = require('./links.cjs');

function metadata() {
  const tables = {}, enums = {};
  const sources = [...files('apps/api/prisma/documentation', (n) => n.endsWith('.json')),
    'apps/mobile/src/database/documentation.json', 'apps/pdt-display/src/content/database.documentation.json'];
  for (const file of sources) {
    const data = read(file);
    const store = file.includes('/mobile/') ? 'mobile' : file.includes('/pdt-display/') ? 'display' : file.endsWith('/integration.json') ? 'integration' : 'api';
    for (const [name, table] of Object.entries(data.tables ?? {})) {
      const key = `${store}:${name}`;
      if (tables[key]) throw new Error(`Duplicate table metadata: ${key}`);
      tables[key] = { ...table, file };
    }
    for (const [name, entry] of Object.entries(data.enums ?? {})) {
      if (enums[name]) throw new Error(`Duplicate enum metadata: ${name}`);
      enums[name] = entry;
    }
  }
  return { tables, enums };
}

function validateDatabase(catalog, semantics, datamodel) {
  const remaining = new Set(Object.keys(semantics.tables));
  const classes = new Set(['INTERNAL', 'PERSONAL', 'RESTRICTED']);
  for (const table of catalog.tables) {
    const key = `${table.store}:${table.schema}.${table.name}`;
    const entry = semantics.tables[key];
    if (!entry) throw new Error(`Missing table metadata: ${key}`);
    remaining.delete(key);
    const model = table.store === 'api' && datamodel.models.find((m) => (m.dbName ?? m.name) === table.name);
    const description = entry.descriptionFromPrisma ? annotations(model?.documentation, table.name).description : entry.description;
    if (!description || !entry.owner || !entry.lifecycle || !classes.has(entry.classification)) throw new Error(`Incomplete table metadata: ${key}`);
    entry.description = description;
    const fields = new Set(Object.keys(entry.columns));
    for (const column of table.columns) {
      const field = entry.columns[column.name];
      if (!field) throw new Error(`Missing column metadata: ${key}.${column.name}`);
      fields.delete(column.name);
      const prismaField = model && model.fields.find((f) => (f.dbName ?? f.name) === column.name);
      const description = field.descriptionFromPrisma ? annotations(prismaField?.documentation, `${table.name}.${column.name}`).description : field.description;
      if (!description || !classes.has(field.classification) || (column.nullable && !field.nullMeaning)) throw new Error(`Incomplete column metadata: ${key}.${column.name}`);
      field.description = description;
    }
    if (fields.size) throw new Error(`Stale column metadata: ${key}: ${[...fields].join(', ')}`);
    // A migrated database is the structural authority. Fail if the current Prisma model is ahead/behind it.
    if (model) {
      const expected = model.fields.filter((f) => f.kind !== 'object').map((f) => f.dbName ?? f.name).sort();
      if (json(expected) !== json(table.columns.map((c) => c.name).sort())) throw new Error(`Prisma/migration column mismatch: ${key}`);
    }
  }
  if (remaining.size) throw new Error(`Stale table metadata: ${[...remaining].join(', ')}`);
  for (const model of datamodel.models) if (!catalog.tables.some((t) => t.store === 'api' && t.name === (model.dbName ?? model.name))) throw new Error(`Model without migrated table: ${model.name}`);
  const physicalEnums = new Map();
  for (const row of catalog.enums) {
    const values = physicalEnums.get(row.name) ?? [];
    values.push(row.value); physicalEnums.set(row.name, values);
  }
  if (json([...physicalEnums.keys()].sort()) !== json(Object.keys(semantics.enums).sort())) throw new Error('Enum metadata coverage mismatch');
  for (const [name, values] of physicalEnums) {
    const entry = semantics.enums[name];
    if (!entry.description || json(values.slice().sort()) !== json(Object.keys(entry.values).sort()) || Object.values(entry.values).some((v) => !v)) throw new Error(`Enum values mismatch: ${name}`);
  }
}

function databasePages(catalog, semantics) {
  const output = {};
  const tableIndex = [];
  const groups = new Map();
  for (const table of catalog.tables) {
    const entry = semantics.tables[`${table.store}:${table.schema}.${table.name}`];
    const group = table.store === 'api' ? path.basename(entry.file, '.json') : table.store === 'display' ? 'display-cache' : table.store;
    const list = groups.get(group) ?? []; list.push({ table, entry }); groups.set(group, list);
  }
  const index = 'docs/references/database/README.md';
  let text = '# Referência dos bancos\n\n' + GENERATED;
  text += 'Estrutura reconstruída exclusivamente em memória: migrations PostgreSQL em PGlite, bootstrap auxiliar com executor isolado e migrations/inicializadores SQLite reais. Não consulta ambientes existentes nem lê registros de negócio. `_prisma_migrations` e tabelas internas `sqlite_*` são controle dos motores e ficam fora do catálogo funcional. Não é evidência de migrations aplicadas em produção.\n\n';
  text += `Cobertura: **${catalog.tables.length} tabelas**, **${catalog.tables.reduce((a, t) => a+t.columns.length, 0)} colunas**, **${new Set(catalog.enums.map((e) => e.name)).size} enums PostgreSQL**. Mobile até migration **${catalog.mobileMigrationVersion}**.\n\n`;
  text += '| Domínio | Tabelas | Colunas |\n| --- | ---: | ---: |\n';
  for (const [group, entries] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const file = `docs/references/database/${group}.md`;
    text += `| ${link(index, file, group)} | ${entries.length} | ${entries.reduce((a, x) => a+x.table.columns.length, 0)} |\n`;
    let page = `# Banco: ${group}\n\n` + GENERATED;
    page += entries.map(({ table }) => `- [${table.schema}.${table.name}](#${slug(table.schema+'.'+table.name)})`).join('\n') + '\n\n';
    for (const { table, entry } of entries) {
      tableIndex.push({
        store: table.store, schema: table.schema, name: table.name, domain: group,
        description: entry.description, owner: entry.owner, classification: entry.classification,
        columnCount: table.columns.length, reference: { file, anchor: slug(table.schema+'.'+table.name) },
      });
      page += `## ${table.schema}.${table.name}\n\n${entry.description}\n\nResponsável: **${entry.owner}** · Classificação: **${entry.classification}** · ${link(file, entry.file, 'Metadados canônicos')}.\n\n${entry.lifecycle}\n\n`;
      page += '| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n';
      for (const column of table.columns) {
        const field = entry.columns[column.name];
        page += '| '+[column.name, column.type, column.nullable?'sim':'não', column.default, column.primary?'sim':'—', field.classification, field.description, column.nullable ? field.nullMeaning : 'Não aceita NULL.'].map(cell).join(' | ')+' |\n';
      }
      if (table.definition) page += `\n### DDL de ${table.name}\n\n\`\`\`sql\n${table.definition}\n\`\`\`\n`;
      if (table.foreignKeys?.length) page += `\n### Relações de ${table.name}\n\n\`\`\`json\n${json(table.foreignKeys).trim()}\n\`\`\`\n`;
      if (table.objects.length) {
        page += `\n### Chaves, restrições e índices de ${table.name}\n\n`;
        for (const object of table.objects) page += `- **${object.name}**: \`${cell(object.definition ?? 'Índice automático da chave declarada no DDL.')}\`\n`;
      }
      if (table.triggers?.length) {
        page += `\n### Gatilhos de ${table.name}\n\n`;
        for (const trigger of table.triggers) page += `- **${trigger.name}**: \`${cell(trigger.definition)}\`\n`;
      }
      page += '\n';
    }
    output[file] = page;
  }
  text += '\n'+link(index, 'docs/database/README.md', 'Como manter significado, classificação e cobertura')+' · '+link(index, 'docs/references/database/enums.md', 'Enums e valores')+' · '+link(index, 'docs/references/database/schema.json', 'Estrutura em JSON')+'\n';
  output[index] = text;
  let enumText = '# Enums PostgreSQL\n\n'+GENERATED;
  for (const [name, entry] of Object.entries(semantics.enums).sort(([a], [b]) => a.localeCompare(b))) {
    enumText += `## ${name}\n\n${entry.description}\n\n| Valor | Significado |\n| --- | --- |\n`;
    for (const [value, meaning] of Object.entries(entry.values)) enumText += `| ${value} | ${cell(meaning)} |\n`;
    enumText += '\nUsado em: '+catalog.tables.flatMap((t) => t.columns.filter((c) => c.type === name).map((c) => `\`${t.schema}.${t.name}.${c.name}\``)).join(', ')+'.\n\n';
  }
  output['docs/references/database/enums.md'] = enumText;
  output['docs/references/database/schema.json'] = json(catalog);
  output['docs/references/database/tables.json'] = json(tableIndex);
  return output;
}

function componentPages(inventory) {
  const output = {};
  const index = 'docs/references/components/README.md';
  let text = '# Catálogo dos componentes\n\n'+GENERATED;
  text += `${inventory.length} arquivos com exports de componentes React revisados pelo inventário; ${inventory.filter((c) => c.metadata).length} possuem orientação de uso. Componentes de tela/feature permanecem sob seu domínio; não são automaticamente promovidos a biblioteca compartilhada.\n\n`;
  for (const app of ['web', 'mobile', 'pdt-display']) {
    const file = `docs/references/components/${app}.md`;
    text += '- '+link(index, file, app)+'\n';
    const entries = inventory.filter((c) => c.file.startsWith(`apps/${app}/`) && c.metadata);
    let page = `# Componentes: ${app}\n\n`+GENERATED;
    page += entries.map((c) => `- [${c.exports.join(', ')}](#${slug(c.exports[0])})`).join('\n')+'\n\n';
    for (const c of entries) {
      const m = c.metadata;
      page += `## ${c.exports[0]}\n\n${m.summary}\n\n${link(file, c.file, 'Fonte')} · Exports: ${c.exports.map((s) => '`'+s+'`').join(', ')} · Responsável: **${m.owner}** · Escopo: **${m.scope}**.\n\n${m.usage}\n\nAcessibilidade: ${m.accessibility}\n\nEstados a verificar: ${m.states.join(' ')}\n\n`;
      if (c.contract.length || c.signatures.length) page += '### Tipos e assinatura da fonte\n\nTipos importados continuam definidos no arquivo de origem. Os trechos incluem contratos auxiliares locais; não implicam que todos sejam props públicas.\n\n```tsx\n'+[...c.contract, ...c.signatures].join('\n\n')+'\n```\n\n';
      for (const example of m.examples ?? []) page += `### ${example.label}\n\n${example.source ? link(file, example.source, 'Exemplo executável com estado e imports reais')+' · Export: `'+example.export+'`. Tipos: `pnpm test:components`. O Markdown apenas apresenta a fonte; não executa o exemplo.' : 'Exemplo estático; callbacks e estado são fornecidos pelo consumidor.'}\n\n\`\`\`tsx\n${example.code}\n\`\`\`\n\n`;
    }
    output[file] = page;
  }
  const disposition = 'docs/references/components/inventory.md';
  output[index] = text+'\n'+link(index, disposition, 'Inventário completo e propriedade das composições de feature')+' · '+link(index, 'docs/components/README.md', 'Critérios de reuso e revisão')+'\n';
  output[disposition] = '# Inventário de componentes exportados\n\n'+GENERATED+'| Fonte | Exports | Tratamento |\n| --- | --- | --- |\n'+inventory.map((c) => `| ${link(disposition, c.file)} | ${c.exports.join(', ')} | ${c.metadata ? c.metadata.scope : 'Composição da feature; consultar guia e código do domínio antes de reutilizar.'} |`).join('\n')+'\n';
  return output;
}

function apiPages(catalog) {
  const index = 'docs/references/api/README.md';
  const routes = catalog.controllers.flatMap((c) => c.routes);
  const output = {};
  let text = '# Rotas e contratos declarados da API\n\n'+GENERATED;
  text += `Inventário estático: **${catalog.controllers.length} controllers**, **${routes.length} rotas declaradas**, **${catalog.dtos.length} classes DTO** em arquivos \`*.dto.ts\`. **${routes.filter((r) => r.summary).length} rotas** têm resumo \`ApiOperation\`. O prefixo \`/api\` vem do bootstrap. Guards/decorators são declarações do código, não prova de autorização efetiva de uma requisição.\n\n`;
  text += 'O inventário lê AST TypeScript. A geração ocorre sem importar AppModule, executar providers de negócio, abrir portas ou conectar a serviços. O Swagger em `/api-docs` continua a referência interativa da aplicação executada. Esta lista não é uma especificação OpenAPI completa: retornos inferidos, tipos importados, interceptors, guards globais e validações de serviço precisam ser conferidos na fonte e nos testes HTTP.\n\n';
  text += link(index, 'docs/references/api/data-dictionary.openapi.json', 'Contrato OpenAPI do Dicionário de Dados')+' — as 14 operações deste domínio possuem entradas, respostas e erros declarados. Exportado pelo Swagger Nest em contexto isolado, sem hooks ou serviços reais; respostas reais são verificadas nos testes HTTP.\n\n';
  text += link(index, 'docs/references/api/mobile-device-admin.openapi.json', 'Contrato OpenAPI da administração de dispositivos Mobile')+' — sete operações com escopo de lojas, revisão de autorização, revogação e auditoria sanitizada. Respostas verificadas em HTTP e PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/mobile-device-credential.openapi.json', 'Contrato OpenAPI das credenciais de dispositivo Mobile')+' — cinco operações de provisionamento, registro, rotação e metadados, verificadas em HTTP e PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/display-device.openapi.json', 'Contrato OpenAPI do dispositivo Display')+' — oito operações de pareamento, heartbeat, configuração, conteúdo e clima. Respostas JSON, arquivos e autorização verificados com clientes reais e infraestrutura descartável.\n\n';
  text += link(index, 'docs/references/api/display-admin.openapi.json', 'Contrato OpenAPI da administração do Display')+' — cadastro, configuração, pareamento, exclusão e diagnóstico com permissões de operador.\n\n';
  text += link(index, 'docs/references/api/display-playlist.openapi.json', 'Contrato OpenAPI das playlists associadas ao Display')+' — seis operações de agendamento, ordem e vínculo verificadas com PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/display-media.openapi.json', 'Contrato OpenAPI do catálogo de mídias e playlists do Display')+' — doze operações de upload, prévia, catálogo e ordem de itens verificadas com PostgreSQL e arquivos descartáveis.\n\n';
  text += link(index, 'docs/references/api/display-product-listing-assignment.openapi.json', 'Contrato OpenAPI das listas de produtos vinculadas ao Display')+' — seis operações de consulta, disponibilidade, ordem e vínculo verificadas com PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/display-product-listing-catalog.openapi.json', 'Contrato OpenAPI do cadastro de listas de produtos do Display')+' — doze operações de cadastro, consulta ao ERP, seleção, prévia e destaque verificadas com PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/daily-result-config.openapi.json', 'Contrato OpenAPI do cadastro do Resultado Diário')+' — seis operações de configuração, consulta contábil ao ERP e restauração verificadas com PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/daily-result-consolidation.openapi.json', 'Contrato OpenAPI da consolidação do Resultado Diário')+' — quatro operações de simulação, confirmação, situação e estorno verificadas com PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/daily-result-edit-values.openapi.json', 'Contrato OpenAPI dos ajustes manuais do Resultado Diário')+' — consulta da matriz, gravação e auditoria verificadas com PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/result-line-details.openapi.json', 'Contrato OpenAPI do detalhamento do Resultado Diário')+' — duas rotas com seleção da fonte por loja e mês verificadas com PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/dre-results.openapi.json', 'Contrato OpenAPI da apuração do Resultado Diário')+' — três consultas agregadas com valores gravados e SQL operacional verificados em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/display-release.openapi.json', 'Contrato OpenAPI de releases do PDT Display')+' — nove operações de publicação, download e consulta autenticada pela TV, verificadas com PostgreSQL e arquivos descartáveis.\n\n';
  text += link(index, 'docs/references/api/mobile-release.openapi.json', 'Contrato OpenAPI de releases do PDT Mobile')+' — seis operações de publicação e download, verificadas com PostgreSQL, arquivos descartáveis e o cliente de metadados Mobile.\n\n';
  text += link(index, 'docs/references/api/cost-centers.openapi.json', 'Contrato OpenAPI de centros de custo, rateio e importações ERP')+' — 13 operações com regras de acesso e efeitos PDT/ERP verificados em bancos descartáveis.\n\n';
  text += link(index, 'docs/references/api/cost-center-comparative.openapi.json', 'Contrato OpenAPI do comparativo de vendas por centro de custo')+' — períodos, percentuais, agrupamento e acesso verificados com SQL real e ERP descartável.\n\n';
  text += link(index, 'docs/references/api/fluxo-real.openapi.json', 'Contrato OpenAPI do Fluxo de Caixa Real')+' — abertura, pagamentos, adiantamentos e baixas por loja em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/snk-api.openapi.json', 'Contrato OpenAPI do executor SQL Sankhya')+' — validação, sessões e conversão dos resultados verificadas com parâmetros reais da fixture e provedor em loopback.\n\n';
  text += link(index, 'docs/references/api/departments.openapi.json', 'Contrato OpenAPI de departamentos')+' — seis operações de cadastro e importação da hierarquia VRMaster verificadas em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/stores.openapi.json', 'Contrato OpenAPI de lojas')+' — sete operações de cadastro, opções por permissão e importação VRMaster verificadas em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/expenses.openapi.json', 'Contrato OpenAPI de despesas e pré-despesas')+' — dez operações declaradas com acesso, roteamento, CRUD persistido e falhas de rateio verificados em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/permissions.openapi.json', 'Contrato OpenAPI de permissões de usuário')+' — três operações com catálogo ativo, leitura própria/administrativa, concessões globais/por loja e rollback do lote verificados em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/parameters.openapi.json', 'Contrato OpenAPI de parâmetros da aplicação')+' — três operações com tipos efetivos, fallback global/loja, escrita por escopo e mascaramento dos segredos reconhecidos verificados em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/launcher-menu.openapi.json', 'Contrato OpenAPI das seções compartilhadas de menu')+' — quatro operações com acesso global, hierarquia e bloqueio de exclusão por filhos e lançadores verificados em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/account.openapi.json', 'Contrato OpenAPI da própria conta')+' — duas operações com escopo da identidade, perfil sem hash e troca de senha com versão da credencial verificados em PostgreSQL descartável.\n\n';
  text += link(index, 'docs/references/api/notifications.openapi.json', 'Contrato OpenAPI de notificações e SSE')+' — seis operações com identidade, paginação, leitura/exclusão de vínculos, criação atômica e eventos SSE verificadas em infraestrutura descartável.\n\n';
  text += '| Controller | Rotas |\n| --- | ---: |\n';
  for (const controller of catalog.controllers) {
    const file = `docs/references/api/${controller.name}.md`;
    text += `| ${link(index, file, controller.name)} | ${controller.routes.length} |\n`;
    let page = `# ${controller.name}\n\n`+GENERATED+link(file, controller.file, 'Fonte do controller')+'\n\n';
    for (const route of controller.routes) {
      page += `## ${route.method} ${route.path}\n\n${route.summary || 'Sem resumo Swagger declarado; consulte o handler para a semântica de negócio.'}\n\nHandler: \`${route.handler}\` (linha ${route.line}).\n\n`;
      page += '```ts\n'+route.policy.join('\n')+'\n'+route.handler+'('+route.parameters.join(', ')+')'+(route.returnType ? ': '+route.returnType : '')+'\n```\n\n';
    }
    output[file] = page;
  }
  output[index] = text+'\n'+link(index, 'docs/references/api/dtos.md', 'DTOs e validações declaradas')+' · '+link(index, 'docs/api/README.md', 'Uso, segurança e manutenção dos contratos')+'\n';
  const dtoFile = 'docs/references/api/dtos.md';
  output[dtoFile] = '# DTOs e validações declaradas\n\n'+GENERATED+'Herança e mapped types aparecem como declarados; campos herdados e validadores personalizados devem ser consultados na fonte.\n\n'+catalog.dtos.map((d) => `## ${d.name}\n\n${link(dtoFile, d.file, 'Fonte')}\n\n\`\`\`ts\nclass ${d.name} ${d.heritage.join(' ')} {\n`+d.fields.map((f) => f.decorators.join('\n')+'\n'+f.name+(f.optional?'?':'')+': '+f.type+';').join('\n')+'\n}\n```\n').join('\n');
  output['docs/references/api/routes.json'] = json(catalog);
  return output;
}

async function generate() {
  const catalog = await collectDatabase();
  const semantics = metadata();
  const datamodel = read('apps/api/src/data-dictionary/generated/schema-documentation.json');
  validateDatabase(catalog, semantics, datamodel);
  const components = Object.assign({}, ...['web', 'mobile', 'pdt-display'].map((app) => read(`apps/${app}/components.docs.json`).components));
  const inventory = collectComponents(components);
  const outputs = { ...databasePages(catalog, semantics), ...componentPages(inventory), ...apiPages(collectApi()) };
  const { dictionaryOpenApi } = require('../../apps/api/scripts/data-dictionary-openapi.cjs');
  outputs['docs/references/api/data-dictionary.openapi.json'] = json(await dictionaryOpenApi());
  const { mobileDeviceAdminOpenApi } = require('../../apps/api/scripts/mobile-device-admin-openapi.cjs');
  outputs['docs/references/api/mobile-device-admin.openapi.json'] = json(await mobileDeviceAdminOpenApi());
  const { mobileDeviceCredentialOpenApi } = require('../../apps/api/scripts/mobile-device-credential-openapi.cjs');
  outputs['docs/references/api/mobile-device-credential.openapi.json'] = json(await mobileDeviceCredentialOpenApi());
  const { displayDeviceOpenApi } = require('../../apps/api/scripts/display-device-openapi.cjs');
  outputs['docs/references/api/display-device.openapi.json'] = json(await displayDeviceOpenApi());
  const { displayAdminOpenApi } = require('../../apps/api/scripts/display-admin-openapi.cjs');
  outputs['docs/references/api/display-admin.openapi.json'] = json(await displayAdminOpenApi());
  const { displayPlaylistOpenApi } = require('../../apps/api/scripts/display-playlist-openapi.cjs');
  outputs['docs/references/api/display-playlist.openapi.json'] = json(await displayPlaylistOpenApi());
  const { displayMediaOpenApi } = require('../../apps/api/scripts/display-media-openapi.cjs');
  outputs['docs/references/api/display-media.openapi.json'] = json(await displayMediaOpenApi());
  const { displayProductListingAssignmentOpenApi } = require('../../apps/api/scripts/display-product-listing-assignment-openapi.cjs');
  outputs['docs/references/api/display-product-listing-assignment.openapi.json'] = json(await displayProductListingAssignmentOpenApi());
  const { displayProductListingCatalogOpenApi } = require('../../apps/api/scripts/display-product-listing-catalog-openapi.cjs');
  outputs['docs/references/api/display-product-listing-catalog.openapi.json'] = json(await displayProductListingCatalogOpenApi());
  const { dailyResultConfigOpenApi } = require('../../apps/api/scripts/daily-result-config-openapi.cjs');
  outputs['docs/references/api/daily-result-config.openapi.json'] = json(await dailyResultConfigOpenApi());
  const { dailyResultConsolidationOpenApi } = require('../../apps/api/scripts/daily-result-consolidation-openapi.cjs');
  outputs['docs/references/api/daily-result-consolidation.openapi.json'] = json(await dailyResultConsolidationOpenApi());
  const { dailyResultEditValuesOpenApi } = require('../../apps/api/scripts/daily-result-edit-values-openapi.cjs');
  outputs['docs/references/api/daily-result-edit-values.openapi.json'] = json(await dailyResultEditValuesOpenApi());
  const { resultLineDetailsOpenApi } = require('../../apps/api/scripts/result-line-details-openapi.cjs');
  outputs['docs/references/api/result-line-details.openapi.json'] = json(await resultLineDetailsOpenApi());
  const { dreResultsOpenApi } = require('../../apps/api/scripts/dre-results-openapi.cjs');
  outputs['docs/references/api/dre-results.openapi.json'] = json(await dreResultsOpenApi());
  const { displayReleaseOpenApi } = require('../../apps/api/scripts/display-release-openapi.cjs');
  outputs['docs/references/api/display-release.openapi.json'] = json(await displayReleaseOpenApi());
  const { mobileReleaseOpenApi } = require('../../apps/api/scripts/mobile-release-openapi.cjs');
  outputs['docs/references/api/mobile-release.openapi.json'] = json(await mobileReleaseOpenApi());
  const { costCentersOpenApi } = require('../../apps/api/scripts/cost-centers-openapi.cjs');
  outputs['docs/references/api/cost-centers.openapi.json'] = json(await costCentersOpenApi());
  const { costCenterComparativeOpenApi } = require('../../apps/api/scripts/cost-center-comparative-openapi.cjs');
  outputs['docs/references/api/cost-center-comparative.openapi.json'] = json(await costCenterComparativeOpenApi());
  const { fluxoRealOpenApi } = require('../../apps/api/scripts/fluxo-real-openapi.cjs');
  outputs['docs/references/api/fluxo-real.openapi.json'] = json(await fluxoRealOpenApi());
  const { snkApiOpenApi } = require('../../apps/api/scripts/snk-api-openapi.cjs');
  outputs['docs/references/api/snk-api.openapi.json'] = json(await snkApiOpenApi());
  const { departmentsOpenApi } = require('../../apps/api/scripts/departments-openapi.cjs');
  outputs['docs/references/api/departments.openapi.json'] = json(await departmentsOpenApi());
  const { storesOpenApi } = require('../../apps/api/scripts/stores-openapi.cjs');
  outputs['docs/references/api/stores.openapi.json'] = json(await storesOpenApi());
  const { expensesOpenApi } = require('../../apps/api/scripts/expenses-openapi.cjs');
  outputs['docs/references/api/expenses.openapi.json'] = json(await expensesOpenApi());
  const { permissionsOpenApi } = require('../../apps/api/scripts/permissions-openapi.cjs');
  outputs['docs/references/api/permissions.openapi.json'] = json(await permissionsOpenApi());
  const { parametersOpenApi } = require('../../apps/api/scripts/parameters-openapi.cjs');
  outputs['docs/references/api/parameters.openapi.json'] = json(await parametersOpenApi());
  const { launcherMenuOpenApi } = require('../../apps/api/scripts/launcher-menu-openapi.cjs');
  outputs['docs/references/api/launcher-menu.openapi.json'] = json(await launcherMenuOpenApi());
  const { accountOpenApi } = require('../../apps/api/scripts/account-openapi.cjs');
  outputs['docs/references/api/account.openapi.json'] = json(await accountOpenApi());
  const { notificationsOpenApi } = require('../../apps/api/scripts/notifications-openapi.cjs');
  outputs['docs/references/api/notifications.openapi.json'] = json(await notificationsOpenApi());
  for (const file of Object.keys(outputs)) outputs[file] = outputs[file].trimEnd() + '\n';
  const manifestFile = 'docs/references/manifest.json';
  outputs[manifestFile] = json({ generator: 'scripts/documentation/generate.cjs', files: Object.keys(outputs).sort().map((file) => ({ file, sha256: createHash('sha256').update(outputs[file]).digest('hex') })) });
  return outputs;
}

async function main() {
  const write = process.argv.includes('--write');
  // Silence application migration diagnostics while preserving errors and restoring the logger.
  const log = console.log;
  let outputs;
  try { console.log = () => {}; outputs = await generate(); } finally { console.log = log; }
  const oldManifest = fs.existsSync(path.join(root, 'docs/references/manifest.json')) ? read('docs/references/manifest.json') : { files: [] };
  const stale = oldManifest.files.filter(({ file }) => !Object.hasOwn(outputs, file));
  const changed = Object.keys(outputs).filter((file) => !fs.existsSync(path.join(root, file)) || fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n') !== outputs[file]);
  if (!write && (changed.length || stale.length)) throw new Error(`Documentation out of date. Run pnpm docs:generate.\n${[...changed, ...stale.map((s) => s.file)].join('\n')}`);
  if (write) {
    for (const { file } of stale) {
      const target = path.resolve(root, file);
      if (!target.startsWith(path.resolve(root, 'docs/references')+path.sep)) throw new Error(`Unsafe generated path: ${file}`);
      fs.unlinkSync(target);
    }
    for (const [file, content] of Object.entries(outputs)) { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), content); }
  }
  console.log(`${write?'Generated':'Verified'} ${Object.keys(outputs).length} documentation artifacts.`);
}

module.exports = { validateDatabase, generate, metadata };
if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
