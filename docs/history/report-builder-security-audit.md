> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Auditoria de segurança e performance do Report Builder

## Escopo

Auditoria realizada sobre o Report Builder integrado ao PDT Connect, incluindo:

- SQL dinâmica e adapters PostgreSQL;
- fontes `VRMASTER` e `PDT_CONNECT`;
- Preview, Launcher, PDF e execução agendada;
- HTML, Rich Text, imagens e Chromium;
- Parameters e Data Dictionary;
- permissões globais, dinâmicas e por loja;
- Ações Agendadas, SMTP, retry e idempotência;
- histórico, logs, limites e índices.

A pasta `poc-report-builder-reference` não foi alterada nem é dependência da implementação.

## Metodologia

Foram usados quatro tipos de evidência:

1. leitura dos controllers, services, DTOs, adapters, schema Prisma e migrations;
2. testes unitários existentes e novos testes com entradas maliciosas;
3. builds e análise estática dos arquivos alterados;
4. uma consulta operacional somente leitura às duas conexões atualmente configuradas, retornando apenas flags de privilégio — nenhum usuário, senha, host ou connection string foi exibido.

## Resumo executivo

Atualização de 22/09/2026: a revisão funcional passou a rejeitar resultados acima do row cap antes de totais/HTML/PDF e tornou salvar/publicar resistentes a conflitos de versão/revisão. Testes em navegador verificam sandbox da prévia e descarte de respostas obsoletas. Isso **não** fecha os riscos operacionais abaixo: privilégios das conexões e SMTP não foram revalidados nesta rodada, nem houve alteração de roles ou garantias de isolamento por loja.

O módulo possui boas camadas de defesa: autenticação, autorização no backend, binds PostgreSQL, transação `READ ONLY`, `statement_timeout`, row limits, escaping HTML, sanitizer de Rich Text, CSP, iframe sandbox e fechamento de Chromium em `finally`.

Entretanto, a verificação operacional encontrou um risco **CRITICAL**: tanto `PDT_CONNECT` quanto `VRMASTER` estão atualmente conectados com roles superuser, com escrita, criação de objetos e `BYPASSRLS`. A transação read-only reduz o risco de escrita acidental, mas não torna aceitável executar SQL criada por usuários administrativos com uma role superuser. O código agora suporta URLs dedicadas e falha fechado em produção quando a role de reports possui privilégios elevados, mas as roles seguras ainda precisam ser provisionadas e configuradas no ambiente.

Também foram corrigidos riscos **HIGH** de SSRF no PDF, concorrência ilimitada de Chromium, exposição de agendamentos sem permissão dinâmica, vazamento de destinatários no cabeçalho do e-mail, falta de escopo por loja nas permissões dinâmicas e ausência de limites por bytes/páginas/tabela.

Dois riscos altos permanecem por exigirem decisão de arquitetura/operação:

- SQL arbitrária não garante isolamento por loja apenas porque existe um Parameter Loja;
- SMTP não oferece exatamente-uma-vez: uma queda após o servidor aceitar a mensagem e antes do commit pode duplicar o envio no retry.

## Achados classificados

### CRITICAL

#### RB-SEC-001 — Roles PostgreSQL atuais são superuser e possuem escrita

**Estado:** mitigação em código concluída; correção operacional pendente.

**Evidência operacional em 20/09/2026:** nas duas fontes, a role efetiva apresentou `superuser=true`, `createDb=true`, `createRole=true`, `replication=true`, `bypassRls=true`, permissão de criar objetos e escrita em tabelas dos schemas auditados. Os identificadores das conexões não foram registrados.

**Impacto:** uma falha/bypass do filtro textual, uma função customizada ou extensão perigosa pode transformar a SQL de relatório em leitura de arquivos, acesso de rede, bypass de RLS ou alteração de dados. Superuser também invalida a confiança em políticas RLS.

**Correções aplicadas:**

- `PdtConnectDataSourceAdapter` prefere `REPORT_PDT_CONNECT_DATABASE_URL`;
- `VrMasterDataSourceAdapter` prefere `REPORT_VRMASTER_DATABASE_URL` e mantém fallback apenas por compatibilidade;
- `PostgresCatalogAdapter` valida a role quando `REPORT_REQUIRE_READ_ONLY_DB_ROLE=true` ou, por padrão, em `NODE_ENV=production`;
- a validação rejeita superuser, `BYPASSRLS`, `CREATE` no database e escrita nas tabelas permitidas;
- `.env.example` documenta configuração fail-closed.

**Ação obrigatória antes de produção:** criar duas roles não proprietárias, não superuser, sem `BYPASSRLS`, sem criação e com somente `CONNECT`, `USAGE` nos schemas necessários e `SELECT` nas tabelas/views publicadas. Depois preencher as duas URLs dedicadas e validar com `REPORT_REQUIRE_READ_ONLY_DB_ROLE=true`.

Exemplo conceitual, a adaptar por DBA e por fonte:

```sql
CREATE ROLE pdt_report_reader LOGIN PASSWORD '<segredo-gerenciado>';
ALTER ROLE pdt_report_reader SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE pdt_connect TO pdt_report_reader;
GRANT USAGE ON SCHEMA public TO pdt_report_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO pdt_report_reader;
REVOKE CREATE ON SCHEMA public FROM pdt_report_reader;
```

O DBA também deve revisar extensões instaladas, schemas com `USAGE` público, functions `SECURITY DEFINER` e privilégios default. O exemplo não deve ser aplicado cegamente.

### HIGH

#### RB-SEC-002 — Isolamento por loja não é garantido pela SQL arbitrária

**Estado:** mitigação parcial; risco residual aberto.

Antes da auditoria, permissões dinâmicas de Report eram criadas com `useStorePermission=false`; portanto, a restrição já implementada em `ReportParametersService` nunca era ativada. Isso foi corrigido para novos Reports e por migration para permissões `sourceType=REPORT` existentes.

Agora Parameters de Data Dictionary cuja entidade física se chama `Store`, `Stores`, `Loja` ou `Lojas`:

- listam somente lojas autorizadas quando a permissão possui grants por loja;
- rejeitam valor manipulado fora dos grants;
- preservam grant global (`storeId IS NULL`) e bypass do admin `id=0`.

**Limitação estrutural:** a engine não prova que a SQL usa o parâmetro Loja nem injeta predicado automaticamente. Um relatório pode ignorar `:loja` ou consultar outra tabela sem filtro. Logo, controle no formulário não equivale a row-level security.

**Recomendação:** antes de liberar relatórios com dados multi-loja a autores não plenamente confiáveis, escolher uma destas estratégias:

1. views específicas com filtro por contexto e RLS real, executadas por role sem `BYPASSRLS` e não proprietária;
2. contrato obrigatório de escopo por loja validado por AST SQL confiável;
3. catálogo de datasets/views aprovados, em vez de SELECT arbitrário sobre schemas amplos.

Ocultar Launcher ou limitar options não é controle suficiente.

#### RB-SEC-003 — SSRF por imagens HTTPS no Chromium

**Estado:** corrigido.

Antes, qualquer host HTTPS não classificado como IP privado era aceito. Isso deixava dependência de DNS e permitia acesso externo pelo servidor de PDF.

Agora:

- `REPORT_IMAGE_HTTPS_HOSTS` é allowlist exata de hosts;
- allowlist vazia bloqueia toda rede externa por padrão;
- `data:image` continua permitido;
- `http:`, `file:`, localhost, IPs privados/link-local, IPv6 literal e host não listado são bloqueados;
- redirects também passam pela interceptação de requests;
- CSP do HTML contém somente `data:` e os hosts explicitamente configurados.

Mesmo com allowlist, a disponibilidade/segurança DNS do host configurado passa a ser responsabilidade operacional. Preferir imagens embutidas ou um CDN controlado.

#### RB-SEC-004 — Chromium sem limite de concorrência

**Estado:** corrigido.

Cada PDF abre um browser isolado e o fecha em `finally`, mas não havia limite de browsers simultâneos. Foi adicionada fila no singleton `ReportPdfService`:

- `REPORT_PDF_MAX_CONCURRENCY`, default 2, máximo 8;
- `REPORT_PDF_MAX_QUEUE`, default 10, máximo 100;
- fila cheia ou espera acima do timeout retorna 503;
- scheduled PDFs usam o mesmo gate.

Ainda é recomendado aplicar limites de CPU/memória no container/processo.

#### RB-SEC-005 — Agendamentos e entregas podiam ignorar a permissão dinâmica na leitura

**Estado:** corrigido.

Create/update/run-now já verificavam a permissão do Report. Porém listagem, detalhe e histórico de entregas exigiam somente permissão genérica de Ações Agendadas. Isso podia expor configuração, parâmetros e destinatários de um Report protegido.

`ReportEmailSchedulesService.list`, `getAuthorized` e `deliveries` agora filtram/verificam a permissão dinâmica, preservando admin `id=0`.

#### RB-SEC-006 — Destinatários eram expostos entre si

**Estado:** corrigido.

O envio passava todos os usuários no header `To`. Agora relatórios agendados usam `BCC`, e `EmailService` aceita mensagem BCC-only, impedindo que A, B e C vejam os endereços uns dos outros.

#### RB-SEC-007 — Resultado/PDF podia consumir memória desproporcional

**Estado:** corrigido parcialmente.

Row limit não limita o tamanho de cada campo nem a quantidade de páginas produzidas. Foram adicionados:

- `REPORT_MAX_RESULT_BYTES`, default 25 MB;
- `REPORT_MAX_RENDERED_PAGES`, default 500;
- `REPORT_TABLE_MAX_ROWS`, default 1.000 por componente Table;
- gate de concorrência de PDF.

O driver PostgreSQL ainda materializa o resultado antes da checagem por bytes. Para garantias rígidas em volumes maiores, a evolução correta é cursor/streaming com cancelamento e orçamento incremental.

#### RB-SEC-008 — Janela de duplicidade após aceite SMTP

**Estado:** mitigado; aberto.

Há advisory lock por job, chave idempotente única e skip quando a Delivery já está `SUCCESS`. Porém existe uma janela inevitável: SMTP aceita a mensagem, o processo cai antes de persistir `SUCCESS`, e o retry envia novamente.

Foi adicionado `Message-ID` determinístico derivado da `idempotencyKey`, o que ajuda provedores/clientes que deduplicam mensagens, mas SMTP não garante isso.

**Recomendação:** se não puder haver duplicidade, usar provedor com API idempotente ou outbox transacional com confirmação/deduplicação do provedor. Não marcar sucesso antes do SMTP, pois isso criaria perda silenciosa.

### MEDIUM

#### RB-SEC-009 — Parser SQL é defesa em profundidade, não prova formal

**Estado:** fortalecido; limitação documentada.

O parser rejeita writes, DDL, múltiplas statements e funções perigosas conhecidas. A auditoria encontrou que nomes de função entre aspas poderiam escapar da busca textual; isso foi corrigido. Também foram bloqueados `pg_sleep`, advisory locks, família `dblink`, funções de arquivo e funções de controle de backend.

Ainda é possível criar uma função customizada com nome não conhecido. A garantia real deve ser a role dedicada, read-only e sem privilégios de extensões/functions perigosas.

#### RB-SEC-010 — Outer LIMIT não limita custo interno da consulta

**Estado:** aberto.

`SELECT * FROM (<sql>) LIMIT N` limita linhas transferidas, mas `ORDER BY`, agregações, joins ou CTEs podem processar muitos dados antes do LIMIT. `statement_timeout` reduz o impacto, mas não substitui índices, views curadas e limites de recursos PostgreSQL.

Recomendações: `work_mem` conservador para a role, `temp_file_limit`, `idle_in_transaction_session_timeout`, índices nos datasets e monitoração de queries lentas.

#### RB-SEC-011 — Validação estrutural do layout é superficial

**Estado:** aberto.

`SaveDraftDto` valida os containers, mas os objetos internos são JSON genérico. A engine normaliza números e whitelista CSS, porém não existe schema versionado completo com limites de Bands/components/propriedades.

Recomendação: validar o snapshot no save/publish com DTO/Zod/JSON Schema, incluindo quantidade máxima de Bands/componentes, dimensões, strings e enums. O body limit padrão do Express reduz, mas não elimina, abuso por usuário com `reports:manter`.

#### RB-SEC-012 — Parâmetros de auditoria não possuem flag semântica `sensitive`

**Estado:** mitigado; aberto.

O histórico mascara nomes como password/token/secret, connection strings, e-mails e sequências semelhantes a CPF/CNPJ, além de truncar valores. Entretanto, um dado sensível com nome neutro ainda pode ser persistido.

Recomendação: adicionar `sensitive: true` ao metadata de Parameter, sempre persistir `[REDACTED]` e definir retenção para `ReportExecution`/`ReportEmailDelivery`.

#### RB-SEC-013 — Retenção de logs não está definida

**Estado:** aberto.

Índices de consulta existem, mas `ReportExecution`, `CodeJobRun` e `ReportEmailDelivery` crescem indefinidamente. Delivery guarda e-mails completos e parâmetros resolvidos redigidos.

Recomendação: política explícita de retenção/anonimização, job de purge usando a infraestrutura atual e, em grande volume, particionamento por data.

#### RB-SEC-014 — Scheduler segura conexão de advisory lock durante toda a execução

**Estado:** aberto.

`CodeJobsService.executeJob` mantém uma conexão VRMaster/PgService enquanto executa PDF, SMTP e waits de retry. Muitos jobs podem pressionar o pool. Se Reports VRMaster usarem o mesmo fallback, existe risco de starvation. A URL dedicada de Reports reduz o risco, mas o scheduler deveria ter concorrência global própria ou usar locks em conexão/pool separado.

#### RB-SEC-015 — `--no-sandbox` permanece configurável

**Estado:** risco condicional.

O default é sandbox habilitado. `REPORT_PDF_DISABLE_SANDBOX=true` reduz a proteção do Chromium e só deve ser usado em container dedicado, usuário não-root, filesystem read-only e isolamento forte. Não habilitar por conveniência.

### LOW

#### RB-SEC-016 — Busca de options pode gerar scans

`ILIKE '%texto%'` é bindado e limitado a 500 linhas, mas pode fazer scan sem índice adequado. Para entidades grandes, considerar campo de busca normalizado/trigram index e limite mínimo de caracteres.

#### RB-SEC-017 — Metadata de destinatários é dado pessoal

O acesso foi protegido, mas e-mails completos permanecem no histórico por requisito de rastreabilidade. A UI e exports futuros devem mascarar endereços quando o usuário não precisar do valor integral.

## Auditoria SQL detalhada

| Item | Resultado | Evidência |
| --- | --- | --- |
| Somente SELECT/WITH | Controlado | `normalizeSql` exige início SELECT/WITH após comentários. |
| Múltiplas statements | Controlado | `;` fora de strings/comments/dollar quotes só é aceito uma vez no final. |
| Comentários | Controlado com limitação | Line/block comments são mascarados; nested comments não formam bypass conhecido, mas o parser não é uma gramática PostgreSQL completa. |
| Casts PostgreSQL | Controlado | `::` não é confundido com named parameter; teste cobre `:id::integer` e arrays. |
| Bind parameters | Controlado | Valores viram `$1...$n`; repetidos reutilizam posição. |
| Named parameters | Controlado | Apenas `[A-Za-z_][A-Za-z0-9_]*`; textos em strings/comments/identifiers são ignorados. |
| Arrays | Controlado | multiSelect é array bindado e usado com cast/`ANY`; não há concatenação. |
| Injection por valores | Controlado | payload malicioso permanece somente em `values`; teste comprova que não entra no SQL. |
| Identifiers | Controlado | Parameters não interpolam identifiers; Data Dictionary usa allowlist, catálogo e quote após regex estrita. |
| statement_timeout | Controlado | `SET LOCAL` via `set_config`, clamp 100 ms–30 s. |
| Transaction read-only | Controlado | `BEGIN READ ONLY` + rollback em sucesso/erro. |
| Usuário DB | **CRITICAL operacional** | Roles atuais são superuser/write; fail-closed e URLs dedicadas foram adicionados. |
| Row limits | Controlado parcialmente | sample/preview/execution/PDF e hard cap 50k; custo interno e bytes exigem controles adicionais. |

### Casos maliciosos adicionados aos testes

- `WITH ... DELETE ... RETURNING`;
- duas statements e statement smuggling por comentário;
- `COPY ... PROGRAM`, `DO`, `CALL`;
- `dblink`, `set_config`, `pg_sleep`, advisory lock;
- função perigosa quoted: `pg_catalog."pg_read_file"(...)`;
- payload SQL em scalar e array;
- parameter usado como identifier;
- casts PostgreSQL e parâmetros repetidos;
- role superuser/write quando read-only é obrigatório.

### Bypasses residuais considerados

- função customizada ou `SECURITY DEFINER` com nome não listado;
- extensões que realizem rede/arquivo sob outra API;
- operators customizados com efeito colateral;
- queries válidas extremamente custosas;
- SQL que ignora o Parameter Loja.

Todos exigem redução de privilégio no PostgreSQL; ampliar indefinidamente a denylist não é uma garantia suficiente.

## VRMaster

`VrMasterDataSourceAdapter` executa reports em `BEGIN READ ONLY`, aplica timeout e outer LIMIT. Agora aceita pool dedicado por `REPORT_VRMASTER_DATABASE_URL`.

**Risco confirmado:** a conexão atual é superuser/write. Não liberar Report Builder em produção com esse fallback. Criar role dedicada com SELECT somente nos schemas/objetos necessários; idealmente publicar views específicas para reporting em schema próprio.

## PDT_CONNECT

`PdtConnectDataSourceAdapter` usa pool separado do Prisma, mas antes reutilizava as mesmas credenciais de `DATABASE_URL`. Agora prefere `REPORT_PDT_CONNECT_DATABASE_URL`.

INSERT, UPDATE, DELETE, DDL, COPY, DO e CALL são bloqueados no parser; a transação é read-only. Ainda assim, usar as credenciais do Prisma — atualmente superuser/write — permanece proibido para produção pelo novo guard de role.

## Permissões

| Superfície | Controle confirmado |
| --- | --- |
| Menu de Launchers | Apenas launcher/report ativos, PUBLISHED e com grant dinâmico; admin 0 bypass. |
| URL direta | `resolveReport` + `assertAccess`, independentemente da sidebar. |
| Preview de Launcher | PUBLISHED e mesma autorização da URL. |
| PDF de Launcher | Mesma engine e autorização antes do Chromium. |
| Execução | Engine central registra histórico e valida acesso antes da SQL. |
| Preview/PDF do Designer | `reports:manter`; somente DRAFT. É um poder administrativo deliberado. |
| Agendamento configurado | `codeJobs` + `reports:consultar` + permissão dinâmica. |
| Execução agendada | Identidade do sistema, somente PUBLISHED; continua após o criador perder acesso, por decisão arquitetural. |
| Options de Launcher | Autorização dinâmica antes do Data Dictionary. |
| Options de agendamento | Configurador autorizado antes da consulta; execução usa metadata publicada. |
| Admin id=0 | Bypass global preservado. |

## Permissões por loja

O controle disponível é correto para options e validação de um Parameter semanticamente ligado a Store, desde que:

- a entidade física seja reconhecida como Store/Loja;
- o Report tenha `controlAccess=true`;
- a permissão dinâmica use store permissions;
- o grant do usuário não seja global.

A migration desta auditoria habilita `useStorePermission` nas permissões de Report. Isso não substitui RLS. A SQL permanece responsável por usar o parâmetro corretamente até que exista dataset curado ou política de linha no banco.

## HTML e XSS

- Field/Parameter/Variable comuns passam por `escapeHtml`;
- labels/células de Table são escapadas;
- Rich Text substitui expressões com escape e passa por `sanitize-html` com tags pequenas e sem attributes;
- não há `eval`, `new Function` nem scripts no HTML;
- CSS é montado somente de números finitos, enums e cores validadas;
- atributos HTML são escapados;
- Preview usa `iframe sandbox=""`, sem `allow-scripts`;
- CSP bloqueia script, object, frame, base e form;
- imagens usam data URI validada ou HTTPS em allowlist explícita.

Não foi encontrado vetor XSS funcional no subset atual.

## PDF e Chromium

- JavaScript desabilitado;
- request interception antes de `setContent`;
- rede externa bloqueada por default;
- `file:`, `http:`, localhost, metadata link-local e IPs privados bloqueados;
- timeout de launch/navigation/pdf;
- page/browser fechados em `finally`;
- concorrência/fila limitadas;
- sandbox habilitado por default;
- HTML é o mesmo do Preview.

Riscos residuais: consumo elevado por um único documento dentro dos limites, bug nativo do Chromium e configuração insegura de `--no-sandbox`. Executar em container dedicado sem credenciais de cloud no ambiente e com egress bloqueado continua recomendado.

## Data Dictionary

- schemas vêm de allowlist por fonte;
- identifiers passam por regex estrita;
- objeto precisa existir no catálogo permitido e ter SELECT;
- import reintrospecta; o navegador não define nomes físicos;
- consultas de catálogo são fixas e bindadas;
- lookup usa identifiers persistidos/validados e valores bindados;
- search é truncado e row limit é 500;
- relação valida existência, pertencimento do Field e mesma source;
- update altera apenas metadata, nunca schema físico.

Não foi encontrado caminho de DDL ou identifier injection no módulo.

## Scheduler, retry e e-mail

- reutiliza CodeJobs/Cron existentes;
- advisory lock evita duas execuções simultâneas do mesmo job;
- retries respeitam máximo 5 e categoria retryable;
- Delivery possui `idempotencyKey` única;
- SUCCESS anterior é skipped;
- execução sempre usa PUBLISHED;
- relatório/agendamento inativo e destinatário inválido falham antes do SMTP;
- destinatários são enviados em BCC;
- subject/header remove CR/LF;
- corpo HTML é escapado;
- attachment filename é sanitizado;
- `Message-ID` é determinístico por ocorrência;
- notificações de sucesso/falha usam o fluxo existente.

A janela pós-SMTP descrita em RB-SEC-008 permanece.

## Performance

### Limites efetivos

| Controle | Default / clamp |
| --- | --- |
| Designer sample | 100 rows configurável, hard cap 50.000 |
| Preview | 2.000 rows, hard cap 50.000 |
| Launcher | 5.000 rows, hard cap 50.000 |
| PDF/scheduled | 10.000 rows, hard cap 50.000 |
| Query timeout | default 10–30 s, clamp 100 ms–30 s |
| Resultado materializado | 25 MB, clamp até 512 MB |
| Páginas | 500, clamp até 2.000 |
| Table rows | 1.000, clamp até 5.000 |
| Chromium concorrente | 2, clamp 1–8 |
| Fila PDF | 10, clamp 0–100 |
| PDF timeout | 60 s, clamp 1–180 s |

### Índices revisados

- `Report`: `(active, name)`;
- `ReportVersion`: unique `(reportId, version)` e `(reportId, status)`;
- `ReportLauncher`: parent/active/order e report/active;
- `ReportExecution`: report/date, version, user/date e status/date;
- Data Dictionary: source/active, entity/column, relações por endpoints;
- `CodeJob`: actionType/enabled;
- `CodeJobRun`: job/date;
- `ReportEmailDelivery`: idempotency unique, schedule/date, status/date e run.

Os índices atendem aos acessos atuais. O risco de crescimento é retenção, não ausência evidente de índice nas queries auditadas.

## Logs e dados sensíveis

Controles presentes/aplicados:

- connection strings e `password=` são redigidos;
- erros SQL inesperados no logger foram reduzidos a classe/código, sem mensagem arbitrária do driver;
- Parameters por nome sensível são mascarados;
- e-mail, connection string e sequências CPF/CNPJ-like são mascarados;
- arrays/strings são truncados;
- SMTP não devolve credenciais em erro;
- SQL completa não é gravada em `ReportExecution`.

Pendências: flag `sensitive` por Parameter, retenção, mascaramento de recipient e revisão LGPD.

## Mudanças realizadas nesta auditoria

1. bloqueio ampliado de funções PostgreSQL perigosas, incluindo quoted identifiers;
2. novos testes de SQL maliciosa, binds, arrays, casts, comments e identifiers;
3. fail-closed para role PostgreSQL privilegiada em produção;
4. suporte a URLs dedicadas read-only para ambas as fontes;
5. imagens externas default-deny com allowlist explícita e CSP correspondente;
6. gate de concorrência/fila do Chromium;
7. limites por bytes, páginas e linhas de Table;
8. autorização dinâmica em list/get/deliveries de schedules;
9. store-scoped dynamic permissions e migration dos registros existentes;
10. BCC para destinatários e Message-ID idempotente;
11. redaction adicional e logger técnico sem mensagens arbitrárias de driver;
12. testes de read-only transaction, role privilegiada, store grants, PDF SSRF/concorrência e schedules.

## Gate recomendado para produção

Não considerar o Report Builder pronto para produção até:

1. provisionar e configurar as duas roles read-only dedicadas;
2. executar smoke test com `REPORT_REQUIRE_READ_ONLY_DB_ROLE=true`;
3. confirmar que não existe function/extension perigosa executável pela role;
4. decidir e implementar a garantia de isolamento por loja para SQL arbitrária;
5. aceitar formalmente a semântica at-least-once do SMTP ou adotar provedor idempotente;
6. configurar e testar limites conforme memória/CPU reais do ambiente;
7. definir retenção e classificação de Parameters sensíveis.

## Validação executada

- API: 16 suites focadas e 77 testes aprovados na revalidação final;
- API (suíte completa): 97 suites e 546 testes aprovados; 13 suites/13 testes legados, fora do Report Builder, falharam por dependências Nest ausentes nos respectivos módulos de teste (`PrismaService`, `PgService` ou `HttpService`); 1 suite e 13 testes foram ignorados;
- Web: 8 testes estruturais do Report Builder aprovados;
- API: ESLint dos arquivos alterados sem erros; o único warning encontrado foi corrigido;
- API: Prettier aprovado;
- Prisma: schema validado;
- API: build Nest aprovado;
- Web: build TypeScript/Vite aprovado, mantendo apenas o aviso já conhecido de chunk acima de 500 kB;
- conexão: probe read-only de privilégios executado nas duas fontes, sem imprimir credenciais ou endpoints.

As execuções Jest focada e completa precisaram de `--forceExit` devido a handles abertos preexistentes ao final do processo. Todas as 77 assertions focadas terminaram antes da saída forçada; investigar os handles é recomendável. As 13 falhas da suíte completa foram preservadas como pendência preexistente e não foram corrigidas nesta auditoria para evitar refatoração fora do escopo.

## Conclusão

As barreiras de aplicação agora são substancialmente mais fortes e os principais riscos de SSRF, XSS, concorrência e autorização possuem testes. A pendência mais importante não é de frontend nem de parser: é substituir as credenciais superuser atualmente usadas por roles PostgreSQL mínimas. Sem isso, a defesa `READ ONLY + denylist` não deve ser tratada como fronteira de segurança suficiente.
