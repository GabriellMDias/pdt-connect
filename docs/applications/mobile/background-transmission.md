# Transmissao persistente de lancamentos

As rotinas de perdas/quebras, trocas, consumos, producao e balanco criam eventos
na `sync_outbox_events`. Ao tocar em **Transmitir**, o aplicativo cria um snapshot
em `transmission_jobs` e `transmission_job_items`; os itens do job apenas referenciam
o `event_id` da outbox e nao duplicam o payload.

## Execucao

- Android: o modulo Expo `pdt-sync-worker` recebe `jobType=transmission` e usa o
  mesmo UIDT/WorkManager, foreground service, constraint de rede e cadeia de
  trabalho exclusivo da sincronizacao.
- iOS: a engine inicia imediatamente enquanto houver tempo de execucao e registra
  `pdt-connect-transmission-recovery` no `expo-background-task`. A retomada tambem
  ocorre ao abrir o aplicativo. O iOS decide quando e por quanto tempo concede
  execucao; encerrar o app explicitamente pode impedir a retomada ate a proxima
  abertura.
- Expo Go nao inclui o worker nativo. Para validar continuidade real no Android,
  use development build ou APK.
- **Forcar parada** nas configuracoes do Android impede qualquer worker ate que o
  usuario abra o aplicativo novamente.

O modal global observa somente o SQLite. A tela que originou a transmissao nao
mantem a Promise de envio e pode ser desmontada. A notificacao Android e atualizada
por lote, com quantidade transmitida e total.

## Consistencia

Cada evento possui UUID estavel, autor original, loja original, installation id e
payload hash. A API usa `pdtconnect.mobile_event_receipts`, com indice unico por
`event_id`. Reenvio do mesmo payload retorna o recibo existente; payload divergente
e rejeitado como conflito.

O commit de cada lote atualiza, na mesma transacao coordenada:

1. ACK da `sync_outbox_events`;
2. estado do `transmission_job_items`;
3. transmitidos, pendentes, falhas e percentual do `transmission_jobs`.

Cancelamento marca o job como `cancelling`, aborta a requisicao quando possivel e
termina no proximo ponto seguro. Eventos sem resposta confirmada voltam a pendentes;
se a API ja os tiver processado, o reenvio pelo mesmo `event_id` os reconcilia sem
duplicar o lancamento.

## Recibos e efeitos na API

O [MobileSyncService](../../../apps/api/src/mobile-sync/mobile-sync.service.ts) é o dono da deduplicação e dos ACKs. O [repository](../../../apps/api/src/mobile-sync/mobile-sync.receipts.repository.ts) bloqueia o recibo com `FOR UPDATE`; a criação simultânea é protegida pelo índice único `uq_mobile_event_receipts_event_id`, definido no [bootstrap real](../../../apps/api/src/db/pg/pdtconnect.bootstrap.service.ts). A referência física e os significados dos campos ficam no [dicionário da integração](../../references/database/integration.md).

`event_id` é a identidade estável do cliente e é único na tabela, sem compor a chave com loja/instalação. `receipt_id` é outro identificador, emitido pelo servidor. O hash SHA-256 confronta o envelope canônico: ID/tipo, agregado, loja, dispositivo, versão e payload. O usuário do recibo é conferido separadamente. Trocar apenas a ordem de chaves de objetos não altera o hash; ordem de arrays faz parte do conteúdo. Hash não substitui autenticação ou autorização.

| Estado encontrado no servidor | Comportamento atual |
| --- | --- |
| Sem recibo | Cria `processing` e executa o processor na mesma transação ERP |
| `processed`, mesmo usuário/envelope | Retorna ACK `duplicate`, com o recibo existente, sem reaplicar o efeito |
| `processing` ou `temporary_error`, mesmo usuário/envelope | Bloqueia e tenta processar novamente no mesmo recibo |
| `permanent_error`, mesmo usuário/envelope | Retorna o erro persistido, sem executar novamente |
| Outro usuário | ACK `permanent_error`, código `event_actor_mismatch` |
| Mesmo ID com envelope divergente | ACK `permanent_error`, código `event_id_payload_mismatch` |

`duplicate` é estado de ACK, não valor gravado na coluna `status`. Esses resultados são por evento; não devem ser interpretados como um HTTP 409 obrigatório. A ausência de resposta não confirma rollback: o cliente preserva o UUID e reconcilia pelo reenvio.

Um savepoint envolve os efeitos de negócio. Em falha, o serviço desfaz esses efeitos antes de persistir o recibo de erro. As gravações ERP precisam usar o `client` recebido pelo processor; abrir outra conexão quebra essa garantia. A leitura de concessões no PostgreSQL próprio do PDT é separada e não transforma os dois bancos em uma transação distribuída.

### Verificação local de concorrência e recuperação

`pnpm test:mobile-sync:postgres`, na raiz, executa a suíte Jest dedicada com Docker e PostgreSQL 16 descartável. Não lê `.env` nem `PDT_AUDIT_PG_URL`. O helper cria um banco PDT, aplica as migrations versionadas e cria outro banco ERP sintético no mesmo contêiner exclusivo. Não há reset de banco existente. As tabelas ERP de teste são mínimas; a tabela de recibos vem do bootstrap real, sem cópia manual do DDL.

Os 21 cenários herdados foram preservados e retirados do skip condicional da suíte unitária. Com dois cenários novos, são 23 testes obrigatórios: duplicação simultânea, soma de deltas, locks por item, finalização de Balanço, savepoint, ACK perdido após commit, Nota de Saída, Quebra/Perda, associações e rollback de estoque/logs. A fixture também verifica isolamento dos bancos, recusa de DDL persistente pela role de execução e preservação de um recibo ao repetir o bootstrap. Esperas de concorrência observam `pg_blocking_pids`/`pg_stat_activity`, com limite de tempo, e liberam conexões/barreiras em `finally`.

Serviços, processors, SQL, repository e concessões Prisma são reais nos fluxos exercitados. Doubles pontuais controlam barreiras/falhas de auditoria e delimitam resolvers fora de alguns cenários de estoque. A prova chama o serviço: não certifica HTTP, credencial do aparelho, SQLite/outbox, WorkManager, todo o ERP ou todas as rotinas. O ACK perdido é simulado descartando a resposta do serviço após commit, sem derrubar a conexão TCP. [Estratégia e evidências](../../testing.md#transmissão-mobile-e-estoque)

## Roteiro de aparelho real

1. Gere varios lancamentos pendentes em cada rotina e toque em **Transmitir**.
2. Confirme `0 de N`, o avanco por lotes e o percentual na tela e na notificacao.
3. Bloqueie a tela, abra outro app e remova o PDT Connect dos recentes.
4. Reabra e confirme que o modal mostra o contador persistido, sem novo job.
5. Desligue a internet, aguarde `Aguardando conexao`, recupere a rede e confirme a retomada.
6. Cancele no meio, confira transmitidos e pendentes e inicie outro job apenas para os restantes.
7. Repita apos reiniciar o aparelho e com economia de bateria ativa.
8. Consulte os recibos da API e confirme que cada `event_id` aparece uma unica vez.
9. Crie com o usuario A, transmita com o usuario B e confirme autor e loja originais.

Teste separadamente background, tela bloqueada, remocao dos recentes e **Forcar
parada**, pois sao estados distintos para Android e iOS.
