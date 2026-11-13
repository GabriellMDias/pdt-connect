> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Investigação e correção de lock órfão na sincronização mobile

Data da auditoria: 2026-08-19  
Escopo: aplicativo mobile offline-first, SQLite/outbox, transmissão automática e manual, sincronização global e idempotência da API.

## Resumo executivo

O texto `Já existe uma transmissão de balanço em andamento` não era derivado das coletas de Balanço. Ele era produzido por `background-job-coordinator.ts` depois de consultar `transmission_jobs` por meio de `getActiveTransmissionJob()`. Essa consulta considerava como transmissão ativa qualquer job nos estados `pending`, `running`, `waiting_network`, `retry` ou `cancelling`, mesmo sem `execution_id` e sem lease vivo.

Foram encontradas três falhas que, combinadas, reproduzem o cenário observado:

1. estados persistidos de fila ou retry eram tratados como uma execução efetivamente em andamento;
2. a criação de um snapshot de outra rotina devolvia o job antigo de Balanço, sem anexar o evento de NF Entrada ao job; simultaneamente, o status `pending` da NF era apresentado como `sending`;
3. se as coletas/outbox do Balanço fossem removidas, o `ON DELETE CASCADE` apagava os itens do job, mas mantinha a linha de `transmission_jobs` com contadores antigos. O engine verificava `pending_items` antes de recalcular os contadores, retornava o job para `retry` e repetia esse ciclo indefinidamente.

Limpar todos os dados resolvia porque removia também a linha órfã de `transmission_jobs`, não porque existisse uma transmissão ativa no servidor.

Não há evidência histórica suficiente para determinar se o primeiro abandono no dispositivo real foi causado por perda de rede, encerramento do processo ou exceção: antes desta correção os erros do enqueue automático eram descartados e não havia telemetria estruturada de aquisição/liberação do lock. A cadeia persistente que transforma qualquer desses gatilhos no bloqueio indefinido foi reproduzida em SQLite real e corrigida.

## Fluxo anterior que produzia o problema

1. A coleta de Balanço criava, na mesma transação SQLite, `balance_entries` e um evento imutável `balance.item.recorded` em `sync_outbox_events`.
2. A transmissão automática criava um registro em `transmission_jobs`, anexava o evento em `transmission_job_items`, adquiria o job e mudava o evento para `sending` com `locked_by` e `lease_expires_at`.
3. Uma interrupção podia deixar o job persistido em `running`, `waiting_network` ou `retry`.
4. A NF Entrada criava seu evento `incoming_invoice.conference.submitted` como `pending`.
5. O trigger da NF convertia qualquer estado diferente de `success`/`failed` em `transmission_status = 'sending'`; portanto, um evento apenas enfileirado aparecia como “enviando”.
6. `createTransmissionJobSnapshotInTransaction()` encontrava o job antigo de Balanço. Como o escopo era diferente, retornava esse job e não anexava o evento da NF.
7. A sincronização manual chamava `assertSyncCanBeCreated()`, que considerava o job persistido como transmissão ativa mesmo sem execução/lease vivo e emitia a mensagem observada.
8. A limpeza do Balanço apagava outbox e itens do job, mas não o job. Como o engine lia `pending_items` antigo antes de executar `finishTransmissionJob()`, o job sem itens voltava continuamente para `retry`.
9. Outras rotinas continuavam atrás do único job ativo. A limpeza completa do aplicativo removia a linha órfã e aparentava corrigir o problema.

## Causa raiz

A causa raiz foi a divergência entre dois conceitos:

- **job persistido que ainda possui trabalho ou retry**, usado como fila durável;
- **execução viva**, que exige `status running/cancelling`, `execution_id` e `lock_expires_at` futuro.

O coordenador usava o primeiro conceito como lock global. Além disso, não havia reconciliação atômica abrangente para jobs sem itens, itens já confirmados, `sending` sem proprietário, contadores obsoletos e espera de uma rotina enquanto outra já tinha evento elegível.

O problema não estava na mensagem em si. A mensagem apenas expunha o estado incorreto de `transmission_jobs`.

## Constatações por mecanismo auditado

### Sincronização global

`sync_jobs` é uma fila persistente separada da outbox. A execução grava `execution_id`, lease, checkpoint e progresso; exceções conhecidas terminam em `waiting_network`, `waiting_auth`, `retry` ou `failed` e limpam a execução. Um processo encerrado não executa o `finally`, mas o job `running` é recuperado pelo lease e continua do checkpoint. A transmissão não faz parte das fases da sincronização global e é retomada quando esta termina.

Antes da correção, a exclusão mútua era verificada antes da criação do sync, enquanto o claim ocorria depois. A verificação adicional dentro da transação de `claimSyncJob()` fecha a corrida com uma transmissão que adquira o lock nesse intervalo.

### Transmissão automática e manual

As duas modalidades chegam ao mesmo `enqueuePersistedTransmission()` e ao mesmo engine. `trigger_source` controla apresentação/resultado automático, não cria outro protocolo de envio. O Balanço automático, Balanço manual, NF Entrada, NF Saída, Ruptura, Troca, Consumo e Produção compartilham `transmission_jobs`, `transmission_job_items` e `sync_outbox_events`; por isso um job de Balanço órfão afetava as outras rotinas.

### SQLite, rede, exceção e encerramento

O payload e o `event_id` são persistidos antes de qualquer chamada HTTP. O claim de lote muda outbox e item para `sending/transmitting` sob transação e lease. Perda de rede ou exceção tratada registra falha temporária e backoff. Encerramento abrupto pode impedir o bloco de tratamento, mas a recuperação agora detecta tanto lease expirado quanto `sending` sem execução proprietária viva, reutiliza o mesmo evento e nunca fabrica confirmação.

## Alterações realizadas

### Recuperação e coordenação persistente

- Criado `transmission-recovery.ts`, que executa reconciliação atômica antes de consultar ou criar jobs:
  - recupera `sending` com lease expirado;
  - recupera imediatamente `sending` sem job/execução proprietária viva;
  - converte item confirmado na outbox para `transmitted` sem alterar a confirmação;
  - devolve `transmitting` interrompido para `retry`;
  - remove `execution_id`, owner e lease de execução expirada;
  - conclui cancelamento cujo processo proprietário desapareceu, preservando a outbox sem ACK;
  - recalcula contadores a partir de `transmission_job_items`;
  - terminaliza job sem itens, sem inventar ACK;
  - terminaliza como sucesso somente quando todos os itens já possuem outbox `success`;
  - encerra um ciclo sem item executável quando outra rotina possui evento elegível, preservando os eventos não confirmados na outbox.
- `createTransmissionJobSnapshotInTransaction()` agora reconcilia o estado antes de reutilizar um job.
- `finishTransmissionJob()` passou a ser a fonte de verdade dos contadores; o engine não bloqueia mais sua execução com uma leitura antiga de `pending_items`.

### Lock real entre transmissão e sincronização global

- `assertSyncCanBeCreated()` recupera o estado e bloqueia somente uma execução com lease vivo.
- Jobs `pending`, `waiting_network` ou `retry` continuam persistidos, mas não fingem ser uma execução ativa.
- `claimSyncJob()` verifica uma transmissão viva dentro da transação de claim. Isso fecha a corrida entre duas chamadas simultâneas: a sincronização e a transmissão não executam juntas, mesmo que tenham sido enfileiradas quase ao mesmo tempo.
- Uma transmissão continua aguardando uma sincronização global persistida; ao término da sincronização, o scheduler retoma a transmissão.

### Recuperação após restart e retry futuro

- Adicionada a migration SQLite `037-recover-transmission-coordination` para reparar dispositivos já instalados:
  - `sending` vira `failed/temporary`, mantendo `event_id`, payload e metadados de ACK;
  - locks e execution IDs antigos são removidos;
  - itens e jobs são reconciliados;
  - jobs sem itens são terminalizados;
  - nenhum `success` é rebaixado;
  - nenhum evento é marcado como sucesso.
- Em execução, a retomada ocorre no bootstrap, retorno do app, retorno da rede, worker Android e background task iOS.
- Para execução local sem worker Android, foi adicionado timer limitado e rearmável até o lease ou `next_attempt_at` mais próximo. Assim, abrir o app antes de o lease expirar não exige um segundo resume manual.

### Estados exibidos por NF Entrada/Saída

- `pending` agora aparece como pendente, mesmo se uma coluna legada de conferência ainda contiver `sending`.
- Somente a outbox efetivamente em `sending` aparece como envio ativo.
- Os triggers de NF Entrada e NF Saída foram substituídos pela migration 037 para mapear explicitamente `pending`, `sending`, `failed` e `success`.

### Limpeza de coletas de Balanço

- Uma coleta `sending` ou `failed` que já teve tentativa não pode mais ser apagada, pois o resultado no servidor pode ser incerto.
- Um `pending` nunca tentado pode ser descartado explicitamente; se isso esvaziar um job, a mesma transação reconcilia e libera o job.
- Uma coleta confirmada pode ser removida da lista local, mas a outbox de sucesso e seu receipt/ACK são preservados.
- A limpeza nunca transforma uma coleta em transmitida.

### Diagnóstico e logs

Foi adicionada telemetria JSON com prefixo `[mobile-transmission]`, sem payloads ou credenciais, para os eventos:

- `job_snapshot_resolved`;
- `worker_enqueue_requested` e `worker_enqueued`;
- `worker_execution_started/completed/failed`;
- `lock_acquire_requested`, `lock_acquired`, `lock_not_acquired`, `lock_renewal_failed` e `execution_released`;
- `batch_claimed`, com `eventIds`;
- `batch_response_received`, com status de ACK por `eventId`;
- `batch_interrupted` e `job_waiting_for_retry`, com classe, HTTP status e erro;
- `resume_recovered_persisted_state`, `resume_selected_job`, `resume_queue_empty` e `local_recovery_scheduled`;
- `global_sync_blocked_by_live_execution`, incluindo rotina, job, execução, owner e expiração do lease;
- falhas que antes eram descartadas no enqueue automático.

No servidor, `pdtconnect.mobile_event_receipts` permanece como trilha persistente por `event_id`, contendo status, erro, timestamps, usuário, dispositivo e loja.

## Arquivos envolvidos

Principais arquivos alterados ou adicionados:

- `apps/mobile/src/database/repositories/transmission-recovery.ts`;
- `apps/mobile/src/database/repositories/transmission-jobs.repository.ts`;
- `apps/mobile/src/database/repositories/transmission-job-snapshot.ts`;
- `apps/mobile/src/database/repositories/sync-outbox-operations.ts`;
- `apps/mobile/src/database/repositories/sync-outbox.repository.ts`;
- `apps/mobile/src/database/repositories/sync-jobs.repository.ts`;
- `apps/mobile/src/features/background-jobs/background-job-coordinator.ts`;
- `apps/mobile/src/features/transmission/engine/transmission-engine.ts`;
- `apps/mobile/src/features/transmission/background/transmission-scheduler.ts`;
- `apps/mobile/src/features/transmission/services/transmission-telemetry.ts`;
- `apps/mobile/src/features/sync/services/sync-enqueue.service.ts`;
- `apps/mobile/src/database/migrations/037-recover-transmission-coordination.ts`;
- `apps/mobile/src/database/repositories/balance-removal-operations.ts`;
- `apps/mobile/src/database/repositories/balanco.repository.ts`;
- `apps/mobile/src/features/shared/invoice-conference/sync-status.ts`;
- dados locais de NF Entrada e NF Saída que usam o resolvedor compartilhado.

Arquivos do servidor auditados, sem necessidade de mudança funcional:

- `apps/api/src/mobile-sync/mobile-sync.service.ts`;
- `apps/api/src/mobile-sync/mobile-sync.receipts.repository.ts`;
- `apps/api/src/db/pg/pdtconnect.bootstrap.service.ts`;
- processors de Balanço, NF Entrada e NF Saída;
- `apps/api/src/adm/balanco/balanco.service.ts`.

## Estratégia de recuperação de transmissões interrompidas

1. O evento é persistido antes do envio, com `event_id` e snapshot de payload imutáveis.
2. O claim muda o evento para `sending` e grava owner/lease na mesma transação SQLite.
3. Sem ACK inequívoco `processed` ou `duplicate`, o evento nunca vira `success`.
4. Erro conhecido devolve o evento para `failed/temporary`, limpa o lock e define backoff.
5. Crash antes do tratamento é detectado por lease expirado ou ausência de execução proprietária; o evento volta a `failed/temporary` com o mesmo ID.
6. No retry, o mesmo `event_id` e o mesmo payload são enviados.
7. Se o servidor já fez commit, retorna `duplicate`; se não fez, processa e retorna `processed`.
8. Somente esse ACK confirma localmente a outbox e os itens de domínio ligados a ela.

## Garantias contra perda

Dentro dos cenários cobertos e enquanto o SQLite não for apagado/corrompido:

- payload e `event_id` sobrevivem a rede perdida, timeout, exceção, encerramento e resposta perdida;
- `sending` órfão volta a ser retransmissível;
- erro ou limite de tentativas não apaga nem confirma o evento;
- limpeza do Balanço protege toda coleta já tentada e ainda não confirmada;
- a migration preserva todos os `success` existentes e não cria novos;
- confirmação local exige exatamente uma linha ainda em `sending` e ACK do mesmo ID.

## Garantias contra duplicidade

O mecanismo atual do servidor é suficiente para o retry de resultado incerto porque:

- existe índice único `uq_mobile_event_receipts_event_id`;
- o receipt é bloqueado por `FOR UPDATE`;
- usuário e hash canônico do payload são comparados no retry;
- receipt e efeito de negócio usam o mesmo `PoolClient` e a mesma transação PostgreSQL;
- o processor roda sob savepoint, removendo efeitos parciais antes de registrar erro;
- a resposta só é retornada depois do commit;
- um receipt `processed` retorna `duplicate` sem executar novamente o processor;
- Balanço serializa atualizações concorrentes por loja/balanço/produto com advisory lock transacional e locks de linha.

Um payload diferente com o mesmo `event_id` é rejeitado. Payloads iguais com IDs diferentes continuam sendo eventos legítimos distintos.

## Testes adicionados e executados

Foi adicionado `transmission-recovery.integration.test.ts` com os nove cenários solicitados:

1. app encerrado durante transmissão automática de Balanço;
2. perda de internet durante transmissão;
3. exceção durante transmissão;
4. Balanço concluído seguido de NF Entrada;
5. item em `sending` e encerramento antes da conclusão;
6. restart com `sending` órfão;
7. sincronização após lock de Balanço abandonado;
8. múltiplas chamadas simultâneas;
9. retry após resultado incerto no servidor.

Também foram adicionados testes para:

- migration 037 idempotente, sem falso sucesso;
- limpeza segura do Balanço;
- cancelamento interrompido e coleta legada sem outbox;
- agendamento do retry futuro mais próximo;
- distinção visual entre `pending` e `sending`;
- reconciliação de snapshot/job sem itens.

Resultados desta auditoria:

- mobile: `206/206` testes da suíte completa passaram, incluindo os nove cenários de recuperação solicitados;
- mobile typecheck: passou;
- mobile lint: passou com um warning preexistente e fora do escopo em `nota-fiscal-entrada-items-screen.tsx` (`Card` importado e não usado);
- API mobile-sync/receipts: `18/18` testes passaram;
- API concorrência/DTO: `16/16` testes executados passaram;
- API build Nest: passou;
- teste PostgreSQL real: `13` testes ficaram skipped porque `PDT_AUDIT_PG_URL` não está configurado neste ambiente;
- carga determinística existente: 20 dispositivos x 1.000 eventos, 20.000 efeitos, zero perda, zero efeito duplicado, zero evento permanentemente preso e lote máximo 25.

## Riscos residuais

- Apagar os dados do aplicativo, perder fisicamente o dispositivo ou corromper o arquivo SQLite ainda elimina eventos que não chegaram ao servidor; nenhum mecanismo local sobrevive à destruição intencional do armazenamento.
- iOS não garante execução contínua depois de force-quit. A recuperação ocorre na próxima abertura/resume permitido pelo sistema; o estado permanece durável até lá.
- Uma indisponibilidade de rede/servidor por tempo indefinido mantém eventos pendentes por tempo indefinido, como esperado; eles não são marcados como transmitidos.
- A garantia de idempotência depende de o bootstrap PostgreSQL ter criado e mantido o índice único de receipts no ambiente implantado.
- O teste PostgreSQL real não foi executado nesta máquina. Antes de release, recomenda-se executá-lo contra banco local isolado `pdt_audit` usando `PDT_AUDIT_PG_URL`.
- Os logs novos permitem fechar o gatilho exato em uma reincidência, mas não recuperam a cronologia do incidente anterior à instrumentação.
