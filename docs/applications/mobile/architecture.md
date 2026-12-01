# Mobile: Arquitetura e Operacao

## Objetivo atual

`apps/mobile` e o cliente mobile operacional do monorepo. Ele deve funcionar em modo `offline-first`, usar SQLite local com migrations manuais e consumir apenas `apps/api`.

## Estado canonico atual

Hoje o app novo ja entrega:

- autenticacao online/offline e bootstrap local de sessao
- sincronizacao de conta, lojas e permissoes
- catalogos locais por loja e por dominio operacional
- captura local e transmissao para `ruptura`, `troca`, `consumo`, `quebra`, `perda`, `producao`, `balanco` e conferencias de nota fiscal
- home nova com favoritos, configuracoes do usuario, update do app e utilitarios de suporte/dev

Itens ainda nao migrados aparecem como placeholder na home. Eles devem ser tratados como backlog de produto, nao como documentacao paralela fora dos guias canonicos em `docs/`.

## Relacao entre mobile, API e web

- `apps/mobile`: coleta operacional, armazenamento local, sync e experiencia offline.
- `apps/api`: unica integracao de backend do mobile. Expoe autenticacao, bootstrap, catalogos mobile, ingestao de eventos e endpoints de update.
- `apps/web`: superficie administrativa. Publica APKs, consulta logs de transmissao e apoia a operacao do mobile, sem substituir a logica offline do app.

## Principios canonicos

- Consumir exclusivamente `apps/api`. Nao usar `apps/mobile_old/mobile_backend`.
- Preservar o comportamento funcional ja consolidado no app novo e no legado quando ele ainda for valido.
- Consultar o legado como referencia funcional quando houver acesso a uma copia. O codigo legado fica fora do conteudo versionado do monorepo.
- Manter a persistencia local em SQLite com migrations incrementais e manuais.
- Centralizar transmissao em outbox compartilhada, sem replicar logica de transporte tela a tela.
- Evitar mudancas invasivas no banco do VRMaster.
- Preferir o PostgreSQL auxiliar `pdtconnect` para recibos, logs, idempotencia, metadados e estruturas auxiliares de suporte.

A [referência SQLite gerada](../../references/database/mobile.md) descreve todas as tabelas e colunas até a última migration do checkout. [Catálogo UI](../../references/components/mobile.md) e [API declarada](../../references/api/README.md) complementam este guia.

## Persistencia local no mobile

O banco SQLite local concentra:

- `app_meta` e tabelas `auth_*` para sessao e bootstrap basico
- snapshot local de conta, lojas e permissoes
- `sync_outbox_events` para eventos pendentes de transmissao
- `sync_runs` para rastrear execucoes de pull/push e metricas
- tabelas de catalogo e tabelas operacionais por rotina

Mudancas de schema entram como novas migrations em `apps/mobile/src/database/migrations`. Nao reescreva migrations antigas; evolua por adicao.

## Modelo canonico de sync

### Pull de bootstrap e catalogos

- `runInitialSync` prepara conta, lojas e permissoes do usuario.
- `runGlobalSync` sincroniza os catalogos por loja e salva a loja corrente do usuario.
- Os dominios de catalogo suportados hoje passam por `POST /mobile-sync/catalog/pull`.

Dominios atuais:

- `stock.products`
- `rupture.products`
- `exchange.reasons`
- `consumption.reasons`
- `production.recipes`
- `balance.headers`

### Push operacional via outbox

- Cada rotina persiste primeiro no SQLite local.
- Depois disso, ela registra um evento em `sync_outbox_events`.
- `flushPendingSyncOutbox` envia lotes para `POST /mobile-sync/events/push`.
- O resultado do envio atualiza a outbox local e registra execucoes em `sync_runs`.

Essa e a decisao canonica: telas operacionais nao devem falar diretamente com endpoints de escrita sem passar pelo modelo local + outbox.

### Idempotencia e recibos

A API registra os eventos recebidos em `pdtconnect.mobile_event_receipts`.

Regras atuais:

- `event_id` identifica o evento de forma unica
- `payload_hash` protege contra reuso do mesmo `event_id` com payload diferente
- evento ja processado retorna ACK de duplicidade
- evento em processamento retorna erro temporario e retryable
- evento invalido ou inconsistente retorna erro permanente

Essa rastreabilidade fica no auxiliar PostgreSQL, nao no VRMaster.

### Jobs retomaveis e execucao em segundo plano

A sincronizacao iniciada pelo usuario e persistida em `sync_jobs` antes de ser
agendada. A tela nao executa a regra de sincronizacao: ela cria ou reutiliza o
job e observa o estado gravado no SQLite. A engine em
`src/features/sync/engine/sync-engine.ts` pode ser acionada pelo app em primeiro
plano, por Headless JS no Android ou pela tarefa periodica do Expo.

O job usa os estados `pending`, `running`, `waiting_network`, `waiting_auth`,
`retry`, `success`, `failed` e `cancelled`. Cada fase concluida e gravada em
`checkpoint_json`; portanto, uma retomada executa somente as fases restantes.
O lock usa `execution_id` e lease renovavel. Um job `running` com lease vencido
volta para `retry`, e a outbox recupera eventos `sending` abandonados sem trocar
seu `event_id`.

Existe um indice unico parcial para permitir no maximo um job ativo por usuario.
Toques repetidos em **Sincronizar** reutilizam esse job. No push, os eventos ja
confirmados nao voltam para a selecao; se o cliente perder o ACK, a API reconhece
o mesmo `event_id` pelo recibo em `pdtconnect.mobile_event_receipts`.

### Android

O projeto continua usando CNG/prebuild; `android/` e `ios/` nao sao versionados.
O modulo local `modules/pdt-sync-worker` injeta somente a integracao necessaria:

- Android 14 ou superior: User-Initiated Data Transfer Job (`JobScheduler`),
  com rede obrigatoria, trabalho persistido e notificacao de progresso;
- Android 13 ou inferior, ou fallback se o UIDT for rejeitado: WorkManager com
  trabalho unico, constraint de conectividade, backoff e foreground service do
  tipo `dataSync`;
- Headless JS chama a mesma engine TypeScript e confirma o resultado ao worker;
- `expo-background-task` e `expo-task-manager` registram uma recuperacao
  periodica com intervalo minimo solicitado de 15 minutos.

O worker imediato e o mecanismo principal para um comando do usuario. A tarefa
periodica e apenas uma rede de recuperacao; o sistema operacional decide quando
ela efetivamente executa.

Alteracoes no modulo nativo exigem novo development build ou APK. Expo Go nao e
um ambiente valido para testar esta integracao. Para um build local, use JDK 17
ou o JBR do Android Studio.

### iOS

No iOS, a engine, jobs, leases e checkpoints sao os mesmos. A tarefa do
`expo-background-task` registra processamento via BGTaskScheduler e tenta
retomar trabalhos pendentes durante o tempo concedido pelo sistema. Ao abrir o
app, o `AppState` tambem solicita recuperacao sem criar outro job.

Nao ha garantia de execucao imediata ou continua no iOS: o sistema escolhe o
momento e pode suspender o processo. Encerramento forcado pelo usuario impede a
execucao em background ate que o app seja aberto novamente. A consistencia e
preservada pelo checkpoint e pela expiracao do lease.

### Sessao, falhas e retry

O worker carrega a sessao de `auth_sessions` diretamente do SQLite e popula o
token da camada HTTP sem depender do contexto React. Token ausente, expirado ou
resposta 401 move o job para `waiting_auth`; a outbox permanece intacta. Um novo
login reativa o job. Logout pausa jobs do usuario e cancela o worker nativo, sem
usar a sessao de outro usuario.

Rede, timeout, HTTP transitorio e bloqueio temporario do SQLite usam backoff
exponencial com jitter e limite de oito tentativas. Autenticacao, conflito,
validacao e HTTP permanente nao entram em retry automatico. Logs de rejeicao
registram identificadores e classificacao, mas nao o payload nem o token.

### Build e teste em aparelho real

Comandos locais:

```powershell
cd apps/mobile
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run android
```

`pnpm run android` cria/instala o development build por CNG. No Windows, esse
comando seleciona automaticamente o JBR compativel instalado
com o Android Studio, evitando que um `JAVA_HOME` legado com Java 8 seja usado
pelo Gradle. `PDT_JAVA_HOME` pode sobrescrever essa escolha quando necessario.

O APK de producao continua sendo gerado com:

```powershell
pnpm run build:android:apk
```

Antes de aprovar uma versao, instale o development build e o APK de producao em
um aparelho fisico e execute a matriz abaixo. Em cada caso, confira o card de
sincronizacao, a notificacao Android, os registros da outbox e os recibos da API.

1. Inicie a sincronizacao e bloqueie a tela: a notificacao deve continuar e o
   job deve terminar ou permanecer retomavel.
2. Inicie e abra outro aplicativo: o comportamento deve ser o mesmo do item 1.
3. Desative a rede durante o envio: o job deve ir para `waiting_network` ou
   `retry`, preservando os eventos.
4. Reative Wi-Fi ou dados moveis: o mesmo job deve continuar, sem novo toque.
5. Toque varias vezes em **Sincronizar**: deve existir somente um job ativo.
6. Reinicie o aparelho com job pendente: Android deve reagendar o trabalho
   persistido; confirme tambem a recuperacao ao abrir o app.
7. Simule encerramento do processo pelo sistema: apos o lease, o job deve
   retomar do checkpoint. Nao confunda com **Forcar parada** nas configuracoes.
8. Abra novamente o app: fase, progresso e resultado devem vir do SQLite.
9. Expire o token: o job deve ficar em `waiting_auth`; apos login, deve retomar.
10. Execute uma carga grande: valide progresso, notificacao e ausencia de ANR.
11. Repita com economia de bateria: aceite adiamento do sistema, nunca perda ou
    duplicacao. Registre restricoes especificas do fabricante do aparelho.
12. Interrompa depois do envio e antes do ACK: o retry deve receber ACK
    `duplicate` para o mesmo `event_id`, sem duplicar o efeito no servidor.

Registre separadamente os resultados de app em background, tela bloqueada,
remocao dos recentes e encerramento forcado pelo usuario. No Android, **Forcar
parada** bloqueia jobs ate uma nova abertura do app; no iOS, remover/encerrar o
app pelo seletor tambem limita a retomada automatica. Esses cenarios nao devem
ser reportados como suporte continuo.

## Reaproveitamento entre rotinas

As rotinas atuais ja compartilham blocos importantes. Antes de criar novas variantes, reutilize:

- `src/features/shared/products`: catalogo, busca e leitura de codigo
- `src/features/shared/stock-movement`: metricas, tipos de movimento e validacoes
- `src/features/shared/operational-entry`: shells, badges, cabecalhos e seletores
- `src/features/shared/operational-export`: exportacao TXT e saidas operacionais
- `src/features/shared/services/operational-feedback.service`: feedback sonoro, visual e UX operacional

A regra pratica e: nova rotina deve entrar primeiro nas camadas compartilhadas; especializacoes por feature so aparecem quando o comportamento realmente diverge.

## Modulos operacionais atuais

- `ruptura`: coleta local + transmissao de eventos de ruptura
- `troca`: coleta local + transmissao de itens de troca
- `consumo`: coleta local + transmissao de itens de consumo
- `quebra` e `perda`: coleta e transmissao de baixas com permissoes e eventos por rotina
- `nota-fiscal-entrada` e `nota-fiscal-saida`: coleta e transmissao de conferencias de notas fiscais
- `producao`: coleta local + transmissao de itens de producao
- `balanco`: selecao de balanco, coleta local e transmissao de itens agrupados

Todos esses modulos ja fazem parte do estado atual do app. Documentacao antiga que descreve essas rotinas como "nao migradas" esta superada.

## Papel do legado

Use o legado para:

- conferir comportamento funcional esperado
- revisar validacoes, nomenclatura operacional e ordem de uso das telas
- comparar payloads e efeitos de negocio quando houver duvida

Nao use o legado para:

- ditar a arquitetura de sync
- reintroduzir integracao com `mobile_backend`
- copiar acoplamentos antigos de persistencia ou transporte
- justificar duplicacao de componentes que hoje ja existem em `src/features/shared`

## Diretrizes para continuar o desenvolvimento

- Preserve o fluxo `local first`, com escrita local antes de transmissao.
- Adicione novas tabelas e ajustes locais por migration incremental.
- Reuse a outbox compartilhada e crie novos `eventType` e processors em vez de fluxos paralelos.
- Se uma nova rotina precisar de catalogo, inclua o dominio no pull canonico da API e no sync do app.
- Prefira estruturas auxiliares em `pdtconnect` para logs, recibos, checkpoints e idempotencia.
- Mantenha alinhamento com permissoes e escopo de loja vindos do bootstrap.
- Atualize este guia quando a arquitetura mudar; nao reabra diarios de migracao em arquivos separados.

## Documentacao relacionada

- [Identidade-Visual-Mobile.md](../../components/mobile-visual-identity.md)
- [versionamento.md](../../operations/versioning.md)
