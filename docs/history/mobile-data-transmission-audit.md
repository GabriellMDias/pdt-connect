> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Auditoria técnica da coleta e transmissão offline do PDT Mobile

Data da auditoria: 3 de agosto de 2026  
Escopo: `apps/mobile`, `apps/api`, SQLite local, PostgreSQL/VRMaster acessado por `PgService` e rotinas offline compartilhadas.  
Foco primário: Balanço em inventário geral, com mais de 20 aparelhos e conectividade instável.

## 1. Resumo executivo

Antes das correções, o lançamento de Balanço e seu evento já eram criados de forma atômica no SQLite e o `eventId` já era persistente. A API também já possuía um receipt único por `event_id` no schema `pdtconnect`, no mesmo PostgreSQL utilizado pelas gravações de negócio. Essas bases estavam corretas, mas não eram suficientes para a garantia ponta a ponta.

Foram confirmados riscos concretos:

- **perda do efeito no servidor por abandono da fila:** eventos `failed/permanent`, ACK permanente e jobs após oito tentativas podiam deixar de ser selecionados automaticamente, embora não existisse confirmação de persistência;
- **lotes acima do contrato histórico de 25:** o caminho legado aceitava `batchLimit: 100` e a proteção existia apenas por convenção no engine novo; o DTO da API não declarava o máximo;
- **evento permanentemente em `processing`:** um receipt legado nesse estado retornava `event_in_progress` para sempre;
- **efeito parcial seguido de retry:** o processor era capturado dentro da transação externa sem savepoint. Se escrevesse parcialmente e depois lançasse uma exceção de aplicação, o receipt de erro e a escrita parcial poderiam ser confirmados juntos;
- **concorrência no Balanço:** a soma `SELECT quantidade` seguida de `UPDATE` não bloqueava o item. Dois celulares com eventos diferentes e legítimos podiam ler a mesma quantidade anterior e um incremento sobrescrever o outro;
- **concorrência nas movimentações de estoque:** Troca, Consumo e Produção liam `produtocomplemento.estoque` e depois gravavam um valor absoluto sem bloquear a linha. Em PostgreSQL 11 real, 20 débitos simultâneos sobre estoque 100 terminaram em 99, embora 20 logs tivessem sido inseridos;
- **concorrência no acumulador de Troca:** `pc.troca` também era lido e regravado sem lock, permitindo que eventos distintos sobrescrevessem o total um do outro;
- **eventos órfãos de job:** um evento criado enquanto já existia job ativo da mesma rotina não era acrescentado ao snapshot; eventos de outra rotina dependiam de um novo acionamento para ganhar job;
- **poison event bloqueando outras rotinas:** ACK negativo ou ausente mantinha o item do job em `retry`; como existe um único job ativo, um evento inválido de Balanço podia impedir que uma Ruptura válida, por exemplo, ganhasse seu próprio job;
- **ACK ambíguo:** a associação por `Map(eventId)` aceitava silenciosamente chaves repetidas e não exigia metadados inequívocos para confirmar sucesso;
- **recuperação incompleta no ciclo de vida:** o bootstrap e a volta de conectividade retomavam o sync geral, mas não retomavam sempre a transmissão persistida.

As correções mantêm a mesma interação do usuário. Não foram criadas telas, botões, conferências, confirmações, dashboards, notificações ou etapas de finalização.

Após as correções, para eventos tecnicamente válidos e aceitos pela regra de negócio, o mecanismo fornece:

```text
at-least-once delivery
+
idempotent processing
=
effectively-once business effect
```

Isso significa que um evento não confirmado permanece retransmissível e que o mesmo `eventId`, mesmo recebido diversas vezes ou depois de uma resposta perdida, produz no máximo um efeito. Não significa transação distribuída entre celular e servidor nem garantia absoluta contra perda física/corrupção do aparelho. Os limites estão em [Riscos residuais](#10-riscos-residuais).

Rotinas afetadas pelo componente compartilhado: **Balanço, Ruptura/Perdas e quebras, Troca, Consumo e Produção**.

A validação final não se limitou aos testes unitários. Ela executou a máquina real de estados e as operações de claim/ACK sobre SQLite, fechou e reabriu o arquivo durante falhas, percorreu a cadeia real de migrations 1–21 e executou a API, Balanço, a movimentação compartilhada de estoque e Troca contra PostgreSQL 11 efêmero e isolado. Na simulação determinística com seed `0x5eed2026`, 20 dispositivos criaram 20.000 eventos válidos e convergiram para 20.000 efeitos, sem efeito duplicado por `eventId`, perda, abandono permanente ou lote maior que 25. Essa evidência vale para as condições injetadas e para o schema mínimo do teste; não equivale a uma afirmação de impossibilidade absoluta de falha em produção.

## 2. Arquitetura encontrada

### 2.1 Fluxo ponta a ponta

```mermaid
flowchart TD
  UI["Interação existente da rotina"] --> LOCAL["createLocal...Entry"]
  LOCAL --> TXL["Transação SQLite exclusiva"]
  TXL --> BUSINESS["Tabela local da rotina"]
  TXL --> OUTBOX["sync_outbox_events: payload snapshot + eventId"]
  OUTBOX --> ENQUEUE["enqueuePendingSyncOutbox / auto_after_save"]
  ENQUEUE --> JOB["transmission_jobs + transmission_job_items"]
  JOB --> CLAIM["Lease e claim de até 25 eventos"]
  CLAIM --> HTTP["POST /api/mobile/sync/outbox"]
  HTTP --> DTO["PushMobileSyncEventsDto: 1..25"]
  DTO --> API["MobileSyncService: um evento por transação"]
  API --> RECEIPT["pdtconnect.mobile_event_receipts UNIQUE(event_id)"]
  RECEIPT --> SAVEPOINT["SAVEPOINT do efeito de negócio"]
  SAVEPOINT --> PROCESSOR["Processor da rotina"]
  PROCESSOR --> DOMAIN["Serviço de negócio / tabelas VRMaster"]
  DOMAIN --> RECEIPT_OK["receipt = processed"]
  RECEIPT_OK --> COMMIT["COMMIT PostgreSQL"]
  COMMIT --> ACK["ACK por eventId: processed ou duplicate"]
  ACK --> TXACK["Transação SQLite de confirmação"]
  TXACK --> SUCCESS["outbox = success + receiptId + processedAt"]
```

O `MobileSyncService` monta o ACK dentro do callback, mas `PgService.transaction` somente devolve o resultado depois de executar `COMMIT`. Portanto, o controller não responde antes do commit.

### 2.2 Persistência local

As cinco rotinas seguem o mesmo padrão:

1. geram um UUID uma única vez;
2. montam o payload completo;
3. calculam o hash do envelope;
4. dentro de `runInTransaction`, inserem a linha de negócio e `sync_outbox_events`;
5. armazenam `payload_json` como snapshot, sem reconstruí-lo a partir de catálogo ou tela no retry.

Evidências principais:

- Balanço: `apps/mobile/src/features/balanco/data/balanco-db.ts`, `createLocalBalancoEntry`;
- Ruptura: `apps/mobile/src/features/rupture/data/rupture-db.ts`, `createLocalRuptureEntry`;
- Troca: `apps/mobile/src/features/troca/data/troca-db.ts`, `createLocalTrocaEntry`;
- Consumo: `apps/mobile/src/features/consumo/data/consumo-db.ts`, `createLocalConsumoEntry`;
- Produção: `apps/mobile/src/features/producao/data/producao-db.ts`, `createLocalProducaoEntry`;
- transação e concorrência SQLite: `apps/mobile/src/database/client.ts` e `database-write-coordinator.ts`.

O SQLite usa `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000` e uma fila de escrita exclusiva. Falha em qualquer uma das duas inserções reverte ambas.

### 2.3 Seleção, lote e transporte

O caminho operacional atual é:

```text
enqueueAutomaticPendingSyncOutbox / enqueuePendingSyncOutbox
→ enqueuePersistedTransmission
→ createTransmissionJobSnapshot
→ executePersistedTransmissionJob
→ claimTransmissionBatch
→ pushMobileSyncEvents
→ POST /mobile/sync/outbox
```

Há também o caminho legado `flushPendingSyncOutbox`, ainda usado pelo seed/debug de performance. Os dois caminhos agora normalizam o limite para `1..25`, e os dois reaceitam qualquer `failed`. A seleção de mais baixo nível também limita a 25, impedindo que um chamador futuro contorne a regra.

### 2.4 API, idempotência e bancos

`DeviceSyncController.pushOutbox` autentica o dispositivo, resolve o ator original de cada evento e chama `MobileSyncService.pushDeviceEvents`. O endpoint JWT legado `/api/mobile-sync/events/push` usa o mesmo DTO e o mesmo serviço.

O DTO aceita de 1 a 25 eventos, valida `eventId` como UUID e rejeita `eventId` repetido dentro do mesmo request. Essa última regra evita que um único response contenha dois ACKs para a mesma chave — situação que o mobile, corretamente, trata como ambígua.

Cada evento do array é processado individualmente em uma transação PostgreSQL. Dentro dela:

1. `findByEventId(... FOR UPDATE)` procura o receipt;
2. se `processed` e hash/ator forem iguais, retorna `duplicate` sem executar o processor;
3. se não existir, insere receipt `processing` protegido por `uq_mobile_event_receipts_event_id`;
4. cria savepoint;
5. grava o efeito de negócio;
6. marca o receipt `processed`;
7. libera o savepoint e confirma a transação;
8. somente então a resposta alcança o controller.

As transições `processing → processed|temporary_error|permanent_error` verificam `rowCount = 1`. Se a linha não estiver no estado esperado, a transação falha em vez de emitir ACK incompatível com o receipt persistido. Para receipts `processed` legados cujo `processed_at` esteja nulo, o ACK `duplicate` usa o `updated_at` persistido como metadado temporal, sem reexecutar o efeito.

O schema `pdtconnect` e as tabelas de negócio são acessados pelo mesmo `PoolClient` e pela mesma transação de `PgService`. Não foi criada tabela de idempotência em outro banco e não há alegação de atomicidade entre bancos diferentes. Nenhuma alteração de estrutura foi feita no VRMaster.

No Balanço, a transação ainda adquire:

- `pg_advisory_xact_lock(hashtext('mobile-sync:balance:<store>:<balance>:<product>'))`, serializando eventos do mesmo item, inclusive antes de existir `balancoestoque`;
- `FOR SHARE OF b` no cabeçalho, permitindo produtos diferentes em paralelo e bloqueando uma finalização concorrente até o commit;
- `FOR UPDATE` na linha existente de `balancoestoque`.

Para as rotinas que alteram estoque, `StockMovementService.getProductSnapshot` agora usa `FOR UPDATE OF pc` sobre `produtocomplemento`. O lock é adquirido antes do cálculo `estoque anterior → estoque atual` e permanece até o commit do mesmo `PoolClient`. Isso serializa o produto/loja compartilhado por Troca, Consumo e Produção. Troca adquire ainda o mesmo lock na consulta que lê `pc.troca`, antes de calcular e gravar seu acumulador. Ruptura não faz read-modify-write de estoque: seu efeito é uma inserção independente em `rupturacoletor`.

### 2.5 Invariantes auditados

| # | Invariante | Resultado depois da correção |
| - | ---------- | ----------------------------- |
| 1 | Todo dado confirmado localmente possui evento durável | Atendido pelas transações locais das cinco rotinas |
| 2 | Todo evento não confirmado permanece retransmissível | Atendido para `pending`, qualquer `failed` quando o backoff vence e `sending` com lease expirado |
| 3 | O mesmo evento mantém o mesmo identificador | Atendido; `event_id` é PK local e o envelope reutiliza esse valor |
| 4 | O servidor persiste cada identificador no máximo uma vez | Atendido por receipt único + transação + processor no mesmo banco |
| 5 | Resposta perdida após commit não duplica | Atendido; retry retorna `duplicate` |
| 6 | Estado intermediário não trava indefinidamente | Atendido por lease, migration 021 e recuperação de receipt `processing` |
| 7 | Lote nunca excede 25 | Atendido em policy, claims e DTO da API |
| 8 | Falha parcial não marca os demais incorretamente | Atendido por transação por evento e ACK inequívoco por `eventId` |
| 9 | Payload igual com IDs diferentes é legítimo | Atendido; deduplicação não usa conteúdo de negócio |
| 10 | Sucesso local somente após confirmação | Atendido; exige ACK único `processed/duplicate`, `receiptId` e `processedAt` |

## 3. Máquina de estados da outbox

```mermaid
stateDiagram-v2
  [*] --> pending: transação local cria negócio + evento
  pending --> sending: claim atômico + batchId + lease
  failed --> sending: retry devido
  sending --> success: ACK único processed/duplicate
  sending --> failed: rede, timeout, HTTP, ACK ausente/ambíguo ou erro individual
  sending --> failed: lease expirado após crash/restart
  failed --> failed: nova falha; backoff cresce, elegibilidade permanece
  success --> [*]
```

Regras:

- `success` é o único estado terminal de transmissão da outbox;
- `failure_class=permanent` legado é convertido para `temporary` e também é selecionado mesmo antes da migration;
- não existe mais exaustão terminal por quantidade de tentativas; `attempt_count` serve para backoff e diagnóstico;
- `sending` possui lease. Se o processo morrer, `recoverAbandonedSyncOutboxEvents` o devolve a `failed/temporary` com o mesmo `eventId`;
- jobs usam `pending`, `running`, `waiting_network`, `retry` e `cancelling` como estados ativos. `success`, `partial_success`, `failed` e `cancelled` são histórico do job, não prova de persistência da outbox;
- um ACK negativo/ausente fecha o item daquela execução como `failed`, mas mantém a outbox em `failed/temporary`, com o mesmo `eventId` e `next_attempt_at`. Assim o job histórico termina, outra rotina elegível avança e o evento original volta em um job posterior;
- a criação de snapshot e o seletor de recuperação ignoram somente o evento cujo `next_attempt_at` ainda está no futuro; isso impede que o poison event seja reanexado imediatamente e volte a monopolizar o único job ativo;
- itens ativos deixados dentro de job terminal antigo são fechados sem apagar a outbox, permitindo criar novo job;
- falha de autenticação, 401/403, 408/409/429, 5xx, timeout, DNS, conexão fechada, resposta vazia ou inválida nunca marca `success`.

O job possui lock/lease e índice único de job ativo por instalação. Duas chamadas locais podem ser iniciadas, mas somente uma adquire `execution_id`; no Android, o WorkManager também usa trabalho único `APPEND_OR_REPLACE` e rede `CONNECTED`. A API continua idempotente independentemente desse lock local.

## 4. Matriz das rotinas

| Rotina | Evento | Tabela local | Processor | Endpoint | Idempotência | Retry | Teste |
| ------ | ------ | ------------ | --------- | -------- | ------------ | ----- | ----- |
| Balanço | `balance.item.recorded` | `balance_entries` + `sync_outbox_events` | `BalanceItemRecordedProcessor` | `POST /api/mobile/sync/outbox` | receipt por `eventId`; efeito serializado por loja/balanço/produto | job persistido, lote 25, backoff, lease e retomada | SQLite compartilhado + PostgreSQL real: mesmo ID, 20 IDs, primeira inserção e finalização concorrente |
| Ruptura / perdas e quebras | `rupture.item.reported` | `rupture_entries` + `sync_outbox_events` | `RuptureItemReportedProcessor` | mesmo endpoint | mesmo receipt por `eventId` | mesma máquina compartilhada | carga compartilhada + contrato do `PoolClient` transacional |
| Troca | `exchange.item.recorded` | `exchange_entries` + `sync_outbox_events` | `ExchangeItemRecordedProcessor` | mesmo endpoint | receipt + lock de produto/loja no estoque e acumulador `troca` | mesma máquina compartilhada | PostgreSQL real: 20 trocas simultâneas preservam estoque 80, acumulador 20 e 20 logs |
| Consumo | `consumption.item.recorded` | `consumption_entries` + `sync_outbox_events` | `ConsumptionItemRecordedProcessor` | mesmo endpoint | receipt + lock de produto/loja no serviço compartilhado antes do acumulador diário | mesma máquina compartilhada | carga compartilhada + contrato do `PoolClient` + teste real do lock compartilhado |
| Produção | `production.item.recorded` | `production_entries` + `sync_outbox_events` | `ProductionItemRecordedProcessor` | mesmo endpoint | receipt + lock de cada produto movimentado no serviço compartilhado | mesma máquina compartilhada | carga compartilhada + contrato do `PoolClient` + teste real do lock compartilhado |

Não foram encontrados eventos separados de cabeçalho/criação/alteração/exclusão nessa outbox. Os cinco eventos são lançamentos independentes sobre entidades de catálogo previamente sincronizadas. A ordem de claim é `created_at, event_id` e a ordem do job é `transmission_job_items.id`. Um evento em backoff não impede eventos independentes posteriores. Para Balanço, adições e remoções são incrementos assinados e o efeito é serializado por item.

## 5. Problemas encontrados e correções

| ID | Severidade | Evidência / cenário | Consequência antes | Correção e teste |
| -- | ---------- | ------------------- | ------------------ | --------------- |
| P1 | Crítico | `resolveTransmissionAcknowledgement`, `claimTransmissionJob`, `flushPendingSyncOutbox`: erro permanente ou oito tentativas viravam terminal | evento local preservado, mas nunca mais enviado automaticamente | a outbox não confirmada permanece `failed/temporary` sem exaustão, conserva o `eventId` e volta a ser selecionada depois do backoff; teste de erro + nova sincronização |
| P2 | Crítico | caminho legado aceitava `batchLimit: 100`; proteção de 25 não existia no DTO e não era defensiva nos claims | rejeição `events must contain no more than 25 elements`; aproximadamente 100 eventos podiam migrar para erro e ser ignorados | clamp `1..25` em policy/claims e `@ArrayMaxSize(25)`; testes 26, 50, 100, 1.000 e carga |
| P3 | Alto | receipt existente com status `processing` sempre retornava `event_in_progress` | retry infinito sem nova tentativa de processamento | receipt `processing` legado é retomado na transação; teste de regressão na API |
| P4 | Crítico | processor era capturado sem savepoint dentro da transação que também armazenava o receipt | escrita parcial poderia ser confirmada com receipt de erro e reaplicada no retry | savepoint por evento; rollback do efeito antes de `markFailed`; teste verifica sequência SAVEPOINT/ROLLBACK/RELEASE |
| P5 | Crítico | `BalancoService.registerMobileEntry`: leitura-soma-atualização sem lock | dois celulares podiam perder um incremento legítimo | advisory lock por item, lock compartilhado do cabeçalho e `FOR UPDATE` do item; teste de SQL e carga concorrente |
| P6 | Alto | `createTransmissionJobSnapshot` retornava o job ativo sem anexar novos eventos; não criava automaticamente o próximo escopo | evento durável podia ficar órfão até ação futura | anexa novos eventos do mesmo escopo e cria job de recuperação para a outbox restante após término/bootstrap |
| P7 | Alto | ACKs eram reduzidos a `Map(eventId)`; duplicidade de chave, ID desconhecido e sucesso sem metadados podiam passar sem validação integral | evento errado/ambíguo podia ser marcado como sucesso | indexa somente um conjunto estruturalmente válido, rejeita ID desconhecido/duplicado e exige `receiptId` e `processedAt` válido; resposta parcial associável confirma somente os IDs inequívocos |
| P8 | Alto | bootstrap/retorno de rede retomava apenas sync geral; `waiting_network` dependia de novo gatilho | retry podia atrasar indefinidamente, sobretudo fora do Android | retomada da transmissão no bootstrap, app ativo, conectividade e após o sync geral; task persistida permanece registrada |
| P9 | Médio | reparo de schema procurava a migration mais recente, embora ela já não fosse a migration que criava `sync_jobs` | drift de schema podia não ser reparado | reparo seleciona explicitamente migrations de `sync_jobs` e `transmission_jobs`; testes existentes + typecheck |
| P10 | Alto | dois elementos com o mesmo `eventId` no mesmo lote geravam ACKs `processed` e `duplicate` com a mesma chave | o contrato de ACK por ID ficava ambíguo para o mobile | `@ArrayUnique(eventId)` rejeita o request; teste do DTO e teste HTTP no controller |
| P11 | Alto | updates de conclusão do receipt não verificavam se alguma linha ainda estava em `processing` | uma transição perdida poderia produzir ACK sem estado persistido correspondente | updates condicionais com `RETURNING` e exigência de exatamente uma linha; testes do repositório e rollback do serviço |
| P12 | Alto | confirmação/falha local atualizava a outbox somente por `event_id`, sem exigir `sending` nem confirmar uma linha alterada | um ACK poderia ser refletido no item do job sem que a outbox tivesse realizado a transição correspondente, ocultando estado obsoleto ou corrida local | operações compartilhadas exigem `status='sending'` e `changes = 1`; testes em SQLite real cobrem sucesso, falha e rejeição de estado incompatível |
| P13 | Médio | o harness anterior reproduzia SQL próprio para claim/confirmação, não reiniciava o arquivo SQLite e não registrava seed | regressões nas operações de produção, persistência após restart e reprodução exata podiam escapar apesar de o teste passar | harness passou a importar as operações reais, usar arquivo temporário reaberto, jobs persistidos reais, falhas semânticas e PRNG `0x5eed2026`; a cadeia de migrations ganhou teste real com rollback intermediário |
| P14 | Crítico | `StockMovementService`: `SELECT pc.estoque` seguido de `UPDATE ... SET estoque = valor_absoluto`, sem lock | eventos diferentes de Troca, Consumo ou Produção podiam manter todos os logs/receipts e mesmo assim perder deltas de estoque; no teste PostgreSQL 11, 20 débitos esperavam 80 e produziram 99 | `FOR UPDATE OF pc` antes do cálculo; repetição real passou com estoque 80 e 20 logs |
| P15 | Crítico | `TrocaService`: leitura de `pc.troca` e escrita absoluta posterior, também sem lock | duas trocas legítimas sobre o mesmo produto podiam sobrescrever o acumulador | lock da mesma linha na consulta do produto; 20 transações reais passaram com `estoque=80`, `troca=20` e 20 `logtroca` |
| P16 | Alto | ACK negativo/ausente deixava `transmission_job_items.status='retry'`; o índice permite um único job ativo e snapshots de outro escopo retornavam o job existente | um poison event mantinha o job vivo e atrasava indefinidamente eventos válidos de outra rotina | o item encerra a execução como falha histórica, a outbox continua retransmissível, e snapshot/recuperação respeitam `next_attempt_at`; testes SQLite provam que o poison em backoff não entra no novo job e Ruptura elegível é escolhida |

## 6. Garantias antes e depois

| Garantia | Antes | Depois | Evidência |
| --------- | ----- | ------ | --------- |
| Persistência local durável | Sim, para as cinco rotinas | Sim, preservada | `createLocal...Entry` + `runInTransaction` + payload snapshot; migrations reais preservam ID/payload |
| Retry após erro | Parcial; permanente/8 tentativas podiam parar | Sim na outbox, sem limite terminal antes de confirmação; jobs individuais podem terminar e ser recriados | policy, repositórios e migration 021 |
| Recuperação após crash | Lease existia, mas retomada do job tinha lacunas | Sim, lease + bootstrap/app/rede/background | scheduler, engine e migration |
| Lote máximo de 25 | Convenção apenas no engine novo; caminho legado podia usar 100 | Sim, defesa em profundidade no mobile e API | testes 26/50/100/1.000 e DTO |
| Idempotência na API | Receipt único já existia | Mantida e endurecida | `uq_mobile_event_receipts_event_id`, lock de linha, hash/ator, ACK duplicate e IDs únicos no lote |
| Atomicidade da persistência | Mesma transação, mas exceção de aplicação podia confirmar efeito parcial | Efeito e receipt são indivisíveis por savepoint no mesmo PostgreSQL | `MobileSyncService.processReceipt` |
| Concorrência entre dispositivos | Mesmo `eventId` deduplicava; eventos distintos podiam perder soma do Balanço, estoque ou acumulador de Troca | Deduplicação + serialização por item/produto | locks de `BalancoService`, `StockMovementService` e `TrocaService`; testes PostgreSQL reais |
| Poison event entre rotinas | Um item em retry mantinha o único job ativo e outro escopo não ganhava job | Job histórico termina; outbox falha continua elegível depois do backoff; outros eventos devidos avançam | policy e snapshots sobre SQLite real |
| Resposta perdida após commit | Duplicate era possível de reconhecer | Confirmado: um efeito e ACK duplicate no retry | SQLite/fault harness e PostgreSQL real |
| Confirmação SQLite | Update não exigia estado anterior nem comprovava uma linha alterada | Exige `sending` e exatamente uma linha antes de concluir o item | `sync-outbox-operations.test.ts` sobre SQLite real |

## 7. Testes executados

### 7.1 Comandos e resultados

| Projeto | Comando | Resultado |
| ------- | ------- | --------- |
| Mobile — regressão completa | `npm.cmd test` em `apps/mobile` | 118/118 testes aprovados em 50,9 s; inclui SQLite real, migrations, poison/backoff, fault injection e carga |
| Mobile — tipos | `npm.cmd run typecheck` | aprovado |
| Mobile — lint completo | `npm.cmd run lint` | aprovado sem erro |
| API — módulos relevantes + PostgreSQL habilitado | `PDT_AUDIT_PG_URL=postgresql://postgres:***@127.0.0.1:55439/pdt_audit npm.cmd test -- --runInBand src/mobile-sync src/adm/balanco src/stock-movement/stock-movement.service.spec.ts src/db/pg/pg.service.spec.ts` | 14 suítes e 78/78 testes aprovados em 87,2 s, incluindo os 10 testes PostgreSQL reais |
| API — PostgreSQL 11 real e isolado | mesmo env, com `src/mobile-sync/mobile-sync.postgres.integration.spec.ts` | antes dos locks, 2/10 falharam e estoque esperado 80 terminou em 99 nos dois cenários concorrentes; depois dos locks, 10/10 passaram em 63,1 s; contêiner e volume anônimo efêmeros removidos; nenhum banco configurado pela aplicação foi acessado |
| API — build/tipos | `npm.cmd run build` | aprovado |
| API — lint direcionado | `npx.cmd eslint <17 arquivos TypeScript alterados>` a partir de `apps/api` | aprovado sem erro |
| Migrations SQLite 1–21 | incluído no comando mobile direcionado | instalação nova chega a `user_version=21`; migration 021 repetida preserva dados; falha controlada no meio da migration reverte schema e não avança `user_version` |

### 7.2 Cobertura dos cenários obrigatórios

| Cenário | Cobertura |
| ------- | --------- |
| envio normal; retry sequencial; retry já processado | `transmission-fault-integration.test.ts` e `mobile-sync.service.spec.ts` |
| duas requisições simultâneas do mesmo evento | PostgreSQL real: um receipt, um efeito, ACKs `processed + duplicate` |
| queda antes da API; timeout; 500 antes do commit; falha de banco | fault harness; nenhum efeito e evento novamente elegível |
| resposta perdida depois do commit | servidor persiste, mobile não confirma, retry recebe duplicate |
| reinício com pending/failed/sending | SQLite em arquivo temporário fechado e reaberto, operação real de lease recovery, snapshot persistido e migration 021 |
| app fecha após resposta e antes do commit local | ACK local ausente; retry do mesmo ID não duplica |
| dois sincronizadores locais | segundo claim real não seleciona item já `sending`; lease válido e job possuem exclusão |
| 26, 50, 100 e 1.000 | formação exata `25+1`, `25+25`, quatro e quarenta lotes; nenhum `> 25` |
| erro no meio, resposta parcial e ACK ambíguo | válidos confirmados por ID; ausente, duplicado, desconhecido ou sucesso sem metadados continuam elegíveis |
| evento criado durante job ativo | operação real de snapshot anexa ao mesmo job; job terminal com item ativo é normalizado sem confirmar a outbox |
| poison event e outra rotina válida | item do job falha sem confirmar a outbox; seletor ignora o backoff futuro e escolhe a outra rotina elegível |
| token expirado e HTTP 401/403/408/409/429/5xx | 401 tenta renovar uma vez; sem confirmação, todos preservam retry |
| evento antigo/migrations/NULL/defaults | cadeia real 1–21, migration 021 repetida, payload/ID/sucesso preservados e rollback sem avanço de versão |
| payload idêntico com IDs distintos | testes de serviço e carga: IDs distintos permanecem efeitos legítimos independentes |
| dois ou mais celulares no mesmo Balanço | PostgreSQL real: 2 e 20 clientes concorrentes; todos os incrementos preservados, primeira inserção única e produtos diferentes entram na região crítica em paralelo |
| 20 movimentos simultâneos do mesmo estoque | PostgreSQL 11 real: pré-correção terminou em 99; pós-correção terminou em 80 com 20 logs |
| 20 Trocas simultâneas do mesmo produto | PostgreSQL 11 real: pós-correção terminou em estoque 80, acumulador `troca` 20 e 20 logs de troca |
| savepoint, falha de conclusão e falha de commit | escrita parcial é revertida antes do receipt de erro; falha de `markProcessed` desfaz o efeito; `PgService` não devolve resultado quando `COMMIT` falha |
| finalização concorrente | lock compartilhado do cabeçalho faz a finalização aguardar; lançamento iniciado antes conclui, lançamento posterior é rejeitado pela regra existente |
| processor das cinco rotinas | Balanço, Ruptura, Troca, Consumo e Produção encaminham exatamente o mesmo `PoolClient` recebido do receipt |
| nova sincronização com erro existente | válidos posteriores drenam; erro permanece elegível |

### 7.3 Simulação de 20 dispositivos

O teste `transmission-fault-integration.test.ts` usa SQLite real em arquivo temporário, as mesmas funções de claim, lease recovery e confirmação da produção e um snapshot persistido de job com 20.000 itens. O arquivo é fechado e reaberto durante reinicializações injetadas. O servidor determinístico modela receipt e efeito atômicos, serializa o mesmo `eventId` e distingue falha antes do servidor, erro antes do commit, commit com resposta perdida, requisição duplicada, ACK parcial e ACK inválido. Os eventos são distribuídos igualmente entre Balanço, Ruptura, Troca, Consumo e Produção. Não usa o fluxo visual.

Resultado reproduzível com seed fixa `0x5eed2026`:

```text
dispositivos lógicos:                    20
eventos por dispositivo:              1.000
eventos únicos criados:              20.000
eventos transmitidos:                20.000
efeitos de negócio persistidos:      20.000
receipts processados:                20.000
requisições de lote:                    954
requisições HTTP totais:              1.019
retries:                              3.450
respostas perdidas após commit:          52
requisições duplicadas:                  88
falhas de rede antes do servidor:        23
HTTP 500 antes do commit:                32
timeouts sem resposta:                   24
ACKs parciais:                            47
ACKs inválidos:                           30
reinicializações do worker:               33
leases expirados recuperados:          1.300
gatilhos locais simultâneos:               7
outbox pending:                            0
outbox failed:                             0
outbox sending:                            0
jobs ativos:                               0
jobs travados:                             0
duplicidades de efeito por eventId:        0
eventos perdidos:                          0
eventos permanentemente travados:          0
maior lote observado:                     25
lotes acima de 25:                         0
```

Assim, no teste:

```text
quantidade de eventos únicos coletados
=
quantidade de efeitos de negócio persistidos
=
20.000
```

O teste separado em PostgreSQL real comprovou a transação e a concorrência de Balanço, do serviço compartilhado de estoque e de Troca em schema mínimo, mas não processou os 20.000 eventos no banco real. O harness de carga prova as fronteiras compartilhadas de transporte, persistência local, retry, ACK e deduplicação; não substitui carga em homologação com schema, latência, hardware e integrações equivalentes aos de produção.

## 8. Arquivos alterados

| Arquivo | Justificativa |
| ------- | ------------- |
| `apps/mobile/src/features/transmission/engine/transmission-policy.ts` | outbox retransmissível sem tornar o job histórico bloqueante, limite 25, decisão de retomada e validação integral dos ACKs |
| `apps/mobile/src/features/transmission/engine/transmission-routines.ts` | fonte única para as cinco rotinas reais da outbox |
| `apps/mobile/src/features/transmission/engine/transmission-engine.ts` | preservar retry em qualquer falha sem confirmação |
| `apps/mobile/src/features/transmission/background/transmission-scheduler.ts` | recuperação de órfãos e retomada automática |
| `apps/mobile/src/database/repositories/transmission-jobs.repository.ts` | anexar eventos, recuperar itens/jobs, claim 25 e confirmação por ID |
| `apps/mobile/src/database/repositories/transmission-job-snapshot.ts` | operação transacional testável que anexa eventos, normaliza itens órfãos e exclui falhas ainda em backoff |
| `apps/mobile/src/database/repositories/sync-outbox.repository.ts` | selecionar todo `failed` devido, clamp 25 e localizar outbox retransmissível |
| `apps/mobile/src/database/repositories/sync-outbox-operations.ts` | claim, seletor devido, recuperação de lease e transições locais de sucesso/falha compartilhadas entre produção e testes SQLite reais; todas validam a pré-condição aplicável |
| `apps/mobile/src/database/repositories/sync-jobs.repository.ts` | contabilizar também falhas legadas/permanentes como operações pendentes |
| `apps/mobile/src/features/mobile-sync/services/mobile-sync-service.ts` | endurecer o caminho legado para 25/retry/ACK |
| `apps/mobile/src/features/mobile-sync/api/mobile-sync-api.ts` | última barreira defensiva de 25 imediatamente antes do HTTP |
| `apps/mobile/src/features/sync/services/sync-enqueue.service.ts` | reutilizar o cadastro único de rotinas |
| `apps/mobile/src/features/sync/background/sync-scheduler.ts` | iniciar transmissão pendente depois do sync geral |
| `apps/mobile/app/_layout.tsx` | retomar jobs no bootstrap, app ativo e retorno da rede, sem UI nova |
| `apps/mobile/src/database/migrations/021-recover-unconfirmed-outbox.ts` | recuperar dados legados não confirmados |
| `apps/mobile/src/database/migrations/index.ts` | registrar versão 21 |
| `apps/mobile/src/database/migrator.ts` | reparar drift pelas migrations corretas |
| `apps/mobile/src/database/schema-repair-policy.ts` | plano explícito de reparo: schema v19 de sync e v20+recuperação v21 de transmission |
| `apps/mobile/src/database/migrations/019-sync-operation-progress.test.ts` e `apps/mobile/src/database/schema-repair-policy.test.ts` | regressão do encadeamento de migrations e seleção nominal do reparo |
| `apps/mobile/src/database/repositories/sync-outbox-operations.test.ts` | claim/ACK/falha com transições reais e rejeição de confirmação fora de `sending` |
| `apps/mobile/src/database/repositories/transmission-job-snapshot.test.ts` | evento criado durante job ativo, próximo escopo, job terminal, poison em backoff e contadores finais |
| `apps/mobile/src/database/migrations/021-recover-unconfirmed-outbox.test.ts` e `migration-chain.integration.test.ts` | migration repetida, dados preservados, instalação 1–21 e rollback atômico sem avanço de versão |
| `apps/mobile/src/features/transmission/engine/transmission-policy.test.ts`, `transmission-routines.test.ts` e `transmission-fault-integration.test.ts` | ACKs adversos, HTTP/autenticação, retries, leases, reinícios, lotes e carga determinística de 20.000 eventos |
| `apps/api/src/mobile-sync/dto/push-mobile-sync-events.dto.ts` | contrato máximo de 25 |
| `apps/api/src/mobile-sync/mobile-sync.service.ts` | savepoint, recovery de processing e tipo transacional explícito |
| `apps/api/src/mobile-sync/mobile-sync.receipts.repository.ts` | locks por `eventId` e transições condicionais de receipt com confirmação de uma linha |
| `apps/api/src/adm/balanco/balanco.service.ts` | serialização concorrente e coordenação com finalização |
| `apps/api/src/stock-movement/stock-movement.service.ts` | lock por produto/loja antes do read-modify-write de estoque compartilhado por Troca, Consumo e Produção |
| `apps/api/src/adm/troca/troca.service.ts` | lock antes do read-modify-write do acumulador de troca |
| `apps/api/src/mobile-sync/mobile-sync.controller.spec.ts` e `dto/push-mobile-sync-events.dto.spec.ts` | contrato HTTP/DTO para vazio, UUID, repetição, 25 aceitos e 26 rejeitados |
| `apps/api/src/mobile-sync/mobile-sync.concurrent.spec.ts` | mesmo ID simultâneo, IDs distintos com payload igual e resposta perdida após commit |
| `apps/api/src/mobile-sync/mobile-sync.postgres.integration.spec.ts` | dez provas opt-in em PostgreSQL local isolado da idempotência, savepoint e concorrência real de Balanço, estoque e Troca |
| `apps/api/src/mobile-sync/mobile-sync.receipts.repository.spec.ts` | `FOR UPDATE` e transições que exigem uma linha |
| `apps/api/src/mobile-sync/processors/transactional-client.contract.spec.ts` | mesmo `PoolClient` nas cinco rotinas |
| `apps/api/src/db/pg/pg.service.spec.ts` | ACK posterior ao commit e falhas de callback/commit |
| `apps/api/src/adm/balanco/balanco.concurrency.spec.ts` | 2/20 clientes, primeira inserção, produtos diferentes e finalização concorrente |
| `apps/api/src/mobile-sync/mobile-sync.service.spec.ts` e `apps/api/src/adm/balanco/balanco.service.spec.ts` | regressões de idempotência, savepoint, receipt e SQL de locks |
| `apps/api/src/stock-movement/stock-movement.service.spec.ts` | regressão explícita do `FOR UPDATE OF pc` no snapshot de estoque |
| `docs/history/mobile-data-transmission-audit.md` | este relatório |

Nenhum arquivo de `apps/web`, tela mobile, componente visual ou fluxo de finalização foi alterado.

## 9. Migrations

### 9.1 Migration SQLite 021

Nome: `recover_unconfirmed_outbox_events`.

Operações:

- converte `sending` legado/interrompido em `pending` e limpa locks/lease;
- converte `failed/permanent` em `failed/temporary` sem alterar `event_id` ou payload;
- reabre itens falhos/transmitindo de jobs ativos como `retry`;
- fecha itens ativos órfãos dentro de jobs terminais, deixando a outbox intacta para novo job;
- recupera jobs ativos interrompidos para `retry` e recalcula contadores;
- cria `idx_sync_outbox_retry_eligible(status, next_attempt_at, store_id, event_type, created_at, event_id)`.

Compatibilidade:

- nenhuma linha de outbox é apagada;
- `success` nunca é rebaixado;
- `event_id`, `payload_json`, `payload_hash`, `attempt_count` e metadados de servidor são preservados;
- funciona com eventos antigos e valores de retry legados;
- usa `CREATE INDEX IF NOT EXISTS` e updates condicionais; o teste executa `up` duas vezes;
- o migrator envolve cada migration e `PRAGMA user_version` na mesma transação, de modo que falha intermediária não avança a versão.
- o reparo de drift não depende da última migration por posição: recompõe `sync_jobs` pela v19 (que encadeia v14/v18 quando ausente) e `transmission_jobs` pela v20 seguida da recuperação v21, tudo em transação.

Reversão: não se deve restaurar eventos para `permanent` ou `sending`, pois isso reintroduziria o risco. Para rollback de código, mantenha os dados recuperados. O índice pode ser removido com `DROP INDEX IF EXISTS idx_sync_outbox_retry_eligible` em procedimento controlado, mas não há necessidade funcional de removê-lo.

### 9.2 PostgreSQL

Não foi necessária nova migration. A tabela `pdtconnect.mobile_event_receipts` e o índice único `uq_mobile_event_receipts_event_id` já existiam. O bootstrap usa `CREATE UNIQUE INDEX IF NOT EXISTS`: se uma instalação antiga já contiver duplicidade, a criação falha visivelmente; não há exclusão ou consolidação silenciosa. O efeito de negócio e o receipt usam a mesma transação e o mesmo banco.

## 10. Riscos residuais

### 10.1 Finalização externa do Balanço

O lock do cabeçalho garante que uma finalização que concorra com uma transação de lançamento já iniciada aguarde o commit. Porém, um evento que permaneça somente no celular e chegue ao servidor **depois** de o Balanço ter sido finalizado continua sendo rejeitado pela regra existente.

Esse cenário exige coordenação da finalização com as outboxes de todos os aparelhos, validação/reconciliação pós-contagem ou mudança da regra de negócio. Todas essas opções conflitam com as restrições desta auditoria. O evento não é apagado nem marcado como sucesso; permanece retransmissível e diagnosticável, mas seu efeito não pode ser garantido sem reabrir/alterar a regra externa. Esquecer um aparelho e finalizar foi explicitamente definido como fora do escopo.

### 10.2 Execução em background no iOS

No Android, WorkManager/JobScheduler oferece trabalho persistido, requisito de rede e backoff. No iOS, `expo-background-task` é oportunístico e o sistema operacional decide quando conceder execução. A fila continua durável e é retomada no bootstrap, ao voltar ao app, ao recuperar rede e em background quando permitido, mas não existe garantia de prazo se o usuário nunca mais abrir o aplicativo e o iOS não conceder tempo de background.

### 10.3 Evento permanentemente inválido

Por segurança, até ACK `permanent_error` não é interpretado como confirmação de persistência. Um evento inválido não bloqueia os válidos posteriores, mas continuará na outbox com backoff. Sua próxima tentativa ocorre em uma execução elegível disparada por novo salvamento, bootstrap, retorno ao app, recuperação da rede ou background concedido. Não foi criado polling contínuo independente nem tratamento humano para poison events, pois o escopo proíbe reconciliação manual, tela ou fluxo adicional.

### 10.4 Limites físicos e distribuídos

- desinstalação, limpeza de dados, perda/destruição do aparelho antes de transmitir ou corrupção irrecuperável do armazenamento podem eliminar o único SQLite existente;
- falta de espaço pode impedir a própria transação local; nesse caso o app não deve considerar o lançamento salvo;
- celular e servidor não compartilham uma transação ACID. A garantia é construída por durabilidade local, at-least-once e idempotência no servidor;
- indisponibilidade indefinida de rede, autenticação revogada ou banco indisponível adia indefinidamente a persistência, mas não muda o evento para sucesso nem remove sua elegibilidade;
- o teste automatizado não mede throughput real do PostgreSQL/VRMaster de produção. Para dimensionamento de madrugada, recomenda-se repetir o mesmo perfil em homologação isolada, sem dados reais e sem alterar o fluxo do aplicativo.

### 10.5 Receipts `processing` herdados de versões não atômicas

O código atual pode retomar com segurança um receipt `processing` porque o lock de linha exclui outra transação ativa e, na implementação corrigida, receipt e efeito pertencem à mesma transação. Entretanto, um receipt `processing` muito antigo, criado por uma versão que eventualmente tenha confirmado efeito fora dessa transação, não contém prova suficiente para decidir automaticamente se o efeito já ocorreu. Reprocessá-lo pode duplicar um efeito histórico; ignorá-lo pode perder o efeito. Resolver essa ambiguidade exigiria evidência idempotente no próprio lançamento histórico ou reconciliação, que não existe para esses dados e foi excluída do escopo. Nenhum dado antigo foi apagado ou marcado como processado por presunção.

### 10.6 Diferenças entre o harness e a infraestrutura real

A suíte `mobile-sync.postgres.integration.spec.ts` foi executada contra PostgreSQL 11 local e efêmero, com database obrigatoriamente chamado `pdt_audit`; ao final, o contêiner e seu volume anônimo de dados sintéticos foram removidos. Ela usa os serviços e queries reais de receipt, Balanço, movimentação de estoque e Troca, mas cria apenas o subconjunto mínimo das tabelas necessário aos dez cenários. A carga de 20.000 eventos, por sua vez, usa receipts determinísticos em memória no lado servidor e SQLite real no mobile. Ainda falta prova de carga contra uma homologação com o schema VRMaster completo, triggers, latência, pool, hardware e demais integrações. Os processors das cinco rotinas tiveram o encaminhamento do mesmo `PoolClient` verificado; Ruptura, Consumo e Produção não foram executados contra todas as tabelas reais de homologação nesta rodada.

O caminho nativo de renovação do token no Axios/Expo foi verificado por código, typecheck e harness semântico (401 seguido de uma renovação), mas não foi exercitado em um runtime Android/iOS com servidor de autenticação real. Portanto, a preservação da outbox está comprovada; a integração nativa completa da renovação continua sendo uma evidência de homologação pendente.

## Conclusão

Os problemas concretos de lote maior que 25, abandono após erro, poison event bloqueando outra rotina, `processing` interrompido, ACK ambíguo, efeito parcial, confirmação SQLite sem pré-condição e corridas de Balanço, estoque e acumulador de Troca foram corrigidos. A API rejeita IDs repetidos no mesmo lote, valida cada transição do receipt e não devolve sucesso quando o commit falha. Nas condições reproduzidas, 20.000 eventos válidos convergiram para 20.000 efeitos e 20.000 receipts, com zero efeito duplicado por `eventId`, zero evento perdido, zero evento permanentemente travado e zero lote acima de 25. No PostgreSQL real, os cenários que antes terminaram com estoque 99 passaram a terminar em 80, e 20 Trocas convergiram para acumulador 20. Eventos diferentes com payload igual continuam distintos. Nenhuma confirmação local ocorre antes de ACK inequívoco posterior ao commit, e nenhuma alteração visual ou operacional foi introduzida. As limitações de aparelho, disponibilidade indefinida, finalização anterior à chegada do evento, background do iOS e diferenças de homologação permanecem explicitamente fora dessa igualdade observada.
