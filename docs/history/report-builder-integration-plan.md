> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Plano de integração do Report Builder ao PDT Connect

## 1. Objetivo, escopo e restrições desta análise

Este documento propõe a integração de um construtor de relatórios ao PDT Connect a partir de duas fontes de evidência:

- a arquitetura real do monorepo, em especial `apps/api`, `apps/web`, o schema Prisma, o acesso PostgreSQL/VRMaster, permissões, lojas, Ações Agendadas, notificações e SMTP;
- a prova de conceito em `poc-report-builder-reference`, utilizada somente para compreender os recursos e decisões já validados.

Esta etapa não implementa funcionalidades. A POC não deve ser alterada, importada como módulo, referenciada em runtime nem mantida como dependência. A arquitetura proposta pressupõe que a pasta poderá ser removida integralmente ao final da migração.

### 1.1 Princípios obrigatórios

1. Existem somente duas fontes lógicas: `VRMASTER` e `PDT_CONNECT`.
2. SQL dinâmica nunca é executada pelo browser nem confiada apenas à validação lexical.
3. Prisma continua responsável pelo domínio e pelos metadados do PDT Connect; não deve virar executor de SQL arbitrária de relatórios.
4. Permissão de menu não substitui autorização no backend.
5. Permissões por loja são validadas na execução, não apenas na carga de opções.
6. Execuções normais, launchers e agendamentos usam versões publicadas.
7. Preview de draft é uma capacidade administrativa separada.
8. O Data Dictionary é persistido e curado; introspecção é mecanismo de importação/detecção de drift, não fonte de verdade em tempo real.
9. O frontend novo deve seguir identidade, componentes e padrões do PDT Connect.
10. O motor deve ter limites de linhas, tempo, memória, concorrência e tamanho de saída.

### 1.2 Classificação das conclusões

- **Confirmado no código:** comportamento observado nos arquivos atuais.
- **Proposta:** desenho recomendado para a integração.
- **A validar durante implementação:** aspecto que depende de infraestrutura, dados ou política ainda não demonstrada pelo repositório.

---

## 2. Resumo executivo

A POC valida bem o fluxo funcional de autoria — SQL parametrizada, descoberta de campos, designer visual, bands, grupos, expressões, preview e PDF — mas não é uma base integrável diretamente. Ela usa monorepo, modelo de conexão, design system, versionamento e operação próprios e, diferentemente do PDT Connect, não possui autenticação ou autorização.

A solução recomendada é um módulo nativo do PDT Connect, dividido em quatro núcleos:

1. **Catálogo e autoria:** relatório, draft, publicação, layout, parâmetros, launchers e auditoria.
2. **Data Dictionary:** metadados persistidos e curados para as duas fontes fixas.
3. **Execução segura:** adaptadores PostgreSQL específicos por fonte, política SQL, autorização por relatório/loja, renderização e PDF.
4. **Operação:** histórico, observabilidade, agendamentos, destinatários e entrega de e-mail.

O frontend mantém as telas estáticas no `protectedRoutes.tsx`, adiciona uma única rota genérica de execução e mescla o menu estático com launchers retornados pelo backend através de `menuKey` estável.

```mermaid
flowchart LR
  U[Usuário / Scheduler] --> API[Report Builder API]
  API --> AUTH[ReportAccessPolicy]
  AUTH --> META[(Prisma / PDT Connect)]
  API --> COMP[Compiler e política SQL]
  COMP --> ADP{Data source adapter}
  ADP -->|VRMASTER| VR[(PostgreSQL VRMaster\nrole read-only)]
  ADP -->|PDT_CONNECT| PDT[(PostgreSQL PDT Connect\nrole read-only)]
  API --> RENDER[Renderer HTML]
  RENDER --> PDF[Worker PDF isolado]
  API --> RUN[(Execuções e auditoria)]
  PDF --> MAIL[SMTP existente + entregas]
```

---

## 3. Arquitetura atual do PDT Connect

## 3.1 Backend e persistência

### Confirmado no código

- `apps/api/src/app.module.ts` usa NestJS, `ConfigModule`, `ScheduleModule`, Prisma, um módulo PostgreSQL próprio, permissões, parâmetros, notificações, e-mail, scripts de banco e jobs de código.
- `apps/api/src/main.ts` aplica prefixo global `/api`, `ValidationPipe` com `whitelist` e `transform`, Swagger e o filtro de erros conhecidos do Prisma.
- `PrismaService` usa `PrismaPg` com `DATABASE_URL`, portanto o PostgreSQL do PDT Connect já é acessível por um pool administrado pelo adapter do Prisma.
- `PgService` mantém um `pg.Pool` independente com variáveis `PG_DATABASE_*` e é o caminho existente para consultas ao VRMaster.
- O schema Prisma já contém bons precedentes para versionamento e auditoria no domínio SPED: versões `DRAFT/PUBLISHED/RETIRED`, checksum, usuário criador/aprovador, ponteiro de versão atual, histórico e execução.
- Não existe filtro global genérico de domínio, correlação de requisições ou trilha de auditoria transversal. Serviços usam `Logger` de forma desigual e ainda há `console.error`.

### Consequências para o Report Builder

- Metadados, versões, launchers, agendamentos e auditoria devem residir no PostgreSQL do PDT Connect via Prisma.
- A execução de SQL dinâmica deve usar pools `pg` dedicados, não `$queryRawUnsafe` do Prisma.
- O padrão SPED deve ser reaproveitado conceitualmente para publicação, checksum, rollback e auditoria.
- O módulo precisa definir um contrato de erro próprio e logs estruturados, em vez de depender somente do filtro atual do Prisma.

## 3.2 Acesso ao PostgreSQL/VRMaster

### Confirmado no código

`PgService` fornece `query`, cliente dedicado e transação sobre o banco configurado por `PG_DATABASE_*`. Ele é usado por funcionalidades operacionais e pelas Ações Agendadas. O serviço não impõe SQL read-only, allowlist, limites de resultado ou política de funções.

### Proposta

Reutilizar a configuração e o conhecimento operacional do módulo PostgreSQL, mas introduzir um contrato específico:

```ts
interface ReportDataSourceAdapter {
  readonly source: "VRMASTER" | "PDT_CONNECT";
  validateConnection(): Promise<HealthResult>;
  introspect(request: IntrospectionRequest): Promise<IntrospectionResult>;
  execute(request: CompiledReportQuery): Promise<ReportQueryResult>;
}
```

Cada adapter terá pool, credencial e política read-only próprios:

- `VrMasterReportDataSourceAdapter`: aproveita host, porta, banco, SSL e health check existentes, mas deve usar um papel PostgreSQL exclusivo de leitura para relatórios.
- `PdtConnectReportDataSourceAdapter`: deriva o destino do banco do PDT Connect, porém usa credencial/pool read-only separado do Prisma.

Não é seguro executar SQL criada por usuários com a credencial operacional atual apenas porque a transação foi marcada como read-only. A permissão do banco é a última barreira e deve impedir escrita mesmo se o parser ou a aplicação falharem.

**A validar durante implementação:** existência e política de criação dos papéis read-only nos dois bancos, SSL exigido, schemas liberados e se o ambiente de produção separa credenciais por réplica/instância.

## 3.3 Permissões atuais

### Confirmado no código

- `Permission` é um catálogo persistido (`code`, `label`, `useStorePermission`).
- `UserPermission` concede a permissão globalmente (`storeId = null`) ou por loja.
- `PermissionsGuard` implementa ALL/ANY e libera o admin quando `user.id === 0` ou a identidade possui `*`.
- O guard verifica a existência de qualquer grant para o código, mas não conhece a loja sendo consultada.
- `PermissionGate` e `PrivateRoute` repetem parte da regra no frontend. `PrivateRoute` aceita a rota quando existe grant global ou em ao menos uma loja.
- A tela de permissões combina o catálogo do backend com os grants do usuário e já suporta escopo global/lojas.
- O agrupamento é derivado por mapas de prefixos duplicados no backend e no frontend. Prefixos desconhecidos caem em `geral/<prefixo>`.
- A leitura de permissões de um usuário no controller possui o decorator de permissão comentado, embora continue autenticada pelo guard JWT.

### Implicações

Permissões dinâmicas cabem no catálogo atual, mas não devem depender de inserir novos prefixos em dois mapas. A categoria `Relatórios` precisa vir como metadado do backend.

O Report Builder também não pode reutilizar o guard atual como única proteção quando há lojas. É necessário um autorizador de domínio que receba:

- usuário autenticado;
- relatório e operação (`view`, `previewDraft`, `execute`, `export`, `schedule`, `manage`);
- lojas efetivamente solicitadas ou inferidas;
- versão usada.

Admin `id=0` deve continuar passando pela mesma regra global, centralizada em um único `ReportAccessPolicy`.

## 3.4 Permissões por loja

### Confirmado no código

- `GET /stores/options` aceita um `permissionCode` opcional e retorna todas as lojas para admin, para permissão global ou quando o código não é informado; para permissão store-scoped, retorna apenas lojas concedidas.
- Serviços de domínio sensíveis repetem consultas próprias a `UserPermission` para impedir acesso a lojas não autorizadas.
- Não existe hoje uma abstração única que imponha o escopo de loja a qualquer SQL dinâmica.

### Proposta

Criar `StoreScopeService` reutilizável, com operações como:

- `getAllowedStoreIds(userId, permissionCode)`;
- `assertAllowedStoreIds(userId, permissionCode, requestedIds)`;
- `resolveEffectiveStoreScope(...)`.

Para relatórios, a política não deve tentar reescrever SQL arbitrária para “adivinhar” a coluna de loja. Cada relatório que expõe dados por loja deve declarar um contrato de escopo:

- `NONE`: relatório sem dimensão de loja; publicação exige permissão administrativa explícita;
- `REQUIRED_PARAMETER`: parâmetro de loja obrigatório e associado a uma entidade Store do dicionário;
- futuramente, outro modo somente se houver implementação formal e testada.

Na execução, o backend cruza os valores recebidos com as lojas autorizadas e usa somente binds. Recomenda-se também um parâmetro de contexto reservado, não editável pelo usuário, como `__allowed_store_ids`, para consultas que precisem do conjunto integral autorizado.

Esconder opções não basta: valores adulterados devem ser rejeitados antes de abrir a transação SQL.

## 3.5 Rotas, `protectedRoutes.tsx` e menu lateral

### Confirmado no código

- `protectedRoutes.tsx` é uma árvore estática que reúne rota, label, ícone, elemento, palavras-chave, permissões e filhos.
- `AppRouter.tsx` achata essa árvore para registrar `<Route>`.
- `useVisibleMenuRoutes`, `filterRoutesByPermissions`, `Sidebar` e a busca global consomem a mesma árvore.
- A identidade dos nós é, na prática, baseada em label/posição. Não existe `menuKey` estável.
- Não há hoje rota genérica de relatórios nem carregamento de itens dinâmicos do backend.

### Risco

Misturar diretamente launchers vindos da API na árvore usada para registrar componentes React permitiria que dados remotos definissem elementos/rotas arbitrários e acoplaria o router ao menu. Relacionar pelo texto `Configurações>Relatórios` quebraria com renomeações, tradução ou reorganização.

### Adaptação proposta

Separar dois conceitos hoje combinados:

1. **Registro estático de rotas React:** define `path`, `element` e permissões administrativas conhecidas em build time.
2. **Árvore de navegação:** contém `menuKey`, label, ícone, ordenação e filhos; pode receber launchers validados.

Forma conceitual:

```ts
type ProtectedRoute = {
  menuKey: string;
  path?: string;
  label: string;
  icon?: ReactNode;
  element?: ReactNode;
  requiredPermissions?: string[];
  showInSidebar?: boolean;
  children?: ProtectedRoute[];
};

type ReportLauncherDto = {
  launcherKey: string;
  parentMenuKey: string;
  reportKey: string;
  label: string;
  iconKey?: string;
  order: number;
  path: string; // produzido e validado pelo backend
};
```

Mudanças previstas, sem uma rota hardcoded por relatório:

- adicionar `menuKey` estável a todos os grupos que aceitam inserção dinâmica;
- registrar uma única rota estática, por exemplo `/relatorios/executar/:reportKey`;
- manter rotas administrativas estáticas, como lista, editor, designer, histórico e agendamentos;
- carregar `GET /report-launchers/menu` após autenticação;
- mesclar os launchers autorizados na árvore por `parentMenuKey`;
- restringir `iconKey` a um registry frontend conhecido, nunca JSX vindo da API;
- alimentar Sidebar e busca global com a mesma árvore mesclada;
- mostrar loading/skeleton durante a resolução para evitar menu incorreto ou piscadas de itens não autorizados.

```mermaid
flowchart TD
  PR[protectedRoutes.tsx\nrotas e nós estáticos com menuKey] --> M[mergeMenuTree]
  LA[API de launchers\nautorizados] --> M
  M --> SB[Sidebar]
  M --> GS[Busca global]
  RR[Rota React única\n/relatorios/executar/:reportKey] --> PAGE[ReportRunnerPage]
  SB --> RR
  GS --> RR
```

O backend ainda deve repetir a autorização em leitura de metadados, opções, execução, preview e exportação. A URL direta nunca pode depender do filtro de menu.

## 3.6 Componentes, identidade visual e CRUD

### Confirmado no código

- A web usa React, React Router, Tailwind, Material UI Icons, tema claro/escuro e as cores `pilar-green` e `pilar-orange`.
- Há componentes reutilizáveis de layout, tabelas, paginação, selects de loja, loading, exportação e formulários (`GridForm` e componentes auxiliares).
- CRUDs seguem páginas de lista/formulário, hooks de API, DTOs Nest com validação e feedback por toast.

### Diretriz

Reaproveitar shell, tema, botões, dialogs, inputs, tabela, paginação, breadcrumbs, toasts e componentes de loja. O canvas do designer pode exigir componentes especializados, mas deve ser envolvido pelo Layout e tokens visuais atuais. Não transportar o design system da POC.

## 3.7 Erros, logs e auditoria

### Confirmado no código

- A validação de DTOs é global.
- `PrismaClientExceptionFilter` trata alguns códigos Prisma, usa mensagens específicas para usuários/e-mail e expõe mensagens do Prisma em parte dos casos.
- Há logs de execução próprios em SPED, scripts e jobs, mas não existe uma trilha geral para relatórios.
- O SPED registra before/after, motivo, usuário, versão, checksum e execução, sendo a melhor referência interna.

### Proposta

O módulo deve retornar erros estáveis e não vazar SQL, credenciais, valores sensíveis ou mensagens brutas do PostgreSQL. Exemplo de envelope:

```json
{
  "statusCode": 422,
  "code": "REPORT_SQL_POLICY_VIOLATION",
  "message": "A consulta contém uma operação não permitida.",
  "correlationId": "..."
}
```

Categorias mínimas: definição inválida, parâmetro inválido, acesso negado, loja negada, ausência de versão publicada, SQL bloqueada, timeout, limite de linhas/tamanho, indisponibilidade da fonte, renderização, PDF e entrega de e-mail.

Logs técnicos devem conter `correlationId`, `reportId`, `versionId`, `executionId`, fonte, usuário/agendamento, duração, contagens e código do erro. Valores de parâmetros marcados como sensíveis devem ser redigidos.

## 3.8 Ações Agendadas, jobs e SMTP

### Confirmado no código

- `DbScriptsService` e `CodeJobsService` registram cron/intervalos no `SchedulerRegistry` e persistem configuração/histórico.
- Há suporte a CRON, intervalo, horário diário e semanal, com timezone.
- Os serviços evitam sobreposição local e usam advisory locks PostgreSQL para coordenação entre instâncias.
- `CodeJob` é orientado a handlers decorados em código e sincronizados com registros persistidos.
- `DbScript` executa SQL cadastrado e não é um modelo adequado para geração de relatórios.
- Runs registram sucesso/falha e origem, mas os jobs atuais não fornecem retry automático completo nem snapshot persistido de parâmetros de negócio.
- Resultados de Ações Agendadas podem criar notificações internas e disparar e-mail.
- `EmailService` lê host, porta, secure, usuário, senha, remetente e nome dos parâmetros do PDT Connect e usa Nodemailer.
- O envio decorrente de notificações é assíncrono, agrega falhas e não possui status/retry por destinatário.

### Decisão arquitetural

Não criar um scheduler paralelo e não criar um `CodeJob` decorado por relatório. Em vez disso:

- extrair/reutilizar o parser de agenda, timezone, `SchedulerRegistry`, política de não sobreposição e padrão de run;
- manter `ReportSchedule` como configuração data-driven;
- registrar cada schedule ativo em um `ReportScheduleCoordinator` no bootstrap e após alterações;
- executar por um único handler de domínio que resolve relatório, versão publicada, parâmetros e destinatários;
- usar advisory lock com chave derivada de `scheduleId`;
- persistir tentativa e resultado antes/depois de gerar e enviar;
- acrescentar retries com backoff e idempotência da entrega.

O lock de reports deve preferencialmente residir no banco do PDT Connect, onde vive o estado do schedule. Hoje os locks de Ações Agendadas dependem do banco acessado pelo módulo PostgreSQL/VRMaster; replicar isso sem avaliação criaria dependência operacional indevida.

---

## 4. Auditoria funcional da POC

## 4.1 Modelo e fluxo

### Confirmado no código

A POC possui:

- `DatabaseConnection`: conexão PostgreSQL arbitrária, inclusive credenciais;
- `Report`: nome, descrição, conexão, status, versões e execuções;
- `ReportVersion`: número, SQL, página, layout, parameters, fields, variables, groups e `isPublished`;
- `ReportExecution`: versão, inputs, status, row count, duração, erro e caminho do PDF.

O fluxo permite cadastrar conexão, criar relatório, editar SQL, validar, detectar fields, amostrar dados, configurar o layout, gerar preview e PDF.

### Limitação de versionamento

Apesar do nome `ReportVersion`, a POC normalmente lê a versão mais recente e atualiza o mesmo registro. `isPublished` é um booleano editável; não há ciclo robusto de criação de v2, imutabilidade publicada, ponteiro explícito de produção, aprovação ou rollback. Esse comportamento não atende ao uso operacional do PDT Connect.

## 4.2 SQL dinâmica e parâmetros

### Recursos validados

- editor Monaco;
- parameters nomeados `:nome` convertidos para binds `$n`;
- tratamento de aspas, comentários e dollar strings na conversão;
- validação read-only lexical;
- transação `READ ONLY` e `statement_timeout`;
- limites distintos para sample, preview, PDF e opções;
- descoberta de fields e tipos PostgreSQL;
- parâmetros text/string, integer, decimal, boolean, date, datetime, time, UUID, select e multiSelect;
- obrigatoriedade, default, valor de teste, placeholder, ajuda, opções estáticas e opções via SQL.

### Limitações

- o validador não é um parser PostgreSQL completo;
- opções de parâmetros permitem outra SQL arbitrária;
- a POC depende principalmente de um usuário read-only para a segurança final;
- não há autorização por usuário/loja;
- não há catálogo curado de tabelas, campos ou relacionamentos.

## 4.3 Designer, Inspector e Palette

### Funcionalidades existentes

- drag e resize com `react-rnd`;
- grid, snap, guias, réguas, zoom e pan;
- seleção simples, múltipla e por área;
- alinhamento, distribuição, igualdade de tamanho e centralização;
- camadas e ordem Z;
- copiar/colar componente e estilo;
- undo/redo com histórico limitado;
- grupos lógicos de componentes;
- redimensionamento e ajuste de bands;
- avisos de overflow;
- persistência local de estado de painéis/Inspector;
- árvore de Page, Parameters, Fields, Variables, Bands, Groups e componentes;
- menus contextuais e ações de criação/remoção/reordenação.

O `DesignerPage` concentra grande parte desse comportamento em um componente muito extenso. O recurso está funcional como validação de UX, mas não deve ser copiado como uma unidade para o PDT Connect.

## 4.4 Bands, Groups, Fields, Variables e expressões

### Bands

Title, Page Header, Column Header, Detail, Column Footer, Page Footer, Summary e header/footer por grupo. São persistidos altura, habilitação, fundo, `splitType`, `printWhenExpression` e componentes.

### Groups

Suporta vários grupos ordenados, ordenação dos dados em memória, cabeçalho/rodapé e reset de variável por grupo.

### Fields

São descobertos a partir da consulta e armazenam nome, tipo PostgreSQL/OID, label, nullable, visibilidade e formato.

### Variables

Suporta `count`, `sum`, `avg`, `min` e `max`, com reset por relatório ou grupo. O tipo `page` aparece no modelo/UI, mas não está implementado integralmente no renderer. A propriedade de expressão não constitui uma linguagem de cálculo livre; a agregação efetiva usa operações predefinidas.

### Expressões

`$F`, `$P`, `$V`, `$PAGE_NUMBER` e `$TOTAL_PAGES` são usados em conteúdo e `Print When Expression`. O parser restringe comparações, booleanos e parênteses e não usa `eval`, o que é um bom princípio a preservar.

## 4.5 Componentes e propriedades

Componentes efetivamente renderizados:

- Static Text e Rich Text sanitizado;
- Field Text, Parameter Text e Variable Text;
- Page Number e Date/Time;
- Image;
- Line e Rectangle;
- Table e List.

Componentes apenas representados/limitados:

- Barcode;
- Chart;
- Subreport.

Propriedades existentes incluem posição, tamanho, z-index, visibilidade, bloqueio, modo, fundo, bordas por lado, fonte, ênfases, cor, alinhamentos, padding, line height, letter spacing, overflow, formato, `blankWhenNull`, imagem, linha, retângulo, tabela e `Print When Expression`.

Opções modeladas mas incompletas/desabilitadas incluem `splitType` Prevent/Immediate, Float, Relative to Tallest Object, evaluation time Page/Column/Group, paginação interna de tabela e repeat header.

## 4.6 Preview, renderer, paginação e PDF

### Confirmado no código

- Preview e PDF compartilham uma engine HTML.
- Valores do banco são escapados e Rich Text passa por sanitização limitada.
- O iframe de preview é sandboxed.
- O PDF usa Puppeteer, JavaScript desabilitado e bloqueio de alguns protocolos.
- A paginação é calculada por alturas fixas de bands/blocos.
- Title aparece uma vez; cabeçalhos/rodapés por página; Summary no fim; groups geram seus blocos.
- Bands são essencialmente indivisíveis; tabela não pagina internamente; blocos maiores que a página e keep-together de grupos não são resolvidos de forma robusta.
- PDF é síncrono, sem fila ou worker isolado.
- Imagens HTTP/HTTPS ainda podem permitir SSRF pelo Chromium; o próprio README da POC reconhece a necessidade de allowlist.

## 4.7 O que reaproveitar conceitualmente

| Área | Reaproveitar |
| --- | --- |
| Contrato de layout | Page config, bands, grupos, componentes e estilos com `schemaVersion` explícito |
| SQL | Binds nomeados, limites por finalidade, read-only e descoberta de fields |
| Parameters | Tipos, defaults, validação e formulário gerado por metadados |
| Expressões | Gramática restrita sem JavaScript arbitrário |
| Designer | Fluxos de Palette, Inspector, canvas, propriedades e atalhos |
| Renderer | Um modelo intermediário compartilhado por preview/PDF |
| Qualidade | Testes unitários de parser, expressões, renderer e paginação |

## 4.8 O que deve ser reescrito

| Área | Motivo |
| --- | --- |
| Conexões | O PDT Connect possui somente duas fontes fixas e não deve armazenar conexões arbitrárias |
| Autenticação/autorização | Inexistentes na POC; precisam integrar JWT, permissões dinâmicas, admin e lojas |
| Persistência Prisma | A POC tem schema e banco próprios; o domínio deve nascer no schema real |
| Versionamento | O booleano `isPublished` e a atualização in-place não atendem Draft/Published |
| UI base | Deve usar Layout, tema e componentes do PDT Connect |
| Parameters queryOptions | SQL arbitrária deve virar referência curada ao Data Dictionary |
| SQL safety | Parser/política, roles read-only e limites operacionais mais fortes |
| PDF | Deve sair da requisição pesada e operar em worker/fila ou executor limitado |
| Scheduler/e-mail | Ausentes na POC; devem integrar infraestrutura real e persistir entregas |
| Designer | O monólito precisa ser modularizado por canvas, inspector, palette, history e properties |
| Auditoria/erros | Precisam seguir contratos do PDT Connect e ter correlação/redação |

---

## 5. Arquitetura final proposta

## 5.1 Módulos backend

Estrutura sugerida em `apps/api/src/report-builder`:

- `reports`: CRUD, lifecycle e consulta de catálogo;
- `report-versions`: draft, validação, publicação, rollback e checksum;
- `report-permissions`: integração com catálogo e `ReportAccessPolicy`;
- `report-launchers`: CRUD e projeção autorizada do menu;
- `report-parameters`: schemas, validação e resolução de opções;
- `data-dictionary`: entidades, campos, relacionamentos, introspecção e drift;
- `report-query`: parser, compilador de parâmetros e políticas;
- `report-data-sources`: adapters VRMASTER/PDT_CONNECT e pools;
- `report-execution`: orchestration, limites, histórico e resultados;
- `report-rendering`: modelo intermediário, HTML e expressões;
- `report-pdf`: fila/worker e artefatos temporários;
- `report-schedules`: registro no scheduler, runs, retry e idempotência;
- `report-delivery`: destinatários, anexos e SMTP;
- `report-audit`: eventos de configuração/publicação/acesso.

Dependências devem apontar para contratos. O designer não conhece `pg`; o renderer não conhece Prisma; o scheduler chama o mesmo caso de uso de execução publicada usado pela API.

## 5.2 Módulos frontend

Estrutura sugerida em `apps/web/src/features/report-builder`:

- `catalog`: lista e CRUD administrativo;
- `designer/canvas`;
- `designer/palette`;
- `designer/inspector`;
- `designer/properties`;
- `designer/history`;
- `query-editor`;
- `parameters`;
- `preview`;
- `runner`: rota genérica de execução;
- `launchers`: carregamento e merge de menu;
- `schedules`;
- `executions`;
- `data-dictionary`;
- `api`, `types` e `validation`.

Tipos de contrato podem ser gerados/compartilhados por um pacote próprio do monorepo, sem importar nada da POC.

## 5.3 Fluxo de autoria e publicação

```mermaid
stateDiagram-v2
  [*] --> Draft: criar relatório
  Draft --> Draft: salvar revisões com optimistic lock
  Draft --> Validation: validar SQL, dictionary, layout e acesso
  Validation --> Draft: erros
  Validation --> Published: publicar snapshot imutável
  Published --> NewDraft: criar draft a partir da publicada
  NewDraft --> Validation
  Published --> Published: rollback move o ponteiro para versão publicada anterior
  Published --> Retired: retenção/arquivamento opcional
```

Recomendação:

- versão publicada é imutável;
- salvar o editor altera somente o draft corrente;
- publicar congela o snapshot, calcula checksum, registra usuário/motivo/data e atualiza `publishedVersionId` em transação;
- após publicar, criar um novo draft sob demanda a partir do snapshot;
- rollback troca o ponteiro para uma versão publicada anterior, sem editar históricos;
- optimistic locking (`revision` ou `updatedAt`) impede que duas abas sobrescrevam o mesmo draft silenciosamente.

## 5.4 Entidades/tabelas Prisma propostas

Os nomes são propostas; a migration final deve respeitar convenções já adotadas.

### Núcleo de relatórios

`Report`

- `id`, `key` estável e `slug` único;
- `name`, `description`, `active`;
- `dataSource` (`VRMASTER | PDT_CONNECT`);
- `controlAccess`;
- `permissionId` opcional;
- `storeScopeMode`;
- `draftVersionId` e `publishedVersionId` opcionais;
- created/updated/deleted, createdBy/updatedBy.

`ReportVersion`

- `id`, `reportId`, `version`, `status`;
- `schemaVersion` do documento;
- `sqlText`;
- `pageConfig`, `layout`, `parameters`, `fields`, `variables`, `groups` como JSON inicialmente;
- `checksum`, `revision`;
- createdBy/publishedBy, createdAt/publishedAt;
- unique `(reportId, version)` e `(reportId, checksum)` quando aplicável.

Manter as estruturas do designer em JSON reduz explosão de tabelas e preserva atomicidade do snapshot. Dados que precisam de consulta relacional — launchers, permissões, schedules, destinatários, execuções e dicionário — não devem ficar escondidos no JSON.

`ReportLauncher`

- `id`, `launcherKey` único, `reportId`;
- `parentMenuKey`, `label`, `iconKey`, `order`, `active`;
- timestamps;
- unique coerente para evitar colisões no mesmo pai.

### Execução e auditoria

`ReportExecution`

- `id`, `reportId`, `reportVersionId`, `scheduleId` opcional;
- `source` (`INTERACTIVE | PREVIEW | EXPORT | SCHEDULE`);
- `status` (`PENDING | RUNNING | SUCCESS | FAILED | CANCELLED | LIMIT_EXCEEDED`);
- `requestedByUserId` opcional;
- parâmetros redigidos/snapshot, storeIds efetivos;
- rowCount, duração de query/render/PDF/total, tamanho de saída;
- errorCode, mensagem sanitizada, correlationId;
- startedAt/finishedAt.

`ReportAuditLog`

- report/version/user;
- action (`CREATED`, `UPDATED`, `PUBLISHED`, `ROLLED_BACK`, `ACCESS_CHANGED`, `LAUNCHER_CHANGED`, `SCHEDULE_CHANGED`, etc.);
- before/after, reason, correlationId e timestamp.

### Agendamento e entrega

`ReportSchedule`

- reportId, name, enabled;
- scheduleType, cronExpression/intervalSeconds/timezone;
- parâmetros persistidos e validados;
- `versionPolicy` (`CURRENT_PUBLISHED` recomendado; `PINNED` opcional);
- pinnedVersionId opcional;
- formato (`PDF` inicialmente);
- retry policy e last status/timestamps.

`ReportScheduleRecipient`

- scheduleId, userId;
- unique `(scheduleId, userId)`.

`ReportDeliveryAttempt`

- executionId, recipientUserId, resolvedEmail redigido/normalizado;
- attempt, status, providerMessageId opcional;
- errorCode/mensagem sanitizada, sentAt/createdAt.

### Permissões

Estender `Permission` com metadados explícitos, em vez de depender somente de prefixo:

- `groupPath` ou `categoryKey`;
- `sourceType` (`STATIC | REPORT`);
- `sourceId` opcional;
- `active` para preservar grants quando `controlAccess` for desligado sem exibir permissão inativa.

Alternativamente, criar uma tabela de extensão 1:1 para não alterar muito o catálogo. O código deve ser estável e não conter label, por exemplo `reports:execute:<reportKey>`.

Ao ativar `controlAccess`, relatório e permissão são criados/vinculados em uma transação. Ao desativar, recomenda-se inativar/ocultar a permissão gerenciada e preservar grants para eventual reativação; exclusão em cascata faria o usuário perder configuração silenciosamente.

## 5.5 Endpoints conceituais

Administração:

- `GET/POST /reports`;
- `GET/PATCH/DELETE /reports/:id`;
- `GET/PATCH /reports/:id/draft`;
- `POST /reports/:id/validate`;
- `POST /reports/:id/publish`;
- `POST /reports/:id/rollback`;
- CRUD de launchers e schedules;
- histórico/auditoria/executions;
- CRUD e introspecção do Data Dictionary.

Runtime:

- `GET /report-launchers/menu`;
- `GET /reports/runtime/:reportKey`;
- `GET /reports/runtime/:reportKey/parameters/:parameter/options`;
- `POST /reports/runtime/:reportKey/execute`;
- `POST /reports/runtime/:reportKey/preview`;
- `POST /reports/runtime/:reportKey/export/pdf`.

Cada endpoint runtime resolve o relatório pelo `key`, seleciona a versão publicada, aplica acesso e loja e só então consulta a fonte.

---

## 6. Data Dictionary

## 6.1 Objetivo

O dicionário deve ser um ativo transversal do PDT Connect, capaz de futuramente sustentar filtros, lookups, CRUDs padronizados, formulários, relacionamentos e validações. Ele não deve nascer acoplado exclusivamente ao Report Builder.

## 6.2 Modelo proposto

`DataDictionaryEntity`

- fonte fixa, schema físico, tabela/view física;
- key estável, label singular/plural e descrição;
- tipo (`TABLE | VIEW | MATERIALIZED_VIEW`);
- ativo, curado, permitido para report/query/lookup;
- campo de display padrão;
- política de status/registro válido;
- configuração de escopo de loja;
- hash/snapshot da última introspecção e estado de drift.

`DataDictionaryField`

- entityId, nome físico, key e label;
- tipo PostgreSQL e tipo lógico;
- nullable, primary key, unique;
- visible/searchable/sortable/filterable/selectable;
- sensitive, mask policy;
- format, validation e ordem;
- allowed uses (`REPORT`, `LOOKUP`, `FILTER`, `FORM`, etc.).

`DataDictionaryRelationship`

- source entity/field e target entity/field;
- cardinalidade, optional, label;
- relacionamento físico detectado ou lógico curado;
- ativo e usos permitidos.

`DataDictionarySyncRun` e itens de drift

- fonte, timestamps, status e usuário;
- objetos detectados, novos, alterados, ausentes;
- snapshot técnico e decisões de aprovação/rejeição.

## 6.3 Introspecção e curadoria

1. O adapter consulta `pg_catalog`/`information_schema` com permissão limitada.
2. A execução gera um snapshot e uma proposta de diff.
3. Um administrador aprova inclusões/alterações.
4. Somente metadados ativos e curados ficam disponíveis a Parameters/designer.
5. Remoção física marca drift; não apaga automaticamente metadados usados por versões publicadas.

O runtime nunca deve concatenar schema/tabela/campo recebido do cliente. Identificadores vêm de registros curados, são novamente resolvidos no servidor e passam por quoting seguro.

## 6.4 Escopo de loja no dicionário

Uma entidade que representa loja deve ser marcada como `STORE_ENTITY` e apontar seu campo id/display. Entidades dependentes podem declarar relacionamento até Store e a estratégia de escopo. Essa informação ajuda lookups e futuras telas, mas não autoriza reescrita implícita de qualquer SQL de relatório.

## 6.5 Primeira versão implementada

**Revisão do Dicionário (2026-09-22):** a implementação evoluiu para sincronização automática `PDT_CONNECT` baseada no DMMF/annotations do Prisma, FKs entrantes/compostas na importação, presença física e proteção de campos sensíveis. O catálogo continua persistido e curado, preservando IDs e alterações manuais não governadas pelo schema. Consulte [data-dictionary.md](../database/data-dictionary.md) para a arquitetura efetiva e operação; as limitações listadas abaixo descrevem a primeira entrega histórica.

A primeira versão do Data Dictionary foi implementada como fundação independente do Report Builder, com as seguintes decisões concretas:

- fontes fixas `VRMASTER` e `PDT_CONNECT` atrás de `ReportDataSourceAdapter` e `ReportDataSourceRegistry`;
- schemas permitidos configuráveis por `DATA_DICTIONARY_VRMASTER_SCHEMAS` e `DATA_DICTIONARY_PDT_CONNECT_SCHEMAS`; os defaults são, respectivamente, `public,pdtconnect` e `public`;
- VRMASTER reutiliza o pool do `PgService`; PDT_CONNECT usa um pool `pg` pequeno e separado do adapter Prisma, derivado de `DATABASE_URL`;
- a introspecção executa somente queries fixas sobre `pg_catalog`, dentro de transação `READ ONLY`, com timeout de 10 segundos;
- schema e objeto são validados contra allowlist e contra os objetos realmente retornados pelo catálogo; não há interpolação de identifiers;
- a confirmação reexecuta a introspecção antes de persistir, impedindo que o navegador defina nomes ou tipos físicos;
- tabelas particionadas são tratadas como `TABLE` e materialized views como `VIEW`, pois o contrato inicial expõe somente esses dois tipos;
- relações lógicas entre fontes diferentes são bloqueadas nesta versão;
- não há exclusão física de metadados na API inicial; entidades e relações são ativadas/desativadas;
- `DataDictionarySyncRun`, detecção de drift, metadados de dados sensíveis, usos avançados e escopo de loja permanecem para uma fase posterior.

Esta versão ainda usa as credenciais existentes de cada fonte para a introspecção, embora limite a operação na aplicação a transações read-only e catálogos fixos. A criação de roles PostgreSQL exclusivas de leitura continua recomendada antes de disponibilizar qualquer execução dinâmica de relatórios.

---

## 7. Parameters integrados ao Data Dictionary

## 7.1 Modelo de definição

Preservar tipos e propriedades úteis da POC e adicionar:

- `valueSource`: `MANUAL | STATIC_OPTIONS | DICTIONARY`;
- `dictionaryEntityId`;
- `valueFieldId` e `displayFieldId`;
- filtros curados, ordenação e tamanho da página;
- dependências de outros parâmetros;
- `multiple`, required, default e help text;
- `storeScoped`/papel semântico;
- `sensitive` e política de auditoria.

## 7.2 Lookup seguro

O endpoint de opções recebe somente report, parameter, texto de busca, paginação e dependências. O backend:

1. resolve a versão e definição;
2. valida acesso ao relatório;
3. resolve entity/fields curados;
4. monta a query a partir de identificadores aprovados;
5. aplica filtro de registros válidos;
6. aplica escopo de loja quando a entidade o exige;
7. limita paginação/tamanho;
8. devolve `{ value, label }`.

Na execução, o valor informado é validado novamente em tipo, cardinalidade, existência e loja. Não confiar no select apresentado pela UI.

## 7.3 Parâmetros SQL

- binds sempre posicionais no adapter;
- parâmetros desconhecidos, ausentes ou não usados geram erro de validação/publicação;
- casts são explícitos no SQL ou no compilador;
- arrays/multiSelect exigem convenção única, por exemplo `= ANY(:lojas)`;
- defaults de data relativa para schedules precisam de uma DSL segura (`TODAY`, `START_OF_MONTH`, offset), não JavaScript;
- parâmetros de contexto (`__user_id`, `__allowed_store_ids`, timezone) são server-only e não sobrescrevíveis.

---

## 8. Launchers, menu dinâmico e controle de acesso

## 8.1 Regras de Launcher

- um relatório pode ter zero, um ou vários launchers;
- launcher não cria rota React;
- `parentMenuKey` referencia um nó estático/extensível;
- labels podem mudar sem afetar o vínculo;
- backend só retorna launcher ativo cujo relatório esteja ativo e publicado;
- se `controlAccess=true`, o usuário precisa da permissão dinâmica;
- se a permissão é por loja, possuir ao menos uma loja pode tornar o launcher visível; a execução ainda limita os valores.

## 8.2 Camadas obrigatórias de acesso

| Momento | Verificação |
| --- | --- |
| Menu | Filtrar launcher por relatório/permissão |
| URL direta | Resolver e autorizar relatório publicado |
| Metadados/parâmetros | Não expor definição a usuário não autorizado |
| Lookup | Acesso ao relatório + escopo da entidade/loja |
| Execute | Permissão + versão + lojas + policy SQL |
| Preview | Publicado para usuário normal; draft somente administrador autorizado |
| PDF/export | Repetir todas as verificações, sem confiar em executionId alheio |
| Schedule | Autorizar criação/edição e validar contexto operacional próprio |

Admin `id=0` preserva o bypass global. Para usuários comuns, `controlAccess=false` significa “qualquer autenticado elegível”, não acesso anônimo nem bypass de loja.

## 8.3 Catálogo de permissões

Permissões de relatório devem aparecer em `Relatórios`, com label humana derivada do nome e código estável. O backend deve fornecer `groupPath=relatorios`, eliminando a necessidade de um mapa frontend para cada relatório.

Antes de expandir o recurso, corrigir/testar o endpoint de leitura de permissões cujo decorator está comentado e centralizar a semântica de grants globais/store-scoped. Isso é um pré-requisito de segurança do módulo, não uma refatoração incidental desta fase de planejamento.

---

## 9. Execução, Preview e PDF

## 9.1 Pipeline único

```mermaid
sequenceDiagram
  actor C as Cliente/Scheduler
  participant O as ReportExecutionOrchestrator
  participant A as Access + Store Policy
  participant V as Version/Parameter Validator
  participant Q as SQL Compiler
  participant D as DataSource Adapter
  participant R as Renderer
  participant P as PDF Worker
  participant L as Execution Log

  C->>O: executar reportKey + parâmetros
  O->>A: autorizar operação e lojas
  O->>V: resolver versão e validar inputs
  O->>L: criar RUNNING
  O->>Q: analisar e compilar SQL/binds
  Q->>D: query read-only limitada
  D-->>O: fields + rows + métricas
  O->>R: modelo intermediário
  alt preview
    R-->>C: HTML sanitizado
  else PDF
    R->>P: HTML + page config
    P-->>C: PDF/artefato
  end
  O->>L: SUCCESS/FAILED + métricas
```

Preview e PDF devem usar o mesmo modelo intermediário para evitar divergência. Sample do designer percorre a mesma validação SQL, mas com limite menor e permissão administrativa.

## 9.2 Paginação

A primeira versão pode manter paginação determinística baseada em bands, desde que suas limitações sejam explícitas. Antes de declarar paridade com Jasper, definir e testar:

- bloco maior que área imprimível;
- quebra de detail;
- group header com primeiro detail;
- group footer;
- summary em nova página;
- tabelas/listas longas e repetição de cabeçalho;
- componentes esticáveis;
- fontes e métricas diferentes entre browser/Chromium.

O contrato de layout deve ter `schemaVersion` e migrações puras entre versões.

## 9.3 PDF e artefatos

- geração pesada deve usar worker/executor com concorrência limitada;
- timeout global além do `statement_timeout`;
- Chromium com sandbox, JavaScript desabilitado e rede bloqueada por padrão;
- imagens remotas desabilitadas ou restritas a allowlist com resolução DNS/IP segura contra SSRF;
- sem `file://`;
- fontes empacotadas e determinísticas;
- PDF interativo pode ser stream/temporário;
- schedule registra nome, MIME, bytes/checksum e política de retenção, não caminho local permanente de uma instância;
- definir limite de anexo compatível com SMTP.

**A validar durante implementação:** storage temporário/objeto disponível, runtime do Chromium no deploy, quantidade de workers e limites de anexos aceitos pelo servidor SMTP.

---

## 10. Segurança da SQL

## 10.1 Defesa em profundidade

1. Autenticação JWT e autorização de domínio.
2. Fonte escolhida apenas pelo enum persistido.
3. Parser de AST PostgreSQL, além da normalização lexical.
4. Exatamente uma instrução `SELECT`/`WITH` de leitura.
5. Bloqueio de data-modifying CTE, `SELECT INTO`, `COPY`, locking clauses e comandos utilitários.
6. Política de schemas, tabelas/views e funções.
7. Binds para todos os valores.
8. Papel PostgreSQL read-only com acesso mínimo.
9. `BEGIN READ ONLY`, `statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`, `application_name` e `search_path` controlado.
10. Limites de rows, colunas, bytes por célula, bytes totais e tempo.
11. Cotas/concurrency por fonte e por usuário.
12. Cancelamento do backend PostgreSQL em timeout/abort.
13. Auditoria e métricas sem dados sensíveis.

O parser não substitui privilégios do banco. A policy de funções deve bloquear chamadas perigosas/voláteis e funções `SECURITY DEFINER` não aprovadas. A publicação pode validar dependências contra o Data Dictionary; o runtime repete controles essenciais para detectar drift.

## 10.2 Acesso ao próprio banco PDT Connect

Não usar Prisma para SQL arbitrária. Criar `PdtConnectReportPool` com login distinto, limitado a views/schemas de relatório. Idealmente, expor views estáveis e sanitizadas em um schema específico, reduzindo acesso direto às tabelas internas e evitando que mudanças do Prisma quebrem relatórios.

Views com dados sensíveis devem omitir hashes, tokens, secrets, parâmetros SMTP e conteúdo técnico. O Data Dictionary só publica objetos aprovados.

## 10.3 Acesso ao VRMaster

Reusar endpoint/configuração/observabilidade existentes, mas com credencial read-only dedicada e adapter separado. Não enviar a SQL dinâmica pelo `PgService.query` genérico sem o envelope de segurança.

**A validar durante implementação:** quais schemas/tabelas do VRMaster podem ser expostos, disponibilidade de views próprias, índices necessários e impacto das consultas no banco operacional.

---

## 11. Scheduled Report Email

## 11.1 Fluxo proposto

```mermaid
sequenceDiagram
  participant S as ReportScheduleCoordinator
  participant DB as Prisma
  participant E as ReportExecutionOrchestrator
  participant P as PDF Worker
  participant M as EmailService

  S->>DB: adquirir advisory lock / criar run
  S->>DB: carregar schedule + relatório + recipients
  S->>E: executar versão publicada com snapshot de parâmetros
  E->>P: gerar PDF
  loop destinatário
    S->>DB: criar DeliveryAttempt
    S->>M: enviar anexo
    M-->>S: sucesso/falha
    S->>DB: finalizar tentativa ou programar retry
  end
  S->>DB: finalizar execution e schedule status
```

## 11.2 Parâmetros e versão

- validar parâmetros ao salvar o schedule e novamente ao executar;
- persistir definições relativas de data, não o resultado congelado, quando essa for a intenção;
- registrar no run os valores efetivos usados;
- por padrão resolver `publishedVersionId` no instante do trigger e fixá-lo no run;
- opção `PINNED` somente se houver caso operacional claro;
- se não houver publicada, falhar antes da consulta e registrar motivo.

## 11.3 Destinatários

- selecionar por `userId`, não por texto/e-mail solto;
- validar usuário ativo e e-mail sintaticamente válido ao salvar;
- resolver novamente o e-mail corrente no envio;
- definir política para usuário desativado/sem e-mail;
- deduplicar por e-mail normalizado;
- não expor lista completa em logs comuns.

## 11.4 Sucesso, falha e retry

Separar estado de geração do estado de entrega. Um PDF pode gerar com sucesso e falhar para um destinatário. Cada entrega precisa de tentativas, erro sanitizado e próximo retry. Usar idempotency key como `executionId + recipientUserId + artifactChecksum` para reduzir duplicação em retomadas.

Notificações internas existentes podem comunicar resultado final, mas não substituem `ReportDeliveryAttempt`. `EmailService` deve ganhar suporte explícito a attachment/stream e preservar a configuração SMTP existente.

---

## 12. Estratégia de migração da POC

1. **Congelar a POC como especificação de referência.** Não criar import em package.json, alias TypeScript ou dependência de runtime.
2. **Inventariar contratos.** Registrar schema atual de layout/parameters/fields/variables/groups e criar uma especificação versionada nativa.
3. **Reimplementar fundações no PDT Connect.** Entidades Prisma, adapters, policy SQL, acesso e erros.
4. **Migrar conceitos do renderer com testes.** Reescrever por capacidade, começando por componentes efetivos.
5. **Construir designer modular.** Reproduzir fluxos validados usando o design system real.
6. **Criar importador offline opcional.** Se existirem relatórios reais na POC, exportar JSON, mapear `connectionId` explicitamente para uma das duas fontes, descartar credenciais e validar cada item. O importador não é dependência permanente.
7. **Classificar incompatibilidades por relatório.** SQL bloqueada, componente placeholder, formato incompleto, imagem remota, variável page, paginação complexa.
8. **Comparar resultados.** Fixtures sanitizadas, snapshots estruturais de HTML e golden PDFs com tolerância definida.
9. **Publicar somente após aceite.** Cada relatório migrado nasce como draft e passa por revisão de SQL, acesso, loja e saída.
10. **Remover a POC.** Somente após não haver imports, scripts, fixtures ou documentação operacional dependentes dela.

Não copiar indiscriminadamente o `DesignerPage`, CSS, schema Prisma, configurações Docker ou serviço de conexões. Trechos conceituais devem ser reescritos e testados no contexto real.

---

## 13. Ordem recomendada de implementação

### Fase 0 — decisões e baseline

- aprovar modelo de ameaça, roles read-only, schemas/views liberados e política de loja;
- fechar contrato JSON v1 e conjunto de componentes realmente suportados;
- definir SLAs/limites, storage e worker PDF;
- criar testes de caracterização dos fluxos atuais de permissões/menu/scheduler.

### Fase 1 — Data Dictionary e data sources

- tabelas do dicionário, introspecção/diff/curadoria;
- adapters fixos e pools read-only;
- parser/policy SQL, binds, timeouts e limites;
- health/metrics e testes de ataque.

### Fase 2 — domínio e acesso

- Report/Version/Audit;
- draft, publish, rollback e optimistic lock;
- catálogo dinâmico de permissões e categoria Relatórios;
- `ReportAccessPolicy` e `StoreScopeService`;
- endpoints administrativos sem designer avançado.

### Fase 3 — execução mínima vertical

- SQL editor, validação, fields e sample;
- parameters manuais e Dictionary lookups;
- renderer inicial com texto/field/parameter/variable/bands/groups;
- preview e execução publicada;
- histórico e contrato de erros.

### Fase 4 — designer

- canvas/history/selection;
- Palette, Inspector e properties em módulos separados;
- grid/snap/alinhamento/camadas;
- componentes adicionais de forma incremental;
- migrações de layout por `schemaVersion`.

### Fase 5 — launchers e menu

- `menuKey` nos nós estáticos;
- rota genérica;
- endpoint e merge dinâmico;
- integração com Sidebar e busca global;
- testes de URL direta e alteração/revogação de permissão.

### Fase 6 — PDF operacional

- worker/executor isolado;
- SSRF/network policy, fontes, cancelamento e quotas;
- artifact retention e download autorizado.

### Fase 7 — agendamentos e e-mail

- coordinator reutilizando a infraestrutura existente;
- schedules, recipients, runs e delivery attempts;
- attachment SMTP, retry/idempotência;
- dashboards/logs e notificações internas.

### Fase 8 — migração e hardening

- importação controlada dos relatórios de referência, se necessária;
- performance/carga, caos de banco/SMTP, multi-instância;
- revisão de segurança e auditoria;
- documentação operacional e remoção da POC.

Cada fase deve terminar com migrations revisadas, testes unitários/integração, autorização negativa, rollback e observabilidade. Não esperar o final para validar loja e SQL security.

---

## 14. Estratégia de testes

### Backend

- parser e compilador com aspas, comentários, CTEs, casts, arrays e tentativas de bypass;
- usuário real read-only tentando DML/DDL/funções proibidas;
- permissões controlAccess on/off, grants globais/loja, admin id=0 e URL direta;
- drift do dicionário e identificadores maliciosos;
- publish/rollback concorrente e checksum;
- limites de rows/bytes/timeouts/cancelamento;
- paridade preview/PDF;
- scheduler multi-instância, lock, crash/restart e retry;
- entrega parcial de e-mails e idempotência.

### Frontend

- merge de launchers por `menuKey`, ordem, pai inexistente e iconKey inválido;
- Sidebar e busca global consistentes;
- rota genérica com refresh e acesso revogado;
- parameters dependentes, paginação de opções e valores adulterados;
- designer: undo/redo, drag/resize, serialização e migração de schema;
- tema claro/escuro e responsividade administrativa.

### Aceite de relatórios

- fixture sanitizada por fonte;
- expected fields/row count/agregações;
- HTML sanitizado;
- PDF golden por page size/orientation;
- matriz de loja/usuário/permission;
- execução publicada e schedule na mesma versão.

---

## 15. Riscos principais e mitigação

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| SQL contorna validação | Vazamento/escrita/indisponibilidade | AST + roles mínimas + allowlist + timeouts + quotas |
| Consulta pesada no VRMaster | Degradação operacional | limites, índices/views aprovadas, concorrência e métricas |
| Escopo de loja incorreto | Vazamento entre lojas | contrato obrigatório, validação server-side e testes negativos |
| Permissão apenas no menu | Acesso por URL/API | policy em todos os endpoints/runtime |
| Drift de schema | Relatório quebrado silenciosamente | dictionary snapshot, validação de publicação e alertas |
| JSON de layout evolui sem migração | Relatórios antigos ilegíveis | `schemaVersion` + migradores puros + fixtures |
| Designer monolítico | Manutenção e regressões | módulos separados e estado testável |
| PDF síncrono | timeout/memória | worker limitado, cancelamento e fila |
| Imagem externa | SSRF | rede bloqueada/allowlist e proxy controlado |
| Schedule duplica e-mail | Impacto ao usuário | lock, idempotency key e delivery attempts |
| SMTP aceita anexo menor que PDF | Falha recorrente | limite prévio, compressão/política de link a decidir |
| Desativar access apaga grants | Perda de configuração | permissão gerenciada inativa e grants preservados |
| Rota/menu acoplados a label | Quebra em renomeação | `menuKey` e `launcherKey` estáveis |
| POC vira dependência informal | Impossibilidade de remoção | reescrita nativa, gate de imports e remoção final |

---

## 16. Decisões técnicas pendentes

1. Quais schemas/views de VRMASTER e PDT_CONNECT serão permitidos e por quais roles?
2. Haverá views específicas para relatórios no PDT Connect?
3. Qual parser PostgreSQL será adotado e como será mantida a allowlist de funções?
4. `ReportVersion` terá um draft mutável com revision ou um registro imutável a cada save?
5. Publicação exige aprovador diferente do autor?
6. Qual é a política de relatórios sem escopo de loja?
7. O parâmetro reservado de lojas será obrigatório e qual sintaxe SQL será oficial?
8. Quais componentes entram no MVP: Table/List/Image? Barcode/Chart/Subreport ficam explicitamente fora?
9. Qual nível de paginação precisa ser suportado antes do primeiro uso produtivo?
10. Imagens remotas serão proibidas, proxied ou allowlisted?
11. Qual fila/worker e storage de artefatos existem no ambiente de deploy?
12. Qual retenção de PDF, execução, parâmetros e logs é exigida?
13. Qual limite de linhas, bytes, duração e concorrência por fonte?
14. Schedule usa sempre versão publicada corrente ou também versão fixada?
15. Como tratar destinatário desativado/sem e-mail e entregas parcialmente bem-sucedidas?
16. O SMTP aceita os tamanhos esperados ou será necessário enviar link autenticado?
17. Qual política de inativação/exclusão de permissões dinâmicas e preservação de grants?
18. Quais relatórios/dados da POC realmente precisam ser migrados?
19. O deploy possui múltiplas instâncias da API e Chromium disponível com sandbox?
20. Quem aprova mudanças curadas no Data Dictionary e como o drift será operado?

Os itens de infraestrutura, volumes reais, papéis de banco, SMTP, worker e conteúdo a migrar permanecem **A validar durante implementação**.

---

## 17. Critérios de prontidão antes do primeiro relatório produtivo

- nenhuma dependência ou import da pasta de referência;
- duas e somente duas fontes registradas;
- credenciais read-only testadas com tentativa real de escrita negada;
- policy SQL submetida a casos de bypass;
- Data Dictionary curado para todos os objetos usados;
- versão publicada imutável e rollback testado;
- permissão verificada em menu, URL, metadata, lookup, execução, preview e export;
- escopo de loja testado com usuário global, parcial, sem grant e admin id=0;
- limites e cancelamento funcionando;
- preview e PDF usando a mesma versão/modelo;
- schedule reiniciável, idempotente e com histórico por destinatário;
- logs correlacionáveis sem secrets/dados sensíveis;
- plano de rollback operacional e métricas/alertas definidos;
- POC removível sem afetar build, testes ou runtime.

## 18. Conclusão

A POC demonstrou a viabilidade do produto e oferece uma especificação rica de interação, layout e renderização. A integração correta, porém, é uma reimplementação nativa sobre os mecanismos reais do PDT Connect: Prisma para metadados, adapters PostgreSQL read-only para dados, permissões e lojas centralizadas, menu híbrido por chaves estáveis, publicação imutável, execução auditável e scheduler/SMTP integrados.

O maior risco não está no canvas visual, mas nas fronteiras operacionais: SQL arbitrária, escopo de loja, versionamento em produção, carga sobre o VRMaster, PDF isolado e entrega idempotente. Por isso, essas fundações devem preceder a migração completa do designer.

---

## 19. Primeira versão integrada do domínio e Designer

Em 2026-09-20 foi integrada a primeira versão nativa do domínio de autoria e do Designer, sem imports, cópias de módulos ou dependência de runtime com `poc-report-builder-reference`.

Decisões concretizadas:

- `Report` mantém ponteiros explícitos `draftVersionId` e `publishedVersionId`;
- `ReportVersion` armazena o snapshot atômico de SQL, página, layout, Parameters, Fields, Variables e Groups, com `schemaVersion` e optimistic lock por `revision`;
- uma versão `PUBLISHED` não é alterada: ao editar um relatório sem DRAFT, a API clona a publicada para a próxima versão DRAFT;
- o Designer fica em `apps/web/src/features/report-builder`, separado em catálogo, canvas, Palette/Inspector, propriedades, Report Query, diálogos e utilitários de layout;
- o Report Query utiliza Monaco, parâmetros nomeados convertidos em binds PostgreSQL e os adapters fixos VRMASTER/PDT_CONNECT;
- amostra e detecção de fields executam dentro de transação `READ ONLY`, com timeout e limite, após validação lexical de uma única instrução SELECT/WITH;
- Parameters podem referenciar entidade e fields persistidos no Data Dictionary;
- Print When Expression usa gramática restrita, validada no browser e novamente pela API, sem `eval` ou `new Function`;
- Rich Text é sanitizado com DOMPurify antes de ser exibido no canvas;
- Barcode e Chart permanecem explicitamente como placeholders visuais, sem propriedades de renderização habilitadas;
- `splitType` exposto nesta etapa é somente `Stretch`; modos ainda não implementados não aparecem como opções;
- as permissões administrativas são `reports:consultar`, `reports:manter` e `reports:publicar`; relatórios com `controlAccess` criam código estável `reports:execute:<reportKey>`.

Diferenças deliberadas em relação à POC:

- não há cadastro de conexão, `connectionId` ou credenciais no domínio;
- os componentes e o visual pertencem ao PDT Connect, e não ao kit visual da POC;
- menus contextuais são apresentados de forma plana para manter todas as ações dentro do viewport, sem depender da implementação monolítica de submenus da POC;
- Page size e orientation ficam exclusivamente no painel de propriedades;
- naquele marco do Designer, Preview, PDF, Launcher e paginação ainda estavam fora; a implementação posterior está registrada na seção 20;
- Table permite configurar Fields no Designer, mas paginação interna, repeat header e split de linhas permanecem reservados para a engine final;
- Barcode e Chart só devem deixar o estado de placeholder quando houver renderer real e testes de paridade Preview/PDF.

---

## 20. Primeira versão integrada da engine de execução

Em 2026-09-20 foi integrada a primeira engine central de execução, compartilhada por Preview de DRAFT, execução publicada por Launcher e PDF. O contrato exportado também permite que o futuro agendamento gere PDF com `outputType=SCHEDULED_EMAIL`, sem criar uma segunda engine.

Decisões concretizadas:

- `ReportExecutionEngineService` é o único pipeline de versão, acesso, Parameters, SQL, consistência de Fields, Variables, Groups, paginação, expressões e HTML;
- contexto `designer` exige DRAFT; contextos `runtime` e `scheduled` exigem PUBLISHED no próprio serviço, além da escolha feita pelos controllers;
- SQL continua passando pelo `ReportSqlService` e pelos adapters PostgreSQL `READ ONLY`, com binds, uma única instrução SELECT/WITH, timeout e limites distintos para sample, Preview, execução e PDF;
- Parameters manuais, estáticos e baseados no Data Dictionary são resolvidos e validados no backend; valores de Data Dictionary são novamente verificados na fonte antes da execução;
- o resultado SQL deve corresponder exatamente aos Fields salvos, incluindo rejeição de nomes duplicados e de Groups/Variables que referenciem Fields inexistentes;
- `count`, `sum`, `avg`, `min` e `max` funcionam com reset por relatório e por Group; reset por página é rejeitado explicitamente, sem suporte parcial silencioso;
- múltiplos Groups são ordenados e particionados na ordem definida, gerando Group Header, Detail e Group Footer com Variables do respectivo escopo;
- Print When Expression de Band e componente usa a gramática restrita existente, sem execução de JavaScript;
- o renderer HTML suporta Bands padrão, texto estático, Field, Parameter, Variable, Image, Line, Rectangle, Table, Rich Text sanitizado, Page Number e Date/Time;
- Barcode e Chart continuam identificados no resultado como placeholders sem renderer real;
- Preview usa exatamente o HTML da engine em `iframe sandbox=""`, com CSP sem scripts;
- PDF usa o mesmo HTML via Puppeteer, JavaScript desabilitado, timeout, interceptação de rede e fechamento de Page/Browser em `finally`;
- imagens aceitam apenas `data:image` permitido ou HTTPS público; protocolos inseguros, localhost, IPv4 privado/link-local e literais IPv6 são bloqueados também durante requests/redirecionamentos do Chromium;
- `ReportExecution` persiste versão, usuário, fonte, Parameters redigidos, saída, início/fim, duração, row count, sucesso/falha e erro sanitizado; falhas de validação de Parameters também são registradas;
- a rota genérica publicada exibe o formulário de Parameters e oferece Preview/PDF; autorização dinâmica é repetida na definição, options, Preview e PDF, com bypass global do admin `id=0`;
- o frontend mescla Launchers retornados pelo backend aos nós estáticos por `menuKey`, preservando `protectedRoutes.tsx` como fonte das páginas estáticas e incluindo os itens na busca global.

Validação realizada:

- suites unitárias cobrem Parameters, binds, Variables, múltiplos Groups, Print When, paginação, sanitização, acesso, admin, DRAFT/PUBLISHED e falhas/cleanup de PDF;
- builds de API e web passam;
- em validação integrada local, uma query read-only com três linhas foi detectada, salva, executada em DRAFT, publicada e executada pela rota genérica; Preview e PDF exibiram `Loja A`, `Loja B` e `Loja C`;
- o PDF produzido foi rasterizado com Poppler e inspecionado visualmente;
- o histórico persistido confirmou saídas PREVIEW, LAUNCHER e PDF com status SUCCESS e `rowCount=3` na mesma versão publicada.

Limitações explícitas desta primeira versão:

- somente `splitType=Stretch` está habilitado; uma Band maior que a área útil produz erro claro porque componentes absolutos não são divididos;
- reset de Variable por página não está habilitado;
- Table permanece dentro dos limites absolutos definidos pelo Designer, sem quebra interna autônoma de linhas entre páginas;
- PDF ainda é síncrono e abre um Chromium por exportação (nunca por linha ou página); pool/worker, concorrência e retenção de artefatos continuam pendentes para operação em escala;
- envio agendado por e-mail foi implementado posteriormente conforme a seção 22;
- uma política de allowlist/proxy para domínios de imagens e mitigação de DNS rebinding continua pendente antes de produção aberta.

---

## 21. Finalização de Launchers e permissões dinâmicas

Em 2026-09-20 a navegação dinâmica foi consolidada sem substituir o catálogo estático de rotas React.

Decisões implementadas:

- `protectedRoutes.tsx` continua sendo a fonte de páginas e grupos estáticos; somente nós extensíveis possuem `menuKey` estável (`administrative`, `stock`, `accounting`, `financial`, `fiscal`, `settings` e `settings.reports`);
- o backend mantém uma allowlist equivalente de destinos, impedindo persistência de `parentMenuKey` arbitrário;
- um relatório aceita múltiplos Launchers, com label, destino, ícone permitido, ordem, estado, keywords e `parameterPreset` opcional;
- o editor administrativo usa uma árvore de destinos e catálogo fechado de ícones, sem input livre para `parentMenuKey` ou `iconKey`;
- o menu retorna apenas Launcher habilitado de relatório ativo com versão efetivamente `PUBLISHED`, já filtrado pela permissão dinâmica do usuário;
- o frontend mescla somente os itens retornados pelo backend, ordena-os por `sortOrder`, preserva ícone e inclui keywords na busca global;
- o deep link canônico é `/reports/run/:launcherId`; definição, options, Preview e PDF resolvem novamente o Launcher por UUID no backend e rejeitam Launcher desabilitado, relatório inativo ou sem publicação;
- os endpoints HTTP legados por `reportKey` foram removidos para que não exista um caminho de execução interativa que contorne o estado do Launcher;
- o preset é validado contra os Parameters conhecidos e aplicado novamente no backend, prevalecendo sobre valores enviados pelo cliente; campos predefinidos ficam bloqueados no formulário;
- `controlAccess=false` mantém a política definida no plano: qualquer usuário autenticado pode executar, ainda sujeito às validações de parâmetros e escopo de loja;
- `controlAccess=true` exige a permissão gerenciada em todas as operações publicadas, com bypass do admin `id=0`;
- permissões gerenciadas usam `reports:execute:<report UUID>`, `sourceType=REPORT`, `sourceId=<report UUID>`, categoria `Relatórios` e label igual ao nome atual do relatório; renomear não altera o código;
- desativar/excluir logicamente um relatório inativa sua permissão e o remove do menu/runtime sem apagar grants; uma reativação pode restaurar a permissão e os grants existentes;
- o catálogo e o guard ignoram permissões inativas, e o guard passou a respeitar decorators aplicados tanto no método quanto no controller.
- a leitura de grants de usuário permite acesso próprio, admin `id=0` ou gestor com `permissions:consultar`/`permissions:editar`; usuários autenticados comuns não podem mais consultar grants de terceiros.

Endpoints administrativos adicionados:

- `GET/POST /reports/:reportId/launchers`;
- `PATCH/DELETE /reports/:reportId/launchers/:launcherId`;
- `PATCH/DELETE /reports/:id`, sendo `DELETE` uma desativação lógica.

Endpoints canônicos de execução por Launcher:

- `GET /report-runtime/launchers/:launcherId`;
- `GET /report-runtime/launchers/:launcherId/parameters/:parameterName/options`;
- `POST /report-runtime/launchers/:launcherId/preview`;
- `POST /report-runtime/launchers/:launcherId/pdf`.

---

## 22. Agendamento e envio de relatórios por e-mail

Em 2026-09-20 o tipo de ação `REPORT_EMAIL` foi integrado à infraestrutura existente de Ações Agendadas. Não existe um scheduler paralelo: cada configuração possui um `CodeJob`, é registrada pelo mesmo `CodeJobsService`/`SchedulerRegistry`, usa o mesmo advisory lock PostgreSQL, `CodeJobRun`, execução manual e notificações de sucesso/falha.

Decisões implementadas:

- a configuração específica fica em `ReportEmailSchedule`, vinculada 1:1 ao `CodeJob`; recorrência, timezone, estado, tentativas e notificações permanecem no núcleo de jobs;
- somente o formato PDF é exposto; XLSX não aparece como funcional;
- a execução usa `ReportPdfService` e a engine central com `versionMode=PUBLISHED`, `outputType=SCHEDULED_EMAIL`, `access=scheduled` e usuário de sistema;
- o criador precisa de `codeJobs:editar`, `reports:consultar` e, quando `controlAccess=true`, da permissão dinâmica daquele relatório; o catálogo, a definição, as options do Data Dictionary, o preview, a criação e a edição aplicam essa validação, mantendo o bypass global do admin `id=0`;
- perder a permissão posteriormente não interrompe a ação, porque a execução agendada pertence ao sistema, mas relatório/agendamento precisam continuar ativos e publicados;
- destinatários são exclusivamente usuários ativos do PDT Connect com e-mail válido nesta primeira versão; e-mails externos não são aceitos;
- parâmetros são persistidos como objetos tipados com `STATIC`, `TODAY`, `YESTERDAY`, `START_OF_MONTH`, `END_OF_MONTH` ou `DAYS_AGO`; valores relativos são resolvidos no timezone do job a cada execução;
- selects do Data Dictionary usam o mesmo endpoint seguro de options e o escopo do usuário que configura o agendamento;
- assunto e corpo aceitam apenas substituição declarativa de `{{report.name}}`, `{{execution.date}}` e `{{parameters.nome}}`; não há avaliação de JavaScript e o HTML do e-mail é escapado;
- `EmailService` foi estendido para anexos e continua sendo a única integração SMTP;
- retries são executados pelo próprio `CodeJobsService`, sob o mesmo lock, com limite e intervalo configuráveis; erros são classificados em `VALIDATION`, `SQL`, `TIMEOUT`, `PDF`, `SMTP` ou `INTERNAL`;
- `ReportEmailDelivery` é aberto antes das validações de execução e registra também as falhas anteriores ao PDF; guarda versão, execução, parâmetros redigidos, destinatários, início/fim, duração, status, categoria, erro e tentativa;
- a chave de idempotência por ocorrência impede novo envio quando aquela ocorrência já está registrada como `SUCCESS`;
- notificações usam `NotificationsService.notifyScheduledActionResult` e os mesmos usuários marcados com `recebeNotificacaoAcoesAgendadas`;
- a tela fica em `Configurações > Ações Agendadas > Relatórios por e-mail`, mantendo a experiência do módulo existente e oferecendo preview seguro do assunto, corpo, destinatários e nome do anexo.

Limitações atuais:

- não há destinatários externos nem XLSX;
- a garantia é “não repetir após sucesso persistido”; como SMTP não oferece transação distribuída, uma queda entre a confirmação do servidor SMTP e a gravação de `SUCCESS` pode exigir conciliação operacional;
- as tentativas ficam agregadas no mesmo `CodeJobRun`, com `attemptCount`, enquanto `ReportEmailDelivery` guarda o resultado final e a última categoria de erro.
