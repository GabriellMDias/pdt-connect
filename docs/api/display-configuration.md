# Configuração enviada ao PDT Display

`GET /api/displays/configuration` retorna a configuração do Display lógico associado à credencial Bearer da TV, com status `200`. O [OpenAPI do dispositivo](../references/api/display-device.openapi.json) deriva dos decorators do [controller](../../apps/api/src/display/display.controller.ts). Pareamento e revogação ficam no [guia próprio](display-pairing.md); programação e produtos ficam em [continuidade de conteúdo](../applications/display/content-continuity.md).

## Identidade e resposta

A rota escolhe a tela pelo principal de dispositivo autenticado. Parâmetros extras de query não selecionam outra tela. JWT de operador e credencial ausente, inválida ou revogada recebem `401`. O serviço verifica novamente dispositivo, vínculo e versão na transação antes de ler a configuração; uma revogação entre guard e leitura também pode recusar o pedido. [Implementação](../../apps/api/src/display/display.service.ts)

| Campo | Significado |
| --- | --- |
| `displayId`, `name` | Cadastro lógico da tela autorizada. |
| `configurationRevision` | Revisão usada para editar a configuração sem sobrescrever uma edição concorrente. |
| `contentRevision` | Revisão de conteúdo publicada para a tela. Uma edição de configuração também a incrementa. |
| `updatedAt` | Data de atualização do cadastro lógico. |
| `serverTime` | Referência temporal da resposta. Consultar atualiza `lastSeenAt` do aparelho, sem editar a configuração. |
| `configuration` | Loja, localização, fuso, tempos, tema, rodapé e flags visuais. |

`storeId`/`store`, a localização, `timeZone` e `footerText` podem ser `null`. A loja da resposta contém somente `id` e `name`; o nome usa `storeName` sem espaços externos, depois `description`, depois `Loja <id>`. Não há credencial, segredo de pareamento ou diagnóstico administrativo nessa resposta. [Tabelas e semântica](../references/database/display.md)

Uma tela nova começa com revisão de configuração e conteúdo `1`, lista a cada 15 segundos, promoção a cada 10 segundos, tema `DEFAULT`, logo visível e as flags de layout vertical, somente promoções e notícias desligadas. Loja, localização e rodapé começam ausentes. [Defaults do domínio](../../apps/api/src/display/display.constants.ts)

## Edição pela Web

A gestão de associações e agendamentos usa um contrato próprio. Cada mutação nessa coleção também atualiza as revisões de configuração e conteúdo. [Playlists associadas](display-playlists.md)

O [formulário de configuração](../../apps/web/src/pages/configuracoes/displays/DisplayDetailsPage.tsx) envia `PATCH /api/displays/:id` com JWT de operador e `displays:editar`. A concessão é global no serviço atual. A loja selecionada não cria um escopo de autorização por loja para essas rotas.

Apesar do verbo PATCH, nome, tempos, tema, quatro flags e `expectedConfigurationRevision` são obrigatórios no [DTO](../../apps/api/src/display/dto/update-display-configuration.dto.ts). Loja, localização e rodapé omitidos são gravados como `null`. Consumidores devem enviar o formulário completo para preservar esses valores. O pipe global remove campos extras e aplica as conversões/normalizações declaradas; enviar `timeZone` ou revisões de saída no body não substitui o cálculo do serviço.

A loja precisa existir; esse caminho não exige `activeStatus=true`. Estado, código IBGE e nome de cidade devem ser informados juntos. A validação confere a UF e o prefixo IBGE correspondente, sem consultar um catálogo externo de municípios. O serviço resolve o fuso IANA pela UF/cidade, incluindo os municípios do oeste do Amazonas. Remover a localização exige remover antes as playlists associadas.

Uma edição aceita incrementa `configurationRevision` e `contentRevision` uma vez. Revisão obsoleta retorna `409`, `display_configuration_changed`, sem escrita. Duas edições disputando a mesma revisão recebem um sucesso e um conflito. Reenviar o mesmo body com a revisão antiga também conflita; não é uma operação de reenvio idempotente.

| Condição | Resposta administrativa atual |
| --- | --- |
| Sem JWT ou sem `displays:editar` | `401` ou `403` |
| Campo obrigatório ausente, tipo ou limite inválido | `400` |
| Localização parcial ou UF/código divergentes | `400`, `display_location_incomplete` ou `display_location_mismatch` |
| Loja inexistente | `400`, `display_store_not_found` |
| Limpeza da localização com playlist associada | `400`, `display_location_required_by_playlists` |
| Tela inexistente | `404`, `display_not_found` |
| Revisão obsoleta ou perdida na disputa | `409`, `display_configuration_changed` |

O PATCH retorna os detalhes administrativos, incluindo diagnósticos. O ensaio HTTP valida a resposta com o schema do PATCH e verifica os efeitos usando a leitura da TV como consumidor final. [Administração do Display](display-admin.md)

## Consumo e compatibilidade da TV

O [cliente HTTP](../../apps/pdt-display/src/display/display-api.ts) valida a estrutura recebida e exige que `displayId` corresponda à credencial usada. O parser confere tipos, revisões positivas, flags, tema, loja coerente e localização/fuso. A API atual emite `contentRevision`, `serverTime` e `timeZone`; o cliente mantém tolerâncias para suas ausências em versões anteriores. A leitura do armazenamento também normaliza snapshots legados sem campos de loja. [Validação](../../apps/pdt-display/src/display/display-configuration.ts) · [Persistência](../../apps/pdt-display/src/display/display-storage.ts)

O [hook de conexão](../../apps/pdt-display/src/display/use-display-connection.ts) conserva o último snapshot válido em falhas de rede, resposta inválida ou revisão anterior. Uma revisão igual pode trazer outro payload: renomear a loja altera o nome consultado sem incrementar a revisão do Display. O hook compara também nome e configuração e persiste o snapshot alterado. Receber `401` inicia a invalidação da credencial e do estado vinculado. A frequência normal de configuração é 30 segundos, com retry de 10 segundos.

`pnpm test:contracts` exercita o servidor, PostgreSQL 16 e `getDisplayConfiguration` do cliente real em loopback. Os sete cenários cobrem identidade, leitura, edição, DTOs/permissões, revisão concorrente, localização, nome da loja e revogação após o guard. O teste da exportação verifica objetos anuláveis e rejeita schemas incompletos ou com tipos/tema inválidos. [Evidência](../validation/2026-11-16-display-configuration.md)

SecureStore, o hook React e a apresentação na TV exigem aparelho: editar configuração na Web, conferir a atualização visual, interromper/restaurar rede, reiniciar o app, renomear a loja sem editar a tela e revogar a credencial. Conferir a última configuração válida e a retomada do pareamento conforme o caso. Registre versão/build da API e APK e resultados sem material secreto. [Roteiro de vínculo](display-pairing.md#validação-e-teste-em-android-tv) · [H-03](../human-actions.md#h-03)
