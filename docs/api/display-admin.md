# Diagnóstico administrativo do PDT Display

A Web consulta o cadastro lógico de cada tela e a última telemetria da TV vinculada. As duas leituras exigem JWT de operador e acesso `displays:consultar`. O acesso tem alcance global e a loja serve para exibição. A listagem ignora filtros de loja na URL. [OpenAPI administrativo](../references/api/display-admin.openapi.json) · [Cliente Web](../../apps/web/src/pages/configuracoes/displays/api.ts)

| Rota | Resposta `200` |
| --- | --- |
| `GET /api/displays` | Lista em ordem decrescente de `createdAt`, com resumo de conexão, versão do aplicativo e armazenamento. Sem cadastros, retorna `[]`. |
| `GET /api/displays/:id` | Configuração, revisões e diagnóstico detalhado. Use o UUID do cadastro lógico da tela. |

Credencial de TV ou JWT ausente ou inválido recebe `401`. O operador sem permissão de consulta recebe `403`, inclusive quando tem permissão de editar ou vincular. A leitura de detalhe responde `400` para UUID malformado e `404 display_not_found` para um UUID válido sem cadastro lógico correspondente, inclusive quando é o ID do dispositivo físico. [Controller](../../apps/api/src/display/display-admin.controller.ts) · [Pareamento](display-pairing.md)

## Identidade e conexão

`status` acompanha o vínculo do cadastro, com `LINKED` ou `UNLINKED`. `diagnostics.connectionStatus` acompanha o último heartbeat. Uma tela sem vínculo tem `NOT_LINKED`. A tela vinculada recebe `ONLINE` se o heartbeat foi recebido há até 150 segundos, inclusive. Quando falta heartbeat ou passou esse prazo, recebe `OFFLINE`. `diagnostics.online` é verdadeiro no estado `ONLINE`. A hora de `lastSeenAt` pode refletir outras operações autenticadas. Classifique a conexão pelo heartbeat.

Uma tela desvinculada retorna `device: null` e perde a projeção da telemetria daquela TV. Sua configuração e revisões permanecem consultáveis. A resposta vinculada inclui `identifier` e `identifierMasked`. Trate o identificador completo como dado interno. A projeção omite tokens, códigos de pareamento e hashes. A loja é anulável. O rótulo usa o nome cadastrado, depois a descrição e por fim `Loja <id>`. [Serviço](../../apps/api/src/display/display.service.ts) · [Dicionário](../references/database/display.md)

## Leitura do diagnóstico

O diagnóstico é a última fotografia recebida no heartbeat. Consultar a listagem ou o detalhe apenas lê essa fotografia. Datas retornam em ISO 8601. Medições ausentes são `null`. As contagens conhecidas podem ser zero e as listas começam vazias. Estados como `UNKNOWN` no armazenamento, `IDLE` no atualizador e `UNAVAILABLE` no clima também aparecem quando falta telemetria.

| Grupo | Como interpretar |
| --- | --- |
| `storage`, `memory`, `localMedia` | Contagens em bytes retornam como strings decimais para preservar a precisão. Armazenamento usado deriva de total menos disponível quando ambos permitem o cálculo, com o valor informado como alternativa. |
| `storage.health` | Com o percentual disponível válido, até 5% é `CRITICAL`, acima de 5% até 15% é `ATTENTION` e acima de 15% é `HEALTHY`. Sem percentual válido, `UNKNOWN`. As faixas usam os bytes antes do arredondamento exibido. |
| `content` | `configuredRevision` vem do cadastro atual, `reportedConfiguredRevision` é a revisão informada pela TV e `activeRevision` é a revisão que ela ativou. `SYNCHRONIZED` exige que a ativa coincida com a revisão atual do cadastro. |
| `products` | O erro registrado tem precedência. Sem erro, `SYNCHRONIZED` exige que as revisões de produtos configurada e ativa coincidam e que haja uma revisão configurada. Caso contrário, `PENDING`. |
| `downloads`, `player`, `lastError` | Exibem fila, dados de reprodução e os últimos erros disponíveis. Subobjetos de evento podem ser `null` quando faltam os campos para compô-los. |
| `clock` | `significantDifference` indica desvio absoluto a partir de cinco minutos. |
| `weather`, `application.updater` | Exibem o estado reportado no heartbeat e os últimos dados recebidos. |

O ensaio local cobre o heartbeat pelo cliente real da TV, a persistência em PostgreSQL descartável e a leitura pelos métodos `displaysApi.list()` e `displaysApi.get()`. A tela renderizada e os sinais de uma TV física têm suas verificações próprias. Para editar o cadastro ou consultar a configuração a partir da TV, siga os contratos de configuração. [Evidência](../validation/2026-11-16-display-admin.md) · [Configuração](display-configuration.md)
