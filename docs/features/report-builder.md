# Report Builder do PDT Connect

## Estado e gate de produção

O Report Builder integra Dicionário de Dados, autoria visual, execução HTML/PDF, Launchers, permissões dinâmicas e envio agendado por e-mail. A implementação usa somente as fontes `VRMASTER` e `PDT_CONNECT`; não existe cadastro de conexões arbitrárias.

O módulo **ainda não está liberado para produção** enquanto os gates abaixo estiverem abertos:

1. provisionar roles PostgreSQL dedicadas, sem superuser/escrita/`BYPASSRLS`, para as duas fontes;
2. definir a garantia de isolamento por loja para SQL arbitrária;
3. concluir ou aceitar formalmente as pendências essenciais apontadas em [report-builder-poc-parity-audit.md](../history/report-builder-poc-parity-audit.md);
4. executar um ensaio visual e operacional end-to-end em ambiente controlado, com PostgreSQL, Chromium e SMTP reais.

A pasta `poc-report-builder-reference` continua sendo somente referência. O runtime não importa nem depende dela, mas ela não deve ser removida enquanto houver achado `CRITICAL`/`HIGH` aberto ou funcionalidade essencial `AUSENTE`/`BUG` nas auditorias.

## Arquitetura

```mermaid
flowchart LR
  Admin[Administração React] --> API[API NestJS]
  Launcher[Rota genérica de Launcher] --> API
  Scheduler[Ações Agendadas] --> Engine
  API --> Dictionary[Dicionário de Dados]
  API --> Authoring[Reports e Versions]
  API --> Engine[Engine central]
  Engine --> Params[Parameters e permissões por loja]
  Engine --> SQL[SQL segura e bindada]
  SQL --> Sources[Data Source Registry]
  Sources --> VR[(VRMASTER)]
  Sources --> PDT[(PDT_CONNECT)]
  Engine --> Calc[Variables e Groups]
  Calc --> HTML[Renderer HTML paginado]
  HTML --> Preview[Preview sandbox]
  HTML --> PDF[Chromium/PDF]
  PDF --> SMTP[SMTP]
  Engine --> History[ReportExecution]
  Scheduler --> Delivery[ReportEmailDelivery]
```

### Módulos backend

- `DataDictionaryModule`: metadados curados e introspecção PostgreSQL.
- `ReportDataSourcesModule`: abstrai `VRMASTER` e `PDT_CONNECT` e executa consultas em transação read-only.
- `ReportBuilderModule`: catálogo, versões, SQL, Parameters, Variables, Groups, renderer, PDF e Launchers.
- `CodeJobsModule`: reaproveita o scheduler, retries, logs e notificações para `REPORT_EMAIL`.
- `EmailModule`: configuração e envio SMTP compartilhados.

### Módulos frontend

- `pages/configuracoes/data-dictionary`: entidades, campos, relações e importação assistida.
- `features/report-builder/ReportCatalogPage`: catálogo em tabela padrão, criação e edição em modal.
- `features/report-builder/ReportDesignerPage`: Designer, Inspector, Palette, Query e Preview.
- `features/report-builder/ReportLauncherPage`: formulário genérico de execução publicada.
- `features/report-builder/ReportEmailSchedulesPage`: configuração e histórico de relatórios por e-mail.
- `protectedRoutes.tsx`: mantém rotas estáticas e pontos de montagem identificados por `menuKey`.

## Dicionário de Dados

O Dicionário guarda metadados persistidos e curados. Ele não altera tabelas, views ou colunas físicas.

Atualização: o catálogo `PDT_CONNECT` agora é reconciliado automaticamente com o Prisma no início da API, incluindo relações explícitas e anotações de nome/descrição. VRMASTER continua com importação confirmada, agora incluindo FKs detectadas. Consulte [Dicionário de Dados](../database/data-dictionary.md) para curadoria, anotações, atualização e limitações.

- `DataDictionaryEntity`: fonte, schema, objeto, tipo, label, descrição e estado.
- `DataDictionaryField`: coluna física, tipo PostgreSQL/lógico, nulabilidade, PK, capacidades e formato.
- `DataDictionaryRelation`: relação lógica entre campos da mesma fonte.

Fluxo de importação administrativa (VRMASTER e objetos extras não gerenciados pelo Prisma):

1. abrir **Configurações > Dicionário de Dados**;
2. escolher `VRMASTER` ou `PDT_CONNECT`;
3. selecionar schema e tabela/view retornados pelo catálogo;
4. revisar a prévia das colunas;
5. confirmar a importação;
6. ajustar labels, tipos lógicos, visibilidade, busca, filtros, ordenação e formato;
7. conferir relações detectadas; cadastrar relações lógicas quando não houver FK identificável.

A confirmação reintrospecta o objeto. Schemas, tabelas e colunas precisam existir no catálogo e passar pela validação de identificadores.

## Data Sources

`ReportDataSourceRegistry` é o ponto único usado pelo restante do módulo:

- `VRMASTER`: usa preferencialmente `REPORT_VRMASTER_DATABASE_URL`;
- `PDT_CONNECT`: usa preferencialmente `REPORT_PDT_CONNECT_DATABASE_URL` e representa o PostgreSQL do Prisma.

As URLs dedicadas devem apontar para roles de leitura. O fallback para as conexões existentes existe apenas para compatibilidade. Em produção, a checagem de privilégios é fail-closed por padrão.

Schemas permitidos:

- `DATA_DICTIONARY_VRMASTER_SCHEMAS`;
- `DATA_DICTIONARY_PDT_CONNECT_SCHEMAS`.

## Reports e Versions

`Report` mantém identidade, fonte, estado, controle de acesso e ponteiros para as versões atual e publicada.

`ReportVersion` é um snapshot com:

- SQL;
- configuração da página;
- layout e Bands;
- Parameters;
- Fields;
- Variables;
- Groups;
- revisão otimista e checksum.

Regras:

- o Designer salva somente `DRAFT`; o pedido identifica `versionId` e `revision`, e a resposta confirma a própria revisão salva, sob a mesma transação;
- publicar transforma o snapshot atual em `PUBLISHED` e abre um novo DRAFT para edições posteriores;
- Preview/PDF do Designer podem usar DRAFT;
- Launcher e e-mail agendado usam exclusivamente PUBLISHED;
- alterar um DRAFT nunca modifica retroativamente a versão em produção;
- publicar pelo Designer identifica a versão/revisão esperada; concorrência entre salvar/publicar retorna conflito em vez de publicar silenciosamente outra edição;
- edições feitas durante um salvamento permanecem sinalizadas como não salvas. Undo/redo preserva até 80 estados.

## Parameters

Parameters suportam texto, inteiro, decimal, boolean, data, período de datas, data/hora, hora, UUID, select e multiSelect, além de obrigatoriedade, default e valor de amostra. Um período `:periodo` utiliza os binds `:periodo_start` e `:periodo_end`; se opcional e vazio, ambos recebem `null`.

Fontes de opções:

- manual/estática;
- entidade e campos do Dicionário de Dados.

Na SQL, use `:nome_do_parametro`. A API converte para binds posicionais; valores não são concatenados. Parâmetros desconhecidos, ausentes ou com opção inválida são rejeitados.

Quando o Parameter referencia semanticamente uma entidade `Store`, `Stores`, `Loja` ou `Lojas`, as options e a validação respeitam os grants por loja da permissão dinâmica. Isso protege o valor informado, mas não prova que a SQL usa esse valor; consulte a seção de segurança.

## Fields

Fields são detectados pela consulta de amostra e salvos na versão. No Inspector é possível alterar label, tipo lógico, visibilidade e formato, mantendo o nome físico.

A execução compara o resultado com o metadata salvo e apresenta erro explícito quando um Field utilizado pelo relatório não existe mais.

## Variables

Operações suportadas:

- `count`;
- `sum`;
- `avg`;
- `min`;
- `max`.

O reset pode ocorrer por relatório ou por Group. Variables são calculadas pela engine central e referenciadas como `$V{nome}`.

## Designer

O Designer possui topbar recolhível, painel esquerdo com Palette/Inspector, canvas central e painel de propriedades. Os painéis laterais podem ser recolhidos.

### Palette

Contém somente componentes visuais: Static Text, Field, Parameter, Variable, Image, Line, Rectangle, Table, Rich Text, Page Number, Date/Time e placeholders explícitos de Barcode/Chart. Bands e Groups ficam no Inspector.

### Canvas

Suporta drag, resize, multi-select, grid, snap to grid, zoom, pan, clipboard interno, undo/redo e atalhos. Menus contextuais concentram alinhamento, distribuição, tamanho, posição, layer, lock, visibility e agrupamento.

### Inspector

A árvore organiza Page, Parameters, Fields, Variables, Bands, componentes, Component Groups e Groups. A seleção é sincronizada com o canvas.

### Report Query

O modal usa Monaco SQL e oferece:

- inserção de Parameters;
- validação;
- detecção de Fields;
- amostra limitada;
- salvamento no DRAFT.

Ao alterar SQL, detecte novamente os campos antes de salvar a Query. A detecção preserva label, formato e visibilidade dos campos que continuam com o mesmo nome e atualiza o tipo detectado. Fields e Variables nessa janela são referências informativas: `$F{}`/`$V{}` pertencem ao layout, não à sintaxe SQL. A amostra usa a tabela padrão, inclusive o estado vazio.

Respostas de operações antigas são ignoradas após editar SQL ou fechar o modal. Cancelar o request do navegador não garante interrupção imediata da consulta PostgreSQL já iniciada; os limites e o `statement_timeout` do servidor continuam sendo a proteção de execução.

## Página, Bands e Groups

Formatos: A3, A4, A5, Letter, Legal e Custom, em portrait ou landscape, com quatro margens.

Bands suportadas: Title, Page Header, Column Header, Detail, Column Footer, Page Footer, Summary, Group Header e Group Footer. Detail é obrigatória. Bands opcionais podem ser ocultadas, removidas/restauradas, redimensionadas e ajustadas ao conteúdo.

Groups são ordenados e definidos por Field, direção e estado. Cada Group possui Header/Footer e pode reiniciar Variables. A engine processa quebras aninhadas na ordem persistida.

## Expressions e Print When

Referências aceitas:

- `$F{field}`;
- `$P{parameter}`;
- `$V{variable}`.

Print When aceita comparações, `&&`, `||`, `!` e parênteses. O parser não utiliza `eval` nem `new Function`. Rich Text é sanitizado no Designer e novamente no backend.

## Launchers e menu híbrido

Um Report pode possuir vários Launchers. Cada um define label, `parentMenuKey`, ícone permitido, ordem, estado, keywords e preset opcional.

O backend retorna somente Launchers ativos, de Reports ativos/publicados e autorizados. O frontend mescla esses itens nos pontos estáticos de `protectedRoutes.tsx`; labels não são usados como chave.

O seletor inclui os grupos estáticos do menu em todos os níveis, como **Configurações > Cadastro**. A opção **Organizar menu** cria, edita e exclui seções compartilhadas por Reports e Dashboards. Uma seção pode ficar dentro de outro grupo ou no menu principal; recebe uma chave estável independente do nome. Seções vazias ou sem Launchers autorizados não aparecem na navegação. A exclusão é impedida enquanto a seção contém Launchers ou outras seções.

Deep link: `/reports/run/:launcherId`.

O [contrato compartilhado de seções](../api/launcher-menu.md) registra consulta, manutenção, hierarquia e exclusão, com prova HTTP/PostgreSQL. A visibilidade e a execução dos Launchers continuam com o domínio de relatórios.

## Permissões

Permissões estáticas:

| Permissão | Finalidade |
| --- | --- |
| `data-dictionary:consultar` | Consultar metadados |
| `data-dictionary:manter` | Importar e editar metadados |
| `reports:consultar` | Consultar catálogo e histórico |
| `reports:manter` | Criar, editar e usar Preview DRAFT |
| `reports:publicar` | Publicar versões |
| `codeJobs:consultar` | Consultar agendamentos e entregas |
| `codeJobs:editar` | Criar/editar agendamentos |
| `codeJobs:executar` | Executar imediatamente |

Com `controlAccess=true`, é criada uma permissão dinâmica baseada no UUID imutável do Report. Renomear o Report altera somente o label amigável. Exclusão lógica desativa a permissão gerenciada.

O backend valida a permissão na montagem do menu, deep link, options, Preview publicado, PDF e configuração de schedules. Admin `id=0` preserva o bypass global. Ocultar um item da sidebar nunca é a fronteira de autorização.

## Execução, Preview e PDF

Pipeline central:

```text
Report/Launcher -> versão -> acesso -> Parameters -> SQL -> Fields
-> Variables/Groups -> expressions -> paginação -> HTML -> Preview/PDF
```

Preview usa o HTML retornado pela API em `iframe sandbox`, sem scripts. PDF usa o mesmo HTML em Chromium com JavaScript desativado, intercepta requests, aplica timeout e sempre fecha page/browser.

A prévia ocupa a área disponível; os parâmetros ficam acima, em painel recolhível. Alterar um valor invalida a prévia anterior. Falhas de lookup são isoladas por parâmetro e podem ser repetidas sem apagar as opções dos demais. Sair da tela cancela as requisições pendentes e impede que respostas antigas substituam o relatório atual.

Imagens externas são bloqueadas por padrão. Hosts HTTPS precisam constar em `REPORT_IMAGE_HTTPS_HOSTS`; `http:`, `file:`, localhost e endpoints privados/link-local são rejeitados.

Cada execução gera `ReportExecution` com versão, usuário, fonte, Parameters redigidos, saída, status, duração, linhas e erro sanitizado.

## Relatórios agendados por e-mail

`REPORT_EMAIL` é um tipo da infraestrutura existente de Ações Agendadas; não existe scheduler paralelo.

Configuração disponível em **Ações Agendadas > Relatórios por e-mail**:

- Report publicado;
- PDF;
- Parameters estáticos ou relativos (`TODAY`, `YESTERDAY`, `START_OF_MONTH`, `END_OF_MONTH`, `DAYS_AGO`);
- recorrência, horário e timezone;
- usuários ativos com e-mail válido;
- assunto, corpo e estado;
- notificações de sucesso/falha da infraestrutura existente.

O job executa a versão PUBLISHED como identidade de sistema. A criação/edição exige autorização no momento da configuração. As entregas usam BCC, anexo PDF, chave idempotente e `Message-ID` determinístico. SMTP continua sendo at-least-once: uma queda depois do aceite remoto e antes do commit pode duplicar a mensagem.

Quando a consulta não retorna registros, Preview e PDF exibem **Nenhum registro encontrado.** No envio agendado, a execução da consulta é registrada com zero linhas e a entrega/job fica `SKIPPED` (ignorado), sem gerar PDF, enviar relatório ou disparar notificações de sucesso/falha. A mesma ocorrência não é reenviada; o próximo horário agendado executa a consulta normalmente.

## Endpoints

Todos exigem JWT. As permissões adicionais são aplicadas pelos guards e serviços.

### Dicionário

- `GET /data-dictionary/introspection/schemas`
- `GET /data-dictionary/introspection/objects`
- `POST /data-dictionary/introspection/preview`
- `GET /data-dictionary/entities`
- `POST /data-dictionary/entities/import`
- `GET|PATCH /data-dictionary/entities/:id`
- `PATCH /data-dictionary/fields/:id`
- `GET|POST /data-dictionary/relations`
- `PATCH /data-dictionary/relations/:id`
- `POST /data-dictionary/entities/:id/refresh`
- `GET /data-dictionary/sync/status`
- `POST /data-dictionary/sync/pdt-connect`

### Autoria e engine

- `GET|POST /reports`
- `GET|PATCH|DELETE /reports/:id`
- `GET /reports/:id/executions`
- `GET|PATCH /reports/:id/draft`
- `POST /reports/:id/publish`
- `POST /reports/:id/draft/preview`
- `POST /reports/:id/draft/pdf`
- `GET /reports/:id/draft/parameters/:parameterName/options`
- `POST /reports/:id/query/validate`
- `POST /reports/:id/query/fields`
- `POST /reports/:id/query/sample`

### Launchers/runtime

- `GET|POST /reports/:reportId/launchers`
- `PATCH|DELETE /reports/:reportId/launchers/:launcherId`
- `GET /report-launchers/menu`
- `GET /report-runtime/launchers/:launcherId`
- `GET /report-runtime/launchers/:launcherId/parameters/:parameterName/options`
- `POST /report-runtime/launchers/:launcherId/preview`
- `POST /report-runtime/launchers/:launcherId/pdf`

### E-mail agendado

- `GET|POST /report-email-schedules`
- `GET|PATCH|DELETE /report-email-schedules/:id`
- `GET /report-email-schedules/metadata/reports`
- `GET /report-email-schedules/metadata/recipients`
- `GET /report-email-schedules/metadata/reports/:reportId`
- `GET /report-email-schedules/metadata/reports/:reportId/parameters/:parameterName/options`
- `POST /report-email-schedules/preview-email`
- `POST /report-email-schedules/:id/run-now`
- `GET /report-email-schedules/:id/deliveries`

## Guia administrativo

### Publicar e disponibilizar um relatório

1. Cadastre/curadoria as entidades necessárias no Dicionário.
2. Em **Configurações > Relatórios**, crie o Report e escolha a fonte.
3. No Designer, cadastre Parameters; para lookups, selecione entidade/value/display do Dicionário.
4. Abra **Report Query**, escreva SQL bindada, valide, execute amostra e detecte Fields.
5. Configure Variables, Bands, Groups, componentes, propriedades e Print When.
6. Salve e valide o Preview/PDF DRAFT com valores representativos.
7. Publique com `reports:publicar`.
8. Cadastre um ou mais Launchers e escolha o destino na árvore.
9. Se `controlAccess=true`, conceda a permissão dinâmica na categoria **Relatórios**, incluindo lojas quando aplicável.
10. Teste com admin, usuário autorizado, usuário sem acesso e usuário com lojas parciais.

### Agendar e-mail

1. Confirme que o Report está ativo e possui PUBLISHED.
2. Confirme SMTP e e-mails dos usuários.
3. Abra **Ações Agendadas > Relatórios por e-mail**.
4. Escolha o Report, preencha Parameters estáticos/relativos e destinatários.
5. Configure recorrência/timezone, assunto, corpo e notificações.
6. Use a prévia do e-mail e, em ambiente controlado, **Executar agora**.
7. Consulte deliveries e o log do Code Job.

## Matriz de fechamento funcional

Revalidação realizada em 20/09/2026. `OK automatizado` significa que o fluxo possui evidência em teste focado e build; não substitui o ensaio operacional com banco, Chromium e SMTP reais.

| # | Fluxo | Estado | Evidência/limite |
| --- | --- | --- | --- |
| 1 | Data Dictionary | OK automatizado | Introspecção, confirmação e apresentação testadas |
| 2-3 | Criar Report e escolher fonte | OK automatizado | Service cria Report/DRAFT somente com fontes permitidas |
| 4-5 | Parameter manual/Data Dictionary | OK automatizado | Coerção, options e grants por loja testados |
| 6-7 | SQL bindada e Detect Fields | OK automatizado | Parser/binds/casos maliciosos e metadata testados |
| 8 | Variables | OK automatizado | count/sum/avg/min/max e resets testados |
| 9-13 | Designer, Bands, Groups, Inspector e Report Query | OK no subconjunto suportado | Build/teste estrutural; pendências de paridade permanecem documentadas |
| 14-15 | Propriedades e Print When | OK no subconjunto suportado | Parser seguro testado; propriedades avançadas seguem parciais |
| 16-17 | Preview DRAFT e Publish | OK automatizado | Contexto DRAFT/PUBLISHED testado |
| 18-20 | Launcher, permissão e execução PUBLISHED | OK automatizado | Menu/deep link, autorizado, negado e admin testados |
| 21 | PDF | OK automatizado | HTML central, fechamento em erro, SSRF e concorrência testados; sem golden visual real |
| 22-23 | Schedule e e-mail | OK automatizado | PUBLISHED, datas relativas, retry/idempotência e BCC testados; sem envio SMTP real nesta rodada |
| 24 | Logs | OK automatizado | Histórico, falha e redação testados; retenção segue pendente |

Matriz de permissão revalidada:

- admin `id=0`: bypass global aprovado;
- usuário com grant dinâmico: execução PUBLISHED aprovada;
- usuário sem grant: bloqueio antes da SQL aprovado;
- usuário com acesso parcial por loja: loja concedida aceita e loja não concedida rejeitada.

Não foi executado um ciclo destrutivo de criação/publicação/agendamento no banco atualmente configurado: as duas conexões ainda usam roles privilegiadas, justamente o achado `CRITICAL` que bloqueia o gate. O ensaio real deve ser realizado após provisionar as roles dedicadas, em ambiente de homologação e com destinatários de teste.

## Segurança e limites

- somente uma statement `SELECT`/`WITH`;
- writes, DDL, `COPY`, `DO`, `CALL` e funções perigosas conhecidas são bloqueados;
- binds nomeados preservam valores, arrays e casts;
- transação `READ ONLY`, `statement_timeout` e row cap;
- limite aproximado de bytes do resultado;
- limite de páginas e linhas de Table;
- fila/concurrency limit do Chromium;
- HTML escapado, Rich Text sanitizado, CSP e iframe sandbox;
- logs redigem segredos, connection strings, e-mails e documentos reconhecíveis.

Limites configuráveis estão documentados em `.env.example`, incluindo timeouts, máximo de linhas, bytes, páginas, concorrência/fila do PDF e allowlist de imagens.

A engine busca uma linha sentinela além do limite e rejeita resultados excedentes **antes** de calcular totais, renderizar ou enviar e-mail. Não entrega um relatório truncado como se estivesse completo. O teto efetivo é 49.999 linhas úteis (mais uma sentinela dentro do limite de 50.000 do adapter compartilhado); a amostra SQL continua sendo deliberadamente limitada. Restrinja parâmetros/SQL quando exceder o limite.

O parser SQL é defesa em profundidade, não uma fronteira suficiente. Roles PostgreSQL mínimas são obrigatórias. SQL arbitrária também não fornece RLS automática; consulte [report-builder-security-audit.md](../history/report-builder-security-audit.md).

## Migrations

| Migration | Conteúdo |
| --- | --- |
| `20260919120000_data_dictionary` | Entidades, Fields e Relations |
| `20260920100000_report_designer_core` | Reports e ReportVersions |
| `20260920140000_report_execution_engine` | Histórico de execução |
| `20260920180000_report_launchers_permissions` | Launchers e permissões dinâmicas |
| `20260920210000_report_email_schedules` | Schedules, recipients e deliveries |
| `20260920230000_report_builder_security_hardening` | Permissões de Report com escopo por loja |
| `20260929090000_launcher_menu_sections` | Seções de menu compartilhadas pelos Launchers de Reports e Dashboards |

## Troubleshooting

### A role de relatório foi recusada

Verifique se a URL dedicada usa role sem superuser, `BYPASSRLS`, CREATE ou escrita. Não desabilite `REPORT_REQUIRE_READ_ONLY_DB_ROLE` para contornar o problema em produção.

### Tabela/view não aparece na introspecção

Confirme a allowlist de schemas e os grants `USAGE`/`SELECT` da role dedicada. O objeto precisa ser retornado pelo catálogo antes da importação.

### Parameter não aparece na SQL

Use `:nome`, sem interpolar identifier ou valor. Confirme que o nome existe no metadata salvo e que o valor de amostra é válido.

### Field inconsistente

Abra Report Query, execute amostra e Detect Fields. Revise o Designer antes de salvar/publicar; não publique removendo Fields ainda usados por componentes, Groups ou Variables.

### Launcher não aparece

Confirme Launcher/Report ativos, versão PUBLISHED, `parentMenuKey` permitido e permissão dinâmica. Teste o deep link: ele deve aplicar as mesmas regras e não serve de bypass.

### PDF falha ou fica na fila

Revise instalação do Chromium/Puppeteer, timeout, memória, fila/concurrency e imagens bloqueadas. Não habilite `--no-sandbox` fora de isolamento apropriado.

### E-mail falha

Confira os Parameters SMTP do PDT Connect, remetente, usuários ativos/e-mails válidos, PUBLISHED e delivery/errorCategory. `VALIDATION`, `SQL`, `TIMEOUT`, `PDF` e `SMTP` possuem causas e retry distintos.

### Conflito ao salvar/publicar

Outra sessão alterou ou publicou o mesmo DRAFT. Preserve as alterações locais necessárias e reabra o Designer para carregar a versão atual; não substitua a revisão recebida por um número arbitrário.

## Auditorias e limitações conhecidas

- [Plano de integração](../history/report-builder-integration-plan.md)
- [Auditoria de paridade com a POC](../history/report-builder-poc-parity-audit.md)
- [Auditoria de segurança e performance](../history/report-builder-security-audit.md)

Pendências relevantes:

- roles atuais das duas fontes ainda são privilegiadas (`CRITICAL` operacional);
- isolamento por loja depende de arquitetura adicional para SQL arbitrária (`HIGH`);
- SMTP tem semântica at-least-once (`HIGH` residual);
- réguas, submenus, guias inteligentes e propriedades avançadas ainda não possuem paridade total;
- não há golden test visual Preview/PDF nem ensaio end-to-end completo em infraestrutura real;
- Barcode e Chart permanecem placeholders explícitos, sem renderer;
- retenção de logs e flag semântica para Parameters sensíveis ainda precisam ser definidas.

Enquanto qualquer gate impeditivo permanecer aberto, a POC deve ser preservada e o fechamento deve ser considerado **condicional**, não concluído.

## Validação técnica do fechamento original (20/09/2026)

- API, escopo Report Builder/Data Sources/Data Dictionary/Report Email/permissões: 16 suites e 77 testes aprovados;
- Web: 8 testes do Report Builder e 3 do Dicionário aprovados;
- Prisma: `validate` e `generate` aprovados;
- Prisma migrate status: 78 migrations encontradas; `20260920230000_report_builder_security_hardening` ainda não foi aplicada ao banco local e deve passar por deploy controlado;
- lint direcionado da API e do Web: aprovado sem erros;
- lint global da API: aprovado com 28 warnings legados fora do módulo;
- lint global do Web: bloqueado por 21 erros e 1 warning preexistentes, todos fora dos arquivos do Report Builder/Dicionário;
- build API: aprovado;
- build Web: aprovado, com aviso de chunk acima de 500 kB;
- suite completa da API: 97 suites/546 testes aprovados; 13 suites/13 testes legados fora do Report Builder falharam por providers Nest ausentes; 1 suite/13 testes ignorados;
- busca de limpeza: nenhum `TODO`, `FIXME` ou `console.log` no escopo; placeholders de Barcode/Chart são deliberados e desabilitados como funcionalidade real;
- dependência da POC: nenhum import/require/runtime path; as únicas referências fora da pasta são documentação e teste que impede regressão.

## Revisão de funcionamento e UX — 22/09/2026

Esta rodada melhora o módulo existente, sem novas fontes, componentes de relatório, migrations, scheduler ou dependências. A POC foi preservada.

### Correções entregues

- Catálogo ocupa a área de trabalho e reutiliza `SimpleTable`; nome, descrição, acesso e estado são editados em modal, com bloqueio de envios duplicados.
- Designer mantém a geometria física do papel; painéis compactos, contraste correto, título único no cabeçalho, viewport/rolagem proporcionais ao zoom e menus via portal. Uma borda decorativa deslocava coordenadas de arraste; agora usa outline.
- Seleção contextual, arraste coletivo, distribuição, limites da Band, grupos órfãos, expressões textuais e campos numéricos corrigidos. Histórico puro evita inconsistência de undo/redo em StrictMode.
- Salvamento serializado e confirmação da própria revisão sob transação; publicação compara versão/revisão, congela edição enquanto aguarda e respeita a permissão específica na UI e API. O botão Voltar confirma descarte quando há alterações.
- Query abre a partir do documento atual a cada sessão, sem reaproveitar edições canceladas. Redetecção preserva curadoria dos campos e não aceita resposta de uma SQL anterior.
- Metadata usa o modal compartilhado, preserva tipos de defaults/amostras, valida nomes/campos/grupos/opções e ignora respostas antigas do Dicionário. Alterar entidade limpa campos vinculados; campos indisponíveis/sensíveis não são oferecidos.
- Prévia e Launcher sem banners duplicados ou painel lateral desperdiçado. Valores e resultados sobrevivem a rerenders equivalentes; erros de lookup são independentes; troca de parâmetros remove resultado antigo; requisições são canceladas ao sair.
- Agendamentos e Launchers usam tabelas/formulários modais e confirmações nativas do projeto. Respostas antigas de parâmetros/prévia de e-mail são descartadas. Recorrência, timezone, tentativas, notificações e presets são preservados na edição.
- Backend: parser Print When consome corretamente os lados de `&&`/`||`; período opcional vazio gera binds nulos; Groups não fundem chaves distintas como `01`, `1`, `a`, `A` e `á`; paginação não reserva bandas fixas ocultas nem cabeçalhos de coluna em páginas sem dados; presets usam a versão publicada.
- Resultados excedentes falham antes de produzir totais/documentos incompletos. Variables com referência removida falham com orientação para atualizar os metadados.

### Validação desta rodada

- API: `pnpm test --runInBand report-builder --silent` — 10 suites, **93 testes aprovados**.
- Web: `pnpm run test:report-builder` — **30 testes aprovados**.
- Web: `pnpm run test:report-builder:browser` — quatro cenários em Chromium, com React/componentes/CSS reais: catálogo/Query/Preview, agendamentos/Launchers, Designer e Metadata. HTTP e Dicionário simulados; no teste isolado de Query, Monaco é substituído por textarea controlada.
- Regressão compartilhada: **47 testes de Dashboard aprovados**, além de `DashboardAdmin.browser-test.cjs`, cobrindo o diálogo aninhado e a administração após extrair `WorkspaceDialog`.
- Smoke real renderer/PDF/Chromium: documento lógico de duas páginas, buffer `%PDF-` com 19.325 bytes; sem SQL/banco/SMTP reais.
- Prisma `validate`/`generate`, build API e build Web aprovados. Web mantém aviso de bundle principal acima de 500 kB.
- ESLint dos arquivos alterados: aprovado. API global: zero erros e 28 warnings existentes. Web global: **21 erros e um warning preexistentes fora do módulo** (inputs/contextos/telas fiscais e de estoque).
- Suite global API: 105 suites aprovadas, 12 falharam, uma ignorada; 671 testes aprovados, 12 falharam e 13 ignorados na execução global. As falhas continuam nos testes legados de injeção de providers de SNK, centros de custo/comparativo, lojas, departamentos e despesas. Os dois testes finais de confirmação transacional foram executados também na suíte focada de 93 testes acima.

### Limites mantidos

A evidência de browser usa transporte simulado e não equivale a publicar/enviar relatórios no banco/SMTP configurado. Não foram alteradas credenciais/roles, aplicadas migrations, enviados e-mails reais nem removida a POC. Os gates operacionais, riscos residuais e diferenças avançadas da auditoria continuam válidos; esta revisão não representa liberação incondicional para produção.

O aviso de alterações cobre o botão Voltar do Designer e o fechamento/recarregamento da aba. Navegação por outros itens da sidebar continua seguindo o comportamento global do router; não foi introduzido bloqueador de navegação para toda a aplicação.
