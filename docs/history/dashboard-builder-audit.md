> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Auditoria funcional e de performance do Dashboard Builder

Data da auditoria: 21/09/2026.

## Resultado executivo

A primeira versão do Dashboard Builder atende ao fluxo funcional auditado para TABLE, TEXT, Parameters, Levels, eventos, breadcrumb, Launchers e permissões. Não foi encontrada regressão de runtime diretamente ligada ao módulo. A TABLE reutiliza `SimpleTable` e `PaginationBar`; não existe uma segunda tabela visual dentro do Dashboard.

A rolagem contínua permaneceu limitada em DOM, cache e renders até o cenário simulado de 100.000 registros. O modo paginado enviou `offset` e `limit` ao backend e apresentou somente a página recebida. Preview executou DRAFT e Launcher executou PUBLISHED.

Os ensaios usam Chromium real com transporte simulado e PostgreSQL isolado em PGlite. Não houve consulta contra VRMASTER/PDT_CONNECT reais, medição de rede de produção ou perfil em dispositivo de usuário; portanto latência absoluta e plano de execução de SQL permanecem dependentes das consultas, índices, views e infraestrutura implantados.

## Arquitetura confirmada

- `DashboardView` monta um ciclo independente por componente. Cada TABLE possui request, loading, erro, resultado, sorting, filtros e cancelamento próprios.
- `DashboardTable` usa exclusivamente a base compartilhada `SimpleTable`; PAGINATED também reutiliza `PaginationBar`.
- O backend usa a mesma validação de SQL e os adapters read-only do Report Builder.
- Parameters enviados a cada componente são reduzidos às dependências detectadas. Alterar um Parameter não muda a chave de dataset de componentes independentes.
- Sair do nível desmonta as tabelas e aborta os requests do nível anterior. O breadcrumb preserva apenas estado leve: argumentos, filtros, sorting, página, pageSize, extensão virtual conhecida e scroll. Linhas não ficam retidas entre níveis.
- A fila global do Dashboard admite no máximo duas consultas HTTP concorrentes. Cada cache também limita carregamento e deduplica blocos.
- Preview usa endpoints do DRAFT com `dashboards:manter`; Launcher usa exclusivamente definição e endpoints PUBLISHED autorizados.

## TABLE — PAGINATED

| Caso | Resultado | Evidência |
| --- | --- | --- |
| Página 1 | OK | Request `offset=0`, `limit=20`; somente 20 linhas apresentadas. |
| Troca de página | OK | Página seguinte enviou `offset=20`, `limit=20`; falha localizada não manteve linhas da página anterior; retry recuperou a página correta. |
| pageSize | OK | Troca para 50 reiniciou em `offset=0`, `limit=50`; DOM apresentou 50 linhas. |
| Sorting | OK | Campo/direção foram enviados ao backend; o browser não ordenou somente o subconjunto local. |
| Filtros | OK | Filtro tipado foi enviado ao backend; não houve filtragem incompleta no browser. |
| Parameters | OK | Mudança gerou novo dataset somente na TABLE dependente e cancelou a resposta obsoleta. |
| Drill-down | OK | Duplo clique recebeu a linha da página atual e abriu o nível com argumentos tipados. |
| Volume consultado | OK, com observação | A API retorna no máximo `pageSize`. A query de dados usa `pageSize + 1` internamente como sentinela de `hasMore`; PAGINATED também executa `COUNT(*)` e agregações configuradas sobre o conjunto filtrado. Não transfere o dataset completo, mas o COUNT pode examinar muitas linhas no banco. |

O teste PostgreSQL isolado confirmou que a composição de query devolve no máximo 51 registros internos para uma página de 50 em bases de 100, 1.000, 10.000, 50.000 e 100.000 linhas. Tempos observados, incluindo filtro, ordenação, COUNT e agregação, foram respectivamente 2.481 ms no primeiro caso com inicialização fria do PGlite, 10 ms, 27 ms, 85 ms e 202 ms. Esses números não representam produção.

## TABLE — CONTINUOUS

| Caso | Resultado |
| --- | --- |
| Virtualização | OK. `@tanstack/react-virtual` consulta e monta apenas viewport + overscan. |
| DOM proporcional ao total | Não. Foram 23 linhas DOM nos quatro volumes medidos. |
| Próximos blocos | OK. Aproximar o viewport do fim descoberto carrega um bloco e antecipa no máximo um adjacente. |
| Voltar para cima | OK. Bloco expulso é buscado novamente sem alterar a extensão lógica ou causar salto. |
| Cache | OK. Padrão medido: no máximo 8 blocos/800 linhas; configuração é validada e limitada. |
| Requests obsoletos | OK. `AbortController`, geração do cache e descarte de resposta tardia impedem corrupção do dataset atual. |
| Travamento perceptível | Não observado no Chromium headless. A matriz completa do renderer terminou em menos de cinco segundos, mas isso não substitui perfil em hardware de produção. |
| Duplo clique virtualizado | OK. Índice e objeto absolutos da linha foram preservados, inclusive em scroll profundo. |

### Métricas Chromium da tabela compartilhada

Viewport de 400 px, linha estimada de 40 px e overscan 6. Cada medição alterou o total, rolou ao centro e voltou ao topo sem criar um array com o dataset.

| Registros lógicos | Linhas DOM máximas observadas | Commits React | Leituras de linhas | Heap JS após GC |
| ---: | ---: | ---: | ---: | ---: |
| 1.000 | 23 | 4 | 68 | 8.882.840 bytes |
| 10.000 | 23 | 4 | 68 | 9.126.488 bytes |
| 50.000 | 23 | 4 | 68 | 9.381.320 bytes |
| 100.000 | 23 | 4 | 68 | 9.613.320 bytes |

O crescimento entre 1.000 e 100.000 registros lógicos foi aproximadamente 713 KiB e não proporcional ao total. O teste integrado do Dashboard percorreu mais de oito blocos, registrou 25 requests ao longo de carregamento, eviction/reload, Parameters, sorting, filtros, falha/retry, troca de modo e drill-down, mantendo no máximo 8 blocos/800 linhas e menos de 32 linhas DOM.

## Componentes e navegação

| Recurso | Resultado | Observação |
| --- | --- | --- |
| Padrão visual da TABLE | OK | Cabeçalho, células, sticky header/column, loading, empty state, sorting e formatação vêm de `SimpleTable`. |
| Duplicação visual | OK | O Dashboard não contém `<table>` próprio; Designer, execução, catálogo e Launchers usam a tabela compartilhada. |
| Compatibilidade da tabela | OK | Props de virtualização/paginação são opcionais; consumidores sem elas continuam renderizando e ordenando o dataset completo. Build e regressões unitárias passaram. |
| TEXT | OK | Texto estático e `$P{}` funcionam no Designer e execução; conteúdo/Parameters são escapados e estilos passam por allowlist. |
| Levels | OK | Argumentos tipados, obrigatórios e destino são validados no editor, persistência, backend e runtime. |
| `$ROW{}` | OK | UI seleciona Fields; persistência usa estrutura discriminada, sem avaliar expressão ou JavaScript. Campo ausente/tipo incompatível bloqueiam a ação. |
| Breadcrumb | OK | Volta ao estado leve anterior; página e scroll contínuo são restaurados e as linhas visíveis são consultadas novamente. |
| Launchers | OK | Múltiplos itens, `menuKey`, ordem, ícone, keywords e carregamento independente dos Reports foram exercitados em Chromium. |
| Permissões | OK | Backend valida definição direta, blocks, execute, options, níveis e componentes. Há testes com grant, sem grant, admin `id=0`, Launcher/Dashboard inativo e ausência de PUBLISHED. |

## Queries lentas e limites conhecidos

1. PAGINATED executa COUNT e agregações na primeira e nas páginas subsequentes. Isso mantém total exato, mas pode dominar a latência em SQL complexa. A mitigação atual é timeout, filtros, índices/views curadas e logs de duração. Uma evolução futura pode reutilizar total por dataset ou oferecer total aproximado, desde que preserve a semântica de filtros.
2. CONTINUOUS não executa COUNT obrigatório. Usa `LIMIT/OFFSET`; páginas muito distantes podem ficar caras e dados mutáveis podem deslocar linhas entre requests. Keyset permanece evolução condicionada a chave única/ordenação compatível.
3. Cancelar no browser interrompe transporte e ignora respostas, mas não há cancelamento cooperativo garantido da query PostgreSQL já iniciada. O `statement_timeout` limita a execução a 10 segundos por padrão e 30 segundos no máximo.
4. Cache é limitado por TABLE, não por Dashboard. O padrão é 800 linhas/tabela; o máximo configurável é 20 blocos de 500 linhas. Um nível com muitas tabelas configuradas no máximo pode consumir memória relevante, embora nunca cresça sem limite. Recomenda-se manter defaults e reduzir `chunkSize` para linhas largas.
5. O build Web ainda concentra um chunk principal de aproximadamente 3,25 MB (956 KB gzip). É um problema global de code splitting, não crescimento por linhas da TABLE, mas afeta tempo de carregamento inicial.

## Correções realizadas durante a auditoria

- O teste Chromium da `SimpleTable` foi ampliado para medir DOM, commits React, leituras e heap em 1.000, 10.000, 50.000 e 100.000 registros lógicos.
- O teste isolado do `PermissionsController` passou a mockar serviço e guard corretamente. O runtime não foi alterado.

## Validações executadas

- Web Dashboard: 43/43 testes.
- Data Dictionary: 3/3 testes.
- Report Builder presentation: 8/8 testes.
- PostgreSQL isolado para blocos: 6/6 testes.
- API relacionada a Dashboard/permissões: 44/44 testes após a correção do mock.
- Sete cenários Chromium: tabela compartilhada, TABLE integrada, Preview DRAFT, Launcher PUBLISHED/Levels, scroll/breadcrumb, menu dinâmico e editor `$ROW{}`.
- Lint dos arquivos de Dashboard, tabela compartilhada, sidebar e rotas: sem erro ou warning.
- Lint API completo: sem erros; 28 warnings preexistentes fora do Dashboard.
- Build API: concluído.
- Build Web: concluído, com warning de chunk grande.
- Prisma schema: `prisma validate` concluído.

A suíte Jest completa da API encontrou inicialmente 13 testes antigos de definição com dependências Nest não fornecidas; o teste de permissões relacionado foi corrigido. Os 12 restantes são de módulos de centros de custo, lojas, despesas, departamentos e integração Sankhya, não exercitam o Dashboard e continuam como dívida de testes do repositório.

O lint Web global continua falhando por 21 erros e um warning fora dos arquivos do Dashboard/tabela auditados, concentrados em contextos, análises de estoque, páginas fiscais e serviços de notificações. Eles não foram alterados nesta auditoria para evitar uma refatoração lateral.

## Conclusão

Não há bloqueador funcional ou de performance conhecido para a primeira versão dentro dos limites configurados. A TABLE não cresce DOM ou cache proporcionalmente ao dataset e mantém operações remotas por página/bloco. Antes de produção com consultas críticas, ainda é necessário validar planos reais (`EXPLAIN ANALYZE` em ambiente controlado), índices, concorrência do pool e memória com o número real de TABLEs simultâneas.

Gráficos permanecem fora do escopo e não foram adicionados.

## Revisão de funcionamento, espaço e UX — 22/09/2026

### Correções

- Substituído o canvas fixo de 960 px por representação responsiva das 12 colunas existentes, tanto no Designer quanto na execução. Sem alteração de schema ou geometria salva.
- Designer utiliza a altura disponível, com Palette compacta, propriedades recolhíveis e atalho de largura total. Em telas estreitas as propriedades são sobrepostas; o conteúdo não é comprimido por dois painéis fixos.
- Corrigido snap do arraste com zoom: `react-draggable` ajusta a grade antes de converter a escala; a grade de drag agora usa pixels de tela, enquanto a de resize continua usando unidades lógicas. Testado com interações reais em 50%, 75%, 100%, 125% e 150%.
- Corrigidos limites/inteiros de geometria, contraste herdado do Layout, revisão preservada em undo/redo após salvar e limpeza do histórico na troca de DRAFT.
- Uma única TABLE em `x=0`, `y=0`, largura 12 preenche a área restante do Launcher/Preview, sem reduzir a altura mínima configurada. Layouts com vários componentes mantêm posições e alturas.
- Catálogo usa toda a área e criação em modal; configurações/Parameters, Launchers, SQL, filtros de TABLE e Preview não ficam mais abaixo do canvas. O editor de Parameter é renderizado em portal acima do modal de configurações (sem ficar preso atrás dele pelo stacking context do Layout).
- Catálogo/Launchers cancelam leituras obsoletas e oferecem erros/retry locais. Edição de Launcher preserva presets e keywords; confirmação de exclusão acontece no mesmo modal.
- Lookups independentes preservam opções bem-sucedidas quando outro filtro falha. Recolher filtros não refaz consultas. Memoização estabiliza parâmetros e callbacks dos componentes não afetados.
- Paginação restaurada pelo breadcrumb é ajustada à última página válida se os dados diminuírem.
- API verifica `expectedVersionId` também no endpoint legado `execute`, antes de resolver Parameters, e detecta colunas extras não presentes nos Fields salvos. Conflitos de chave e registros ausentes em criação/edição recebem erro HTTP apropriado, sem detalhes Prisma.

### Evidência reproduzível

Os testes de navegador usam componentes reais, CSS gerado da aplicação e transporte simulado; não alteram registros nem consultam VRMASTER. O teste administrativo monta o `Layout` real, incluindo header e sidebar. Os testes anteriores que utilizavam substitutos parciais de classes CSS foram ajustados para usar as regras reais de flex/overflow.

| Cenário | Resultado |
| --- | --- |
| Designer, viewport 1366×768 | Canvas/TABLE com 1268 px de largura; altura disponível 665 px; sem overflow horizontal da página no harness. |
| Designer, viewport 1920×1080 | Canvas/TABLE com 1822 px de largura; altura disponível 977 px. |
| Runtime, viewport 1366 px | TABLE = área útil de 1286 px, sem container central de 960 px. |
| Runtime, viewport 1920 px | TABLE = área útil de 1840 px. |
| Runtime, viewport 390 px | TABLE = área útil de 310 px; colunas largas rolam dentro da tabela, não na página. |
| Interações do Designer | Drag/resize/drop em cinco níveis de zoom; painéis; largura total; busy; salvar/undo/redo; troca de DRAFT aprovados. |
| Administração | Criar/cancelar, salvar DRAFT, Parameter em modal aninhado, editar/ativar/desativar Launcher, confirmação de exclusão e Preview amplo aprovados. |
| Runtime | Requests independentes; filtros recolhíveis sem refetch; lookup com falha isolada; cancelamento por Parameter/nível; breadcrumb e ajuste de página removida aprovados. |
| Shared TABLE | 23 linhas DOM nos cenários de 1.000, 10.000, 50.000 e 100.000 linhas lógicas; 4 commits React por cenário; heap após GC de ~8,88 a ~9,61 MB. |
| Cache integrado | Até 8 blocos/800 linhas na configuração padrão do teste; eviction/reload, filtros/sorting remotos, stale response e duplo clique preservados. |

Comandos (browser scripts executados a partir de `apps/web`):

```powershell
npm --prefix apps/web run test:dashboards
node src/features/dashboard-builder/DashboardDesigner.browser-test.cjs
node src/features/dashboard-builder/DashboardAdmin.browser-test.cjs
node src/features/dashboard-builder/DashboardView.browser-test.cjs
node src/features/dashboard-builder/DashboardExecution.browser-test.cjs
node src/features/dashboard-builder/DashboardScroll.browser-test.cjs
node src/features/dashboard-builder/DashboardTable.browser-test.cjs
node src/features/dashboard-builder/TableProperties.browser-test.cjs
node src/features/dashboard-builder/DashboardMenu.browser-test.cjs
node src/components/table/SimpleTable.browser-test.cjs
```

Validação desta revisão: 47 testes Web de Dashboard aprovados; 45 testes API de Dashboard aprovados. Build API (incluindo Prisma generate) e build Web aprovados; lint direcionado Web/API aprovado. Lint API completo: zero erros e 28 warnings anteriores. Build Web mantém warning de chunk grande (~3,30 MB / 970 KB gzip).

A suíte API completa terminou com **644 testes aprovados, 13 ignorados e 12 falhas** nos testes legados de definição de providers dos módulos de centros de custo, comparativo, lojas, despesas, departamentos e Sankhya. O lint Web global mantém **21 erros e 1 warning fora do Dashboard**, nos mesmos componentes/contextos/páginas já registrados acima. Não foram feitas refatorações laterais para ocultar esses resultados.

Limites: não houve ensaio autenticado com dados reais de produção/VRMASTER nem benchmark de SQL real nesta revisão. Permanecem as ressalvas de OFFSET, concorrência e isolamento por loja descritas anteriormente. Não foram adicionados gráficos, novos tipos de componente, dependências ou migrations. A POC não foi alterada.

## Complemento — TABLE e filtros (23/09/2026)

Atualização posterior de XLSX: substituído o teto de 10 mil linhas pela capacidade de uma planilha Excel (1.048.575 registros e cabeçalho). O caminho XLSX agora usa cursor read-only em snapshot consistente, lotes de mil registros, writer incremental e arquivo temporário, com rollback/limpeza em erro ou cancelamento. PDF mantém limites anteriores. Teste automatizado exporta/reabre 11.000 linhas × 22 colunas (>20 MiB de conteúdo); testes de cursor cobrem binds, snapshot, lotes, rollback e cancelamento. As quatro suites direcionadas passaram com 57 testes; build API aprovado. Não há migration.

Implementados: cabeçalhos com filtros distintos incrementais/virtualizados; exportações backend XLSX/PDF; larguras livres sem normalização; zebra sutil na base compartilhada; filtros de Parameters em modal; fonte SQL VALUE/LABEL além do Dicionário. Documentação de contratos e limites em `dashboard-builder.md`.

Validações executadas nesta continuação:

- 47 testes unitários Web Dashboard e 31 Report Builder aprovados.
- 17 suites/168 testes API Dashboard, Report Builder e Data Sources aprovados, incluindo autorização dos novos endpoints, binds dos filtros, aliases SQL, seleção validada e exportação.
- Chromium: DashboardTableControls, DashboardTable, DashboardExecution, DashboardView, DashboardScroll e SimpleTable aprovados. Transporte simulado; componentes/CSS reais.
- Filtros distintos: consulta sob demanda, cache de até 400 valores, menos de 25 opções DOM, retorno a blocos descartados, nulo, seleção global, pesquisa e cancelamento ao fechar.
- TABLE compartilhada: 23 linhas DOM e 4 commits nos cenários de 1.000/10.000/50.000/100.000 linhas lógicas. Heap após GC aproximadamente 8,9–9,7 MB no harness; não é garantia de memória total com dados reais.
- Resize acima de 1.500 px e persistência após página/remontagem; scroll XY interno sem overflow da página. Corrigida área de arraste antes parcialmente encoberta pelo cabeçalho seguinte.
- Modal de filtros: cancelar não consulta; aplicar atualiza dependentes; requisições antigas canceladas; editar e apagar pesquisa rapidamente não deixa lookup preso no loading.
- Exportações: requisições backend sem offset/limit da tela, filtros/versão/larguras enviados; erros explícitos não geram arquivo parcial. Teste de controles ajustado para carregar SVG `?raw` como no Vite, evitando um falso clique sobre outro botão no harness.
- Builds API (com Prisma generate) e Web aprovados. Lint direcionado aprovado. Lint API global: zero erros/28 avisos anteriores. Web global: 21 erros/1 aviso preexistentes fora do escopo. Warning de bundle Web grande permanece.

Não houve ensaio autenticado com VRMASTER/PostgreSQL de produção. Os limites de exportação e de busca de opções são intencionais para conter memória; SQL de opções não possui Parameters nesta versão nem infere automaticamente ACL por loja. A opção Data Dictionary preserva essa semântica. Nenhuma migration ou alteração da POC nesta revisão.
