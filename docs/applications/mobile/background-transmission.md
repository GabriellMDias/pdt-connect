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
