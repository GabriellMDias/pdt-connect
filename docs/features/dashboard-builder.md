# Construtor de Dashboards — fundação

## Escopo

Primeira versão com TABLE e TEXT, níveis ordenados com drill-down, autoria, DRAFT/PUBLISHED, Parameters, Fields, Launchers, permissões dinâmicas e Designer visual. A inspiração é a composição de componentes BI; esta etapa não implementa gráficos, scheduler ou exportação de dashboards.

## Designer visual

O DRAFT possui toolbar, Palette, canvas e painel de propriedades. Cada nível mantém seu próprio conjunto de componentes e geometria (`x` e `width` na grade de 12 colunas; `y` e `height` em pixels com snap de 10 px). Drag, resize, desfazer e refazer alteram o estado local até a ação **Salvar**.

Os componentes iniciais são `TABLE` e `TEXT`. A tabela exibida no Designer e na execução usa o `SimpleTable` compartilhado do PDT Connect; não existe uma implementação visual paralela. A publicação clona a geometria do DRAFT para um snapshot PUBLISHED.

### Aproveitamento de espaço e configuração

Desde a revisão de 22/09/2026, as 12 colunas ocupam a largura disponível do workspace, sem o antigo limite centralizado de 960 px. Abrir/fechar painéis ou redimensionar a janela muda somente a representação em pixels, não o layout persistido. O canvas utiliza a altura disponível e cresce quando há componentes abaixo dela. Zoom (50–150%) é apenas visual; drag, resize e drop continuam gravando colunas e pixels lógicos.

- A Palette inicia compacta e o painel de propriedades pode ser aberto/recolhido. Em telas menores, as propriedades sobrepõem o canvas sem comprimi-lo em uma faixa estreita.
- Para uma tabela ocupar a largura toda, selecione-a, abra **Propriedades** e use **Largura total** (`x=0`, `width=12`). Tabelas novas já têm largura de 12 colunas.
- Quando o nível tem somente essa tabela, em `y=0`, a execução ocupa também a altura restante da tela, respeitando a altura salva como mínimo. Com vários componentes, são preservados suas posições e alturas; não há reflow automático nem mudança da ordem.
- **Configurações** reúne metadados e Parameters em modal; **Launchers** abre a administração dos itens de menu. **Prévia** salva o DRAFT e abre uma área ampla, sem empurrar o Designer para fora da tela.
- **Editar SQL** abre o Monaco em modal amplo. Detecção de Fields continua usando a fonte, SQL, Parameters e argumentos do nível no backend real.
- Na execução, o painel de filtros globais pode ser recolhido; não existe painel vazio quando não há Parameters. Filtros próprios de cada TABLE são editados em modal.
- Lookups carregam independentemente: erro em um Parameter não descarta as opções dos outros. Falhas de carregamento exibem tentativa novamente no contexto afetado.

O histórico de desfazer/refazer preserva a revisão atual após salvar e é reiniciado quando a publicação cria outro DRAFT. Os valores de geometria são limitados ao contrato do backend. Esta revisão não exige migration nem recriação de Dashboards publicados. As alturas continuam em pixels, portanto uma altura mínima grande configurada pelo autor ainda pode gerar rolagem vertical.

## Reuso do PDT Connect

| Responsabilidade | Implementação reutilizada |
| --- | --- |
| VRMASTER/PDT_CONNECT | `ReportDataSourceRegistry` e adapters PostgreSQL existentes |
| SQL e binds | `ReportSqlService`, inclusive parser, read-only, timeout e limites |
| Parameters/defaults/options/lojas | `ReportParametersService` |
| Tipos de Fields | `report-field-types.ts`, extraído do controller de relatórios |
| Dicionário curado | `DataDictionaryEntity`/Fields existentes e `MetadataDialog` |
| Formulário de execução | `ParameterInput` existente do Report Builder |
| Menu | Mesma montagem por `menuKey`, ícones e destinos permitidos |
| Autorização | JWT, `PermissionsGuard`, catálogo `Permission` e `UserPermission` |
| Tabela | `SimpleTable` e `PaginationBar` existentes |
| Identidade visual | `Layout`, inputs, selects, botões, toast e modal de confirmação existentes |

Não há import, conexão ou dependência de runtime da POC. Nenhum arquivo da POC foi alterado.

## Modelo

```mermaid
erDiagram
  Dashboard ||--o{ DashboardVersion : versions
  DashboardVersion ||--|{ DashboardLevel : levels
  DashboardLevel ||--o{ DashboardComponent : components
  Dashboard ||--o{ DashboardLauncher : launchers
```

- `Dashboard`: UUID, chave imutável, nome/descrição, fonte, ativo e controle de acesso.
- `DashboardVersion`: número, revisão otimista, status, Parameters e datas. Publicações anteriores são preservadas.
- `DashboardLevel`: chave estável dentro da versão, nome, ordem e `arguments` JSON tipado. O primeiro nível é a entrada; eventos configurados em TABLE definem o destino e o mapeamento da linha para os argumentos declarados.
- `DashboardComponent`: chave por nível, tipo TABLE/TEXT, título, ordem, geometria (`x`, `y`, `width`, `height`), SQL/texto, metadata de Fields, `dataSource` opcional (herda a fonte do Dashboard), `tableConfig`, `textConfig` e `events` persistidos no snapshot.
- `DashboardLauncher`: destino estável de menu, label, ícone permitido, ordem, enabled, keywords e preset opcional.

Levels e Components são normalizados e pertencem ao snapshot da versão. As chaves lógicas são copiadas na publicação; os IDs físicos do novo DRAFT são próprios. O enum de componente é o ponto de extensão: novos tipos exigirão validação e renderer próprios, sem simular suporte antes disso.

## DRAFT e PUBLISHED

Criar um Dashboard cria um DRAFT e nível Principal. Salvar requer `revision` atual. Save e Publish disputam a mesma linha dentro de transação; conflitos retornam 409.

Publish bloqueia a revisão, valida o snapshot, marca PUBLISHED e clona um novo DRAFT em uma única transação. Um índice parcial garante no máximo um DRAFT por Dashboard. A versão publicada anterior não é editada.

Runtime usa a última versão PUBLISHED e nunca recebe a SQL no payload de definição. Se houver publicação entre a definição e a execução, o frontend exige recarga, evitando combinar resultados de snapshots diferentes.

## Parameters

Parameters pertencem ao `DashboardVersion` e são compartilhados por todos os níveis e componentes daquele snapshot. O editor reutiliza o `MetadataDialog` do Report Builder, com parâmetros manuais, opções estáticas e selects/multiSelect baseados no Data Dictionary. Os tipos disponíveis incluem texto, inteiro, decimal, boolean, data e período de datas; os tipos adicionais já suportados pelo Report Builder permanecem compatíveis.

Um parâmetro de Data Dictionary deve ser `select` ou `multiSelect` e referencia Entity, `valueField` e `displayField` ativos. Options e valores enviados são validados novamente no backend. Quando a entidade representa Store/Loja e a permissão dinâmica usa escopo por loja, `ReportParametersService` limita as opções aos grants do usuário e recusa IDs de lojas não autorizadas. Admin `id=0` preserva o bypass global.

Períodos são valores estruturados `{ start, end }`, nunca strings mágicas. Na SQL, um parâmetro `period` é usado como `:period_start` e `:period_end`; ambos são convertidos e enviados por bind PostgreSQL. Usar `:period` diretamente ou informar datas inválidas/invertidas retorna erro claro.

Na execução, os filtros ficam no topo. A primeira consulta ocorre em **Aplicar filtros** para evitar executar SQL com campos obrigatórios vazios. Cada TABLE possui seu próprio loading, erro, cancelamento e dataset: uma consulta lenta não impede que outras apareçam. Depois disso, alterar um filtro atualiza automaticamente somente TABLEs cuja SQL referencia o Parameter; componentes sem essa dependência mantêm dataset, paginação e cache. **Atualizar todos** continua disponível para recarregar explicitamente o nível. TEXT resolve apenas os Parameters que referencia com `$P{nome}` e não executa SQL.

## Níveis e Level Arguments

Cada nível de detalhe pode declarar até 30 argumentos com `name`, `type` e `required`. O nível Principal não recebe argumentos e não pode ser excluído; seus filtros são Parameters globais. Os nomes seguem o mesmo formato seguro dos Parameters (`[A-Za-z_][A-Za-z0-9_]*`), são únicos no nível e não podem colidir com um Parameter global. Os tipos iniciais são texto, inteiro, decimal, boolean, data, data/hora, hora e UUID. Argumentos pertencem ao snapshot DRAFT/PUBLISHED e não são filtros globais.

Na execução, o primeiro nível é aberto como raiz. Ao dar duplo clique — ou pressionar Enter com a linha focada — em uma TABLE com evento configurado, o runtime abre o nível escolhido e copia somente os Fields mapeados da linha para os argumentos declarados pelo destino. A navegação é interrompida com mensagem clara se faltar argumento obrigatório ou houver valor incompatível. Um breadcrumb mantém o caminho visitado e permite voltar sem perder argumentos, filtros locais, ordenação, página e posição de scroll da tabela. O estado guardado por entrada do breadcrumb é somente de navegação: as linhas são descartadas ao sair e consultadas novamente ao voltar. Níveis removidos do caminho perdem esse estado. Alterar um filtro global volta ao nível Principal, evitando reaproveitar uma linha pertencente a outro conjunto filtrado.

Exemplo: o nível de detalhe declara `id_loja: integer, required`. A TABLE do Principal retorna `id_loja`; sua linha `id_loja = 3` abre o detalhe, cuja SQL pode usar `WHERE id_loja = :id_loja`. O backend combina somente as definições globais e os argumentos declarados pelo nível corrente, valida/converte o valor pelo `ReportParametersService` e o envia ao PostgreSQL como bind. SQL, TEXT e detecção de Fields reconhecem esses argumentos; o Designer usa amostras tipadas apenas para executar a consulta de detecção.

Componentes legados sem `events` continuam abrindo implicitamente o próximo nível por `sortOrder` e mapeando Fields de mesmo nome, até serem configurados ou desativados no Designer. Componentes novos começam com `events=[]` e não navegam sem configuração. Não há retorno de valores do filho ao pai. Level Arguments validam contrato e tipo, mas não provam criptograficamente que o valor veio de uma linha anterior: a autorização do Launcher continua obrigatória, e isolamento de linhas/lojas em SQL arbitrária deve ser garantido por Parameter de loja validado, views curadas ou RLS no banco.

## TABLE

### Análise da base existente

Antes desta etapa, `SimpleTable` renderizava todas as linhas recebidas e ordenava localmente com cópia estável do array; o Dashboard recebia até 2.000 registros e usava `pagination` para recortar esse conjunto no browser. Os filtros pertenciam às telas consumidoras. A base já oferecia `disableLocalSort`, sorting controlado, callbacks de seleção/duplo clique/teclado, resize, formatação por `cell`, rodapé e empty/loading. Isso permitiu acrescentar um provedor opcional de índices virtuais mantendo a mesma estrutura visual. A prop de paginação local foi preservada para consumidores existentes, mas não é utilizada pelo TABLE remoto.

### Modos de consulta

O TABLE usa `SimpleTable` e `PaginationBar`. O Designer permite escolher a fonte por componente, SQL parametrizada, Fields detectados e colunas (campo, título, visibilidade, ordem, largura, alinhamento, formato, ordenação, fixação à esquerda e agregação opcional). Os parâmetros utilizados são identificados pelo parser do backend; o formulário de valores continua compartilhado com o Report Builder/Data Dictionary.

**Paginação (`PAGINATED`):** o browser requisita somente a página solicitada. `offset`, `limit`, filtros e ordenação são enviados ao backend. O servidor consulta a página e o total filtrado; `SimpleTable` recebe somente essas linhas, com sorting local desativado e sem slice local. Tamanho padrão e opções de tamanho pertencem ao componente (limite de 500 por resposta).

**Rolagem contínua (`CONTINUOUS`):** TanStack Virtual foi integrado de forma opcional à `SimpleTable`. A mesma renderização de cabeçalhos/células/linhas recebe apenas os índices visíveis e overscan; duas linhas espaçadoras preservam a altura lógica. Não se cria array com todas as linhas. A prop `virtualRows` é aditiva: telas antigas continuam usando seus dados, callbacks e sorting atuais. A base suporta linhas de altura fixa ou medidas; o Dashboard usa altura fixa configurável para permitir descarte/releitura sem mudanças de altura. No último nível, colunas longas mantêm o preview de conteúdo por duplo clique.

`DashboardBlockCache` guarda blocos em um `Map`, carrega até duas requisições por cache e antecipa no máximo um bloco adjacente. O cache padrão é de 8 blocos de 100 linhas; blocos distantes são descartados, preservando os visíveis e o alcance do scroll. Ao retornar pelo breadcrumb, apenas a extensão lógica conhecida da rolagem é restaurada; não se retêm blocos de linhas do nível anterior, e a região visível é buscada novamente sem reler todo o prefixo. A fila global da UI limita todas as tabelas a duas requisições HTTP simultâneas. Erros ficam no componente, com retry explícito; carregar novos blocos não remove as linhas já visíveis.

O modo contínuo não consulta `COUNT(*)`. A resposta informa `hasMore` usando uma linha extra interna. Agregações são opcionais e representam todo o resultado filtrado; são consultadas no primeiro bloco/página e mantidas no cliente. A opção explícita de agregação `count` naturalmente conta os valores da coluna, mas não é necessária para rolar.

Sorting e filtros são aplicados no servidor. Trocar sorting, filtro, parâmetros, nível, atualização manual ou desmontar a tela aborta requests antigos, descarta o cache correspondente e reinicia a posição. A versão esperada acompanha cada request para evitar mistura após publicação. `AbortController` cancela transporte/resposta; uma SQL que já iniciou no PostgreSQL permanece limitada pelo timeout e pelos pools existentes.

### Ordenação e estratégia de consulta

Esta versão usa `OFFSET/LIMIT` para SQL arbitrária. A SQL original passa pelo parser central; uma consulta externa aplica apenas campos presentes nos Fields salvos, com identifiers escapados e valores de filtro/limites por bind. A SQL original não é reescrita por substituição de texto.

Rolagem contínua exige um **campo de ordenação estável** selecionado pelo autor (preferencialmente único e não nulo, como um ID). O campo configurado define a ordenação externa e também desempata sorting escolhido pelo usuário. O Designer avisa quando ele está ausente. A unicidade não é inferida de SQL arbitrária: é responsabilidade do autor fornecer uma chave realmente única. No modo paginado o campo é recomendado; sem ele não há garantia de ordem entre requests.

Keyset foi avaliado e permanece para evolução: queries arbitrárias podem agrupar, juntar e duplicar chaves, e ordenar por colunas diferentes da chave. Habilitar um cursor sem essas garantias produziria perdas/duplicações. OFFSET continua sujeito a maior custo em páginas distantes e a deslocamentos se a origem for alterada durante a navegação. Não há snapshot transacional persistente entre requests. Para consultas grandes, usar views curadas, índices apropriados e parâmetros restritivos.

### Configurações e limites

| Opção | Padrão | Limite |
| --- | --- | --- |
| pageSize / opções | 20 / 20, 50, 100 | 1–500 |
| chunkSize | 100 | 50–500 |
| overscan | 6 | 0–30 linhas |
| preloadThreshold | 20 | 0–100; efetivo menor que um bloco |
| maxCachedChunks | 8 | 8–20 |
| rowHeight | 40 px | 28–100 px |
| offset | 0 | 10.000.000 |

Formatação usa o `cell` hook padrão com formatadores `Intl` memoizados por coluna: números pt-BR, datas, moeda BRL e percentual. Exportação integral não é oferecida para blocos/virtualização, pois as linhas em cache não representam todo o resultado. Os callbacks de seleção, teclado e duplo clique da base são usados pela navegação entre níveis nos modos paginado e contínuo. Quando há evento configurado, o duplo clique da célula é reservado ao drill-down.

### Eventos da TABLE

Na aba **Eventos**, configure `Double Click Row` → `Open Dashboard Level`. Escolha um nível posterior e selecione, para cada argumento de destino, um Field detectado na consulta. A interface apresenta o mapeamento como `$ROW{nome_do_field}`; a persistência usa `{ source: "ROW_FIELD", fieldName }`, não uma expressão executável. É possível mapear nomes diferentes, por exemplo `id_loja` ← `$ROW{loja_codigo}`. O editor aponta argumentos obrigatórios sem mapeamento, Fields removidos após nova detecção e tipos incompatíveis; o backend repete essas validações ao salvar e publicar. Valores de linha incompatíveis em tempo de execução impedem a navegação e exibem erro, sem enviar uma consulta inválida ao nível de destino.

O contrato usa `eventType` e `action.type` discriminados, mas só aceita esse par nesta versão. `single click`, botão, link, atualização de componente, URL e Report não estão habilitados. Cada TABLE aceita um evento. `events=[]` desativa o duplo clique; `events=null` preserva apenas o comportamento legado de ir para o próximo nível com Fields de mesmo nome. Eventos não executam JavaScript ou URLs fornecidas pelo usuário.

## TEXT

O componente TEXT usa o mesmo renderer no canvas do Designer, Preview DRAFT e execução PUBLISHED. O conteúdo aceita texto estático e substituições exatas no formato `$P{nome}`. No Designer, a substituição usa `sampleValue` ou `defaultValue`; na execução usa o valor atual do formulário, inclusive presets do Launcher. Valores multiSelect são apresentados separados por vírgula. Referências a Parameters inexistentes, `$F{}`/`$V{}` e expressões incompletas impedem salvar/publicar; não há `eval`, JavaScript ou mecanismo de templates executável.

O painel permite fonte por allowlist, tamanho de 8 a 96 px, negrito, itálico, cor, alinhamento, background transparente ou cor, padding e borda (largura, estilo, cor e raio). A configuração é normalizada no backend antes de persistir e ao clonar o novo DRAFT. Conteúdo e valores são renderizados como text node do React: HTML como `<script>` ou `<img>` aparece literalmente e nunca é interpretado. A primeira versão não aceita `$F{}` nem consulta própria no TEXT; o contrato permanece isolado para acrescentar valores de query futuramente sem mudar a sintaxe de Parameters.

## Segurança e limites

- SQL usa o parser e binds do Report Builder.
- Sample: até 100 linhas; bloco: até 500 linhas (+1 interna para hasMore); timeout padrão de consulta em blocos: 10 segundos, máximo configurável de 30 segundos. O endpoint legado `/execute` mantém seu limite de 2.000 e não alimenta o novo TABLE.
- Resultado: orçamento de 5 MB verificado após a leitura pelo driver.
- Até 10 níveis, 20 componentes por nível, 30 Parameters e 100 Fields por componente.
- Snapshot limitado a 256 KB, com validação de DTOs aninhados e metadata.
- Requests de tabelas limitados globalmente a dois simultâneos na UI; SQL também respeita limites dos pools read-only existentes. Não há consultas periódicas automáticas.
- Logs registram IDs, usuário, duração e quantidade; não registram SQL, dados ou valores dos Parameters.
- Erros inesperados do driver são sanitizados.

As configurações de fontes read-only são as mesmas do Report Builder (`REPORT_*_DATABASE_URL`, `REPORT_REQUIRE_READ_ONLY_DB_ROLE`). As limitações já registradas na auditoria de segurança permanecem: roles devem ser dedicadas/read-only, e validação de Parameter Loja não prova que SQL arbitrária filtra todas as lojas. Autores de SQL precisam ser administradores confiáveis; RLS/views curadas continuam necessárias para isolamento estrito. O orçamento de bytes posterior ao driver não é streaming.

## Permissões e menu

- `dashboards:consultar`: catálogo;
- `dashboards:manter`: criar/editar, sample, Preview DRAFT e Launchers;
- `dashboards:publicar`: publicar;
- `dashboards:execute:<UUID>`: permissão dinâmica de execução na categoria Dashboards.

O padrão é `controlAccess=true`. Sem controle, qualquer usuário autenticado pode executar o Dashboard publicado. Admin `id=0` mantém bypass de permissão, mas Dashboard/Launcher inativo e ausência de PUBLISHED continuam indisponíveis.

Renomear preserva o código da permissão; desativar/excluir logicamente desativa a permissão. Reativar restaura a mesma chave/grants. O menu filtra por autorização, ativo e publicado. Deep link, execução e options fazem verificação independente no backend.

Os destinos e ícones são os mesmos aceitos pelo Report Builder. O editor de Dashboard permite zero, um ou vários Launchers, cada um com label, destino `parentMenuKey`, ícone, ordem e estado; pode ativar/desativar ou excluir individualmente. O seletor compartilhado alcança grupos estáticos em qualquer nível e permite criar seções personalizadas, inclusive no menu principal. Essas seções são persistidas em `LauncherMenuSection` e também podem receber Launchers de Reports. A rota genérica `/dashboards/run/:launcherId` é registrada uma única vez em `protectedRoutes.tsx`. A integração continua híbrida: as páginas estáticas permanecem nesse arquivo, enquanto os Launchers de Reports e Dashboards são carregados em paralelo e mesclados pela mesma função de menu, ordenados por `sortOrder` dentro de cada `menuKey`. Falha ao buscar um dos catálogos não remove os itens disponíveis do outro.

Permissões dinâmicas usam a chave estável `dashboards:execute:<UUID>` e aparecem na categoria **Dashboards** com o nome atual como label. Alterar o nome não troca a chave; desativar o Dashboard ou `controlAccess` desativa a entrada do catálogo sem apagar os grants. Com `controlAccess=false`, basta autenticação para usar a versão PUBLISHED; com `true`, a API exige a permissão dinâmica independentemente da presença do item no menu. Admin `id=0` mantém bypass da permissão, mas não de Launcher/Dashboard desativado ou ausência de versão PUBLISHED. Definição, options, consulta em blocos e execução de componentes passam pelo mesmo carregamento/autorização do Launcher; níveis e componentes inexistentes retornam 404 antes da SQL.

## Páginas e uso

1. **Configurações > Construtor de Dashboards** (`/configuracoes/dashboards`): criar com nome, chave e fonte.
2. **Designer** (`/configuracoes/dashboards/:id/editor`): ajustar metadata e Parameters; criar níveis e declarar os argumentos recebidos por cada nível; arrastar TABLE/TEXT da Palette; posicionar e redimensionar no canvas; editar no painel de propriedades; usar desfazer/refazer.
3. No TABLE, editar SQL no Monaco usando `:parametro`; preencher valores de amostra no editor de Parameter; executar amostra/detectar Fields e ajustar labels/formatos/visibilidade.
   Escolher **Paginação** ou **Rolagem contínua**, configurar tamanhos e selecionar uma chave estável para a rolagem. Ordenação e filtros durante a execução consultam o backend novamente.
4. Na aba **Eventos** da TABLE, escolher o nível de destino e mapear seus argumentos para Fields da linha. Salvar e abrir Preview DRAFT; usar Atualizar para executar o Principal e dar duplo clique numa linha para navegar ao destino configurado.
5. Publicar. Criar Launcher escolhendo destino, ícone e ordem.
6. Conceder a permissão dinâmica na tela atual de permissões.
7. Abrir o Launcher pelo menu ou `/dashboards/run/:launcherId`.

Keywords e presets são suportados pela API. Nesta fundação o editor de Launcher mantém esses valores existentes, mas não oferece formulário para criá-los. Não há editor de SQL nos Launchers.

O [contrato compartilhado de seções de menu](../api/launcher-menu.md) registra destinos, permissões de manutenção, hierarquia e exclusão. A seção não substitui a autorização de execução do dashboard.

## Endpoints (prefixo `/api`)

| Método | Caminho | Uso |
| --- | --- | --- |
| GET/POST | `/dashboards` | Catálogo/criação |
| PATCH/DELETE | `/dashboards/:id` | Metadata/exclusão lógica |
| GET/PATCH | `/dashboards/:id/draft` | Ler/salvar DRAFT |
| POST | `/dashboards/:id/publish` | Publicar com revisão |
| POST | `/dashboards/:id/query` | Sample e detecção de Fields; aceita `levelKey` para resolver Level Arguments |
| GET | `/dashboards/:id/draft/parameters/:name/options` | Options DRAFT |
| POST | `/dashboards/:id/draft/levels/:level/components/:component/execute` | Preview de componente |
| POST | `/dashboards/:id/draft/levels/:level/components/:component/blocks` | Página/bloco do DRAFT |
| GET/POST | `/dashboards/:id/launchers` | Listar/criar Launchers |
| PATCH/DELETE | `/dashboards/:id/launchers/:launcherId` | Alterar/excluir Launcher |
| GET | `/dashboard-runtime/menu` | Itens autorizados |
| GET | `/dashboard-runtime/launchers/:id` | Definição PUBLISHED |
| GET | `/dashboard-runtime/launchers/:id/parameters/:name/options` | Options autorizadas |
| POST | `/dashboard-runtime/launchers/:id/levels/:level/components/:component/execute` | Executar snapshot publicado |
| POST | `/dashboard-runtime/launchers/:id/levels/:level/components/:component/blocks` | Página/bloco PUBLISHED autorizado |

## Migration e implantação

`20260921010000_dashboard_builder_foundation` cria as cinco tabelas, enums, índices, chave parcial de DRAFT e permissões estáticas. `20260921020000_dashboard_visual_designer` adiciona geometria. `20260921030000_dashboard_table_blocks` adiciona fonte opcional por componente e `tableConfig` JSON com default vazio. `20260921040000_dashboard_text_component` adiciona `textConfig` JSON com default vazio. `20260921050000_dashboard_level_arguments` adiciona o JSON `arguments` com default `[]`. `20260921060000_dashboard_component_events` adiciona `events` JSONB nullable aos componentes; `NULL` preserva a navegação implícita dos snapshots existentes. O catálogo de seed também foi atualizado.

A migration foi criada, não aplicada automaticamente ao banco configurado. Antes de usar as páginas, executar o fluxo normal de deploy de migrations e reiniciar a API com o Prisma Client gerado. Não é necessário modificar o schema físico de VRMASTER.

## Validação

Validação final desta etapa em 21/09/2026 inclui testes de contrato/mapeamento de Level Arguments, bind tipado no backend e duplo clique real em Chromium nos modos paginado e contínuo, além das suítes anteriores de Dashboard, Parameters, TEXT, SQL em blocos, parser compartilhado e adapter read-only. O Web mantém o aviso preexistente de bundle acima de 500 kB.

A aba Eventos foi validada com testes de mapeamento tipado, argumento obrigatório, Field inexistente/incompatível, ação/destino não suportados, preservação no clone PUBLISHED→DRAFT e dois cenários Chromium: edição do evento com seletor de Fields e execução PUBLISHED com `$ROW{loja_codigo}` → `id_loja`. O teste do editor usa dados simulados; a migration não foi aplicada em ambiente real nesta validação.

A integração de Launchers foi coberta por testes de permissão dinâmica estável, renomeação/desativação no catálogo, múltiplos destinos, usuário com e sem grant, admin `id=0`, acesso direto negado, parâmetros e níveis inexistentes. O menu compartilhado foi exercitado em Chromium com Reports e Dashboards em diferentes `menuKey`, inclusive resposta lenta de uma das APIs sem atrasar os itens da outra. Estes testes usam mocks; não substituem ensaio autenticado contra banco e menu de produção.

Lint direcionado da API/Web, Prisma validate/generate e builds completos da API/Web passaram após as correções finais.

O lint global do Web ainda falha em 21 erros e 1 aviso preexistentes fora do Dashboard (principalmente `no-explicit-any`). A suíte completa da API teve 100 suites/580 testes aprovados, mas 13 testes legados de controllers/services falham por dependências não providas em seus módulos de teste (`PrismaService`, `PgService` ou `HttpService`). Nenhuma dessas falhas ocorreu nos testes direcionados desta etapa.

- Testes API: autorização positiva/negativa/admin, deep link indisponível, isolamento PUBLISHED, preset, revisão concorrente, publicação/clonagem, Fields inconsistentes, truncamento e SQL maliciosa.
- Testes React da `SimpleTable`: ordenar antes de paginar, preservar consumidores sem paginação, empty state e escaping de HTML.
- Comando da tabela: `pnpm --filter "./apps/web" run test:dashboards`.
- Cenários de cache/renderização: 100, 1.000, 10.000, 50.000 e 100.000 linhas. Teste da base em Chromium com 100.000 índices e scroll na linha 50.000 manteve até 26 linhas renderizadas no viewport de teste (400 px, overscan 6); valida também seleção, duplo clique, resize, reset e alturas variáveis.
- Teste integrado do TABLE sob React StrictMode: até 8 blocos/800 linhas retidos na configuração padrão testada, releitura ao voltar, filtros/sorting enviados ao backend, parâmetros, respostas atrasadas ignoradas, cancelamento ao desmontar, paginação de servidor sem slice local, falha/retry da segunda página sem apresentar linhas da primeira e preservação de agregados.
- A partir de `apps/web`: `node src/components/table/SimpleTable.browser-test.cjs`, `node src/features/dashboard-builder/DashboardTable.browser-test.cjs`, `node src/features/dashboard-builder/DashboardView.browser-test.cjs`, `node src/features/dashboard-builder/DashboardExecution.browser-test.cjs` e `node src/features/dashboard-builder/DashboardScroll.browser-test.cjs`. Usam o Chromium/Puppeteer já disponível na API, fecham o browser em `finally` e não acessam aplicações/bancos reais. Cobrem Preview DRAFT com componentes independentes e cancelamento seletivo, Launcher PUBLISHED com retorno à página anterior e rolagem contínua restaurada pelo breadcrumb.
- A suíte usa esbuild já instalado com Vite para compilar testes React; a virtualização utiliza `@tanstack/react-virtual` como dependência de runtime.

Não foi aplicado schema em produção nem executado ensaio autenticado contra VRMASTER real nesta etapa. O cache implementado é local, por dataset; não existe cache compartilhado de resultados no servidor. Histórico persistido de execuções, outros tipos de evento/ação e gráficos ficam para etapas posteriores.

## Tabelas, filtros e exportação — revisão de 23/09/2026

- TABLE reutiliza `SimpleTable` e `ExportButtons`, com zebra discreta. As larguras redimensionadas são mantidas ao paginar, ordenar, filtrar e voltar pelo breadcrumb; não são comprimidas para caber na viewport. Rolagem vertical/horizontal fica dentro da tabela. Uma TABLE configurada com largura total aproveita a área útil do Dashboard.
- **Filtros** abre modal com os Parameters em sequência. Cancelar não altera a execução; **Aplicar** confirma os valores. **Atualizar** recarrega os componentes. Alterar um Parameter preserva componentes que não dependem dele.
- Cada cabeçalho tem seu filtro com busca, múltipla seleção e **Selecionar todos**. Valores distintos são consultados somente ao abrir o popover, em blocos de 50, com virtualização e cache LRU de até 8 blocos/400 valores. A busca e os demais filtros são enviados ao servidor; o filtro da própria coluna é excluído da consulta de seus valores distintos.
- Selecionar todos representa todo o domínio, sem carregá-lo. Desmarcar valores usa `notIn`; seleção explícita usa `in`. Valores nulos são suportados. Há limite de 1.000 inclusões/exclusões. A busca restringe a lista exibida, não redefine o significado de selecionar todos.
- **Excel/PDF** exportam o resultado filtrado e ordenado no servidor, não apenas as linhas carregadas. O servidor aplica autenticação, permissão, Parameters, versão e validação de Fields iguais às consultas. XLSX aceita até **1.048.575 registros mais o cabeçalho**, respeitando 32.767 caracteres por célula; não possui os antigos tetos de 10.000 linhas, 200.000 células ou 20 MiB. A consulta usa cursor PostgreSQL em transação read-only/repeatable-read, lotes de 1.000 e escrita incremental ExcelJS em arquivo temporário privado, servido apenas após conclusão. O arquivo é removido ao fechar o download, ou em falha/cancelamento; queda abrupta do processo pode exigir limpeza operacional da pasta temporária. Permanecem proteções operacionais: duas gerações simultâneas por instância, 30 segundos por comando SQL e 15 minutos para consumir o cursor, além de espaço livre em disco. O navegador recebe o arquivo final como Blob (não as linhas JSON). **PDF permanece limitado a 10.000 linhas/40.000 células/20 MiB**, com Chromium central protegido e divisões horizontais para colunas largas. Exceder um limite gera erro explícito, nunca exportação silenciosamente truncada.

### Parameters com fonte SQL

No editor de Parameter do Dashboard, Seleção única/múltipla pode usar **Consulta SQL**, escolhendo VRMASTER ou PDT_CONNECT. A SQL deve retornar exatamente duas colunas `VALUE` e `LABEL` (aliases sem distinção de maiúsculas/minúsculas):

```sql
SELECT id AS VALUE, nome AS LABEL FROM public.categoria ORDER BY nome, id
```

A consulta passa pelo parser central e conexão read-only. A primeira versão não aceita Parameters na SQL de opções. A API pagina/busca opções e revalida os valores selecionados antes da execução. O dropdown usa o MultiSelect compartilhado, com carregamento sob demanda, cancelamento e até 500 opções por busca; refine a pesquisa para localizar outros registros. Selecionar carregadas não seleciona silenciosamente registros que o usuário não viu.

**Loja:** a fonte Data Dictionary mantém o vínculo semântico/restrição por loja. Para opções SQL cujo VALUE é o ID de loja, marque **VALUE representa o ID da loja** (`sqlOptions.valueSemantic=STORE_ID`): a API restringe opções e valida a seleção contra os grants da permissão do Dashboard, preservando bypass admin id=0. A consulta principal deve obrigatoriamente filtrar pelo Parameter; não há inferência nem isolamento automático de todas as linhas de SQL arbitrária. SQL genérica sem essa marcação continua sem semântica de loja.

### Endpoints adicionais

Ambos os contextos `dashboards/:id/draft` e `dashboard-runtime/launchers/:id` oferecem:

- `GET .../parameters/:name/options-page?search=&offset=0&limit=100`: `{items, hasMore}`; mantém o endpoint legado `options`.
- `POST .../levels/:level/components/:component/distinct`: Parameters, `expectedVersionId`, field, search, offset, limit e filtros; retorna valores e `hasMore` sem exigir COUNT.
- `POST .../levels/:level/components/:component/export`: Parameters, `expectedVersionId`, filtros, ordenação, colunas/larguras e formato `XLSX | PDF`; retorna anexo binário.

Esta revisão não exige migration nem nova dependência. Configurações são persistidas nos JSON existentes do DRAFT e publicadas pelo fluxo habitual.
