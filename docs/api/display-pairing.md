# Pareamento e credencial do PDT Display

O Display lógico guarda nome, configuração e programação. `DisplayDevice` representa a instalação física da TV, identificada por UUID persistente. Desvincular uma TV preserva o cadastro lógico e suas playlists. [Tabelas e significado dos campos](../references/database/display.md)

As três operações de pareamento e heartbeat do dispositivo abaixo fazem parte do [OpenAPI parcial do Display](../references/api/display-device.openapi.json), que também cobre a [consulta de configuração](display-configuration.md). Deriva dos DTOs e decorators do [controller](../../apps/api/src/display/display.controller.ts), sem executar serviços ou conectar a um banco. As operações administrativas que completam o ciclo são descritas neste guia e exercitadas por HTTP; seus schemas completos de configuração e diagnóstico permanecem fora dessa exportação.

## Operações do ciclo

Todas as rotas abaixo têm prefixo `/api/displays`.

| Operação | Autenticação e sucesso | Efeito |
| --- | --- | --- |
| `POST /pairing-requests` | Pública, com rate limit; `201` | Body com `deviceIdentifier`. Cria ou renova código e segredo da sessão de uma instalação pendente ou desvinculada. |
| `GET /pairing-status?deviceIdentifier=...` | Header `X-Display-Pairing-Token`; `200` | Retorna `PENDING`/`EXPIRED` ou, após o vínculo, `LINKED` com a credencial da TV. |
| `POST /heartbeat` | Bearer da TV; `200` | Recebe telemetria, atualiza a presença e retorna `status=ok`, `lastSeenAt`, `lastHeartbeatAt` e `serverTime`. |
| `POST /pairing/lookup` | JWT de operador com `displays:vincular`; `200` | Localiza o aparelho pelo body `code` ainda válido. |
| `POST /:id/link` | Mesmo JWT e permissão; `200` | Reivindica o código do body para o Display lógico identificado por `id`. |
| `POST /:id/unlink` | JWT de operador com `displays:editar`; `200` | Exige `expectedCredentialVersion` no body, remove o vínculo e invalida a credencial. |

As permissões administrativas do Display têm alcance global no serviço atual. A associação de uma loja à configuração da tela não transforma essas concessões em autorização por loja. Criar o cadastro lógico usa `POST /api/displays`, com `displays:editar` e resposta `201`; consulta/listagem usam `displays:consultar`. [Controller administrativo](../../apps/api/src/display/display-admin.controller.ts)

## Identificadores e entrega da credencial

`deviceIdentifier` é o UUID da instalação. O DTO remove espaços externos e converte para minúsculas. A renovação conserva o `deviceId` da instalação e substitui o código e o segredo pendentes. Uma instalação já vinculada recusa novo pedido com `409`, `display_already_linked`.

Se a credencial local desaparecer enquanto a instalação continua vinculada no servidor, o hook do app entra em estado de atenção ao receber esse conflito. Limpar os dados do app remove a identidade local e gera outra instalação; isso não remove o vínculo antigo no servidor. Para reutilizar o mesmo Display lógico, o operador deve desvincular o aparelho anterior pela Web antes de concluir o novo vínculo.

Nas respostas de início e de consulta pendente, o campo legado **`displayId` é um alias de `deviceId`**, identificando o aparelho físico. Na resposta `LINKED`, `displayId` passa a identificar o **cadastro lógico** e `deviceId` continua identificando a TV. Preserve essa diferença ao evoluir clientes já instalados. O [cliente do Display](../../apps/pdt-display/src/display/display-api.ts) aceita o alias legado na emissão da sessão.

O código tem seis caracteres, apresentado como `ABC-234`, sem `I`, `O`, `0` ou `1`. A busca aceita minúsculas, espaços e hífen e normaliza antes da validação. O código visível permite ao operador vincular; o segredo longo `pairingToken` permite à instalação consultar o resultado e receber `deviceToken`. Código, segredo de sessão e credencial de TV têm finalidades próprias.

Enquanto pendente, a consulta retorna `linked=false`, `status=PENDING` ou `EXPIRED`, `expiresAt` anulável e `serverTime`. Após o vínculo, retorna `linked=true`, IDs físico/lógico, nome, `linkedAt` anulável, `deviceToken` e `serverTime`. Repetir a consulta dentro da janela de entrega devolve a mesma credencial versionada.

| Configuração existente | Padrão | Alcance |
| --- | --- | --- |
| `DISPLAY_PAIRING_CODE_TTL_SECONDS` | `600` | Validade do código pendente. |
| `DISPLAY_PAIRING_DELIVERY_TTL_SECONDS` | `86400` | Janela para receber a credencial após vincular. |
| `DISPLAY_PAIRING_RATE_LIMIT` | `10` | Pedidos de início por IP e por identificador na janela. |
| `DISPLAY_PAIRING_RATE_WINDOW_SECONDS` | `900` | Janela do limitador em memória, por instância da API. |

O guard de início executa antes da validação do DTO e considera o identificador bruto do body. A janela de entrega limita a consulta da sessão após vincular; seu término não expira uma credencial de TV já emitida. A credencial opaca `pdt_display_...` é aceita pelo guard de dispositivo enquanto o vínculo e a versão persistida forem válidos. JWT de operador e credencial da TV são recusados quando usados na finalidade oposta.

O serviço deriva HMACs de código, segredo e credencial. O banco guarda esses hashes, com a versão e os tempos necessários para o ciclo. A chave raiz vem de `DISPLAY_AUTH_SECRET`, com os fallbacks existentes para `MOBILE_DEVICE_AUTH_SECRET` e `JWT_SECRET`. Alterações de chave precisam considerar as TVs instaladas. Não registrar tokens, códigos reais ou valores dessas configurações em documentação e logs.

## Vínculo, revogação e erros

O vínculo consome o hash do código e associa uma única TV ao Display lógico. A escrita verifica o estado pendente, a ausência de vínculo e a validade do código na transação. Duas telas tentando reivindicar a mesma TV simultaneamente recebem um sucesso e um conflito; a prova HTTP observa ambas bloqueadas na mesma linha antes de liberar a disputa.

O unlink compara `expectedCredentialVersion` com a versão vinculada. Revisão obsoleta retorna conflito sem remover o vínculo. No sucesso, incrementa a versão, apaga hashes de pareamento/credencial, registra autor e data e deixa o aparelho `UNLINKED`. O Display lógico, sua configuração e as associações de playlists permanecem. A próxima autenticação com a credencial antiga recebe `401`; a instalação pode iniciar novo pareamento com o mesmo identificador.

| Condição | Resposta atual |
| --- | --- |
| DTO, UUID, código ou telemetria inválidos | `400` |
| Segredo de sessão ausente, incorreto ou identificador inexistente | `401`, `display_pairing_session_invalid` |
| Janela de entrega encerrada após vincular | `401`, `display_pairing_session_expired` |
| Bearer da TV ausente ou inválido | `401`, `display_credential_missing` ou `display_credential_invalid` |
| Operador sem a permissão exigida | `403` |
| Código consumido ou não encontrado na busca | `404`, `display_pairing_code_not_found` |
| Código expirado na busca/vínculo | `410`, `display_pairing_code_expired` |
| TV/tela já vinculada, reivindicação concorrente ou unlink sem vínculo | `409`, `display_already_linked`, `display_pairing_already_claimed` ou `display_not_linked` |
| Versão obsoleta no unlink | `409`, `display_credential_changed` |
| Limite de início atingido | `429`, `display_pairing_rate_limited` |
| Tentativas de gerar código único esgotadas | `503`, `display_pairing_code_unavailable` |

No heartbeat, os grupos de telemetria são opcionais; campos com `IsOptional` também aceitam `null`. Grupos preenchidos precisam respeitar os campos e limites do [DTO existente](../../apps/api/src/display/dto/display-heartbeat.dto.ts), incluindo o estado obrigatório do player quando esse objeto é enviado. O pipe global remove campos extras e aplica as conversões declaradas. O schema representa os tipos JSON esperados; os testes HTTP também verificam validação aninhada e valores anuláveis. Não usar a presença de um decorator como prova isolada da ordem de guards e pipes.

Aceitar `null` na entrada não define uma operação geral de limpeza da telemetria. Por exemplo, `application.version=null` preserva a última versão recebida. Consulte o mapeamento do serviço para o efeito de cada campo e mantenha testes desse efeito ao evoluí-lo.

## Validação e teste em Android TV

`pnpm test:contracts` usa login, guards, serviços e PostgreSQL 16 descartável, compara as respostas das três rotas com o OpenAPI e verifica os efeitos administrativos no banco. O ensaio chama `requestPairing`, `getPairingStatus` e `sendHeartbeat` do cliente real da TV em loopback, substituindo apenas a URL de configuração. [Evidências e limites](../validation/2026-11-16-display-pairing.md)

A persistência SecureStore, o hook React, o controle remoto e o sistema Android exigem homologação em aparelho. Use uma API e cadastros isolados:

1. Abrir a TV sem vínculo, conferir o código e concluir o vínculo pela Web com operador autorizado. Confirmar nome e programação do Display lógico escolhido.
2. Reiniciar o app e a TV. Conferir recuperação da credencial e chegada do heartbeat sem novo vínculo.
3. Interromper a rede e restabelecer. Conferir a última configuração e a [continuidade do conteúdo](../applications/display/content-continuity.md).
4. Deixar um código expirar e solicitar outro. Confirmar que o código anterior não vincula a TV.
5. Desvincular pela Web usando a versão atual. Conferir retorno da TV ao pareamento ao receber `401`, preservação da programação na Web e novo vínculo da mesma instalação.
6. Conferir foco e navegação por controle remoto nessas telas e registrar versão/build do APK e da API, resultados e falhas sem material secreto. [Ambiente e aparelhos](../human-actions.md#h-03)
