# Entrega de conteúdo ao PDT Display

A API entrega programação, metadados de produtos e arquivos somente à TV autenticada. O [OpenAPI do dispositivo](../references/api/display-device.openapi.json) deriva dos decorators e entidades do [controller de conteúdo](../../apps/api/src/display/display-content.controller.ts). O [pareamento](display-pairing.md) define a credencial e sua revogação; a [configuração](display-configuration.md) define a localização e o fuso necessários para sincronizar.

| Operação sob `/api/displays/content` | Sucesso e cache | Conteúdo |
| --- | --- | --- |
| `GET /manifest` | `200`, `Cache-Control: private, no-store` | Manifesto completo ou confirmação `upToDate`. |
| `GET /media/:mediaId` | `200` ou `206`, cache privado imutável de um ano | Mídia associada ao Display lógico, com MIME, nome de arquivo e `X-Content-SHA256`. |
| `GET /product-images/:listingId/:productId/:imageHash` | `200`, cache privado configurável; `304` se o ETag exato corresponder | Versão de uma imagem autorizada, com MIME, tamanho e ETag. |

As três operações exigem Bearer de dispositivo; JWT de operador não o substitui. O Display lógico vem do principal autenticado. As consultas de conteúdo verificam novamente vínculo e versão. A credencial inválida ou revogada recebe `401`; uma mídia/imagem fora das associações autorizadas recebe `404`. Conhecer um UUID, URL, hash ou ETag não concede acesso.

## Manifesto e revisões

`revision` representa a revisão numérica local da programação. `productsRevision` representa o hash do snapshot de produtos. Os parâmetros são strings opcionais; a comparação de programação usa `Number` e inteiro seguro. Valor inválido ou diferente solicita o manifesto completo, sem tornar essa query um erro de DTO.

| Situação | Resposta atual |
| --- | --- |
| Programação e produtos correspondem às revisões informadas | `upToDate=true`, IDs/revisões, fuso, tempo do servidor e disponibilidade de produtos. |
| Programação mudou ou o hash de produtos diverge | `upToDate=false`, com playlists, agendas, itens e produtos disponíveis. Mudança somente de preço/produto também pode exigir o manifesto completo. |
| Cliente omite `productsRevision` e sua revisão de programação coincide | Mantém o atalho legado `upToDate=true`. O cliente atual envia `productsRevision`, usando string vazia quando ainda não possui snapshot. |
| Não há listagem ativa atribuída | Produtos disponíveis com lista vazia e hash válido. A lista vazia é uma publicação válida. |
| A geração dos produtos falha | `productsAvailable=false`, revisão e listagens de produtos ausentes (`null` no manifesto completo). A entrega da programação continua. |
| Display não tem fuso/localização configurados | `404`, `display_content_timezone_missing`. |

O manifesto completo inclui associações de playlists ordenadas por posição e itens ordenados dentro de cada playlist. As associações inativas e as agendas também são enviadas: o app decide a elegibilidade offline. O servidor não seleciona somente a mídia visível no instante da consulta. Uma publicação sem playlists é um manifesto completo válido e substitui a programação anterior.

Produtos vêm das associações ativas com listagens `ACTIVE`. O [serviço de snapshot](../../apps/api/src/display-product-listing/display-product-snapshot.service.ts) consulta o banco próprio e o ERP pelos adapters existentes. Preços normal, oferta e Connect são textos decimais anuláveis; a revisão inclui o conteúdo resolvido. Datas de geração, revisão da programação e hash de produtos têm finalidades próprias. O cache de listagem usa `DISPLAY_PRODUCT_SNAPSHOT_CACHE_TTL_SECONDS` (padrão 90 s); os testes invalidam explicitamente esse cache ao preparar uma atualização do ERP.

As rotas administrativas de vínculo gerenciam atividade e ordem por tela. O ensaio de contrato verifica o efeito dessas mudanças no hash de produtos. [Listas vinculadas ao Display](display-product-listing-assignments.md)

Os downloads no manifesto são caminhos relativos à base `/api`, sempre autenticados. As respostas não incluem caminhos físicos de armazenamento, tokens ou credenciais externas. A leitura de programação e a geração de produtos não formam uma transação distribuída entre bancos. A prova local desta rodada não cobre todos os entrelaçamentos de publicação concorrente.

## Mídia e imagem de produto

Para mídia, a autorização exige que o arquivo participe de uma playlist associada à tela autorizada. A consulta atual inclui associações inativas e horários fora da agenda. Retirar a associação remove a autorização de download. [Serviço de conteúdo](../../apps/api/src/display/display-content.service.ts)

O arquivo precisa existir e ter o tamanho persistido. Ausência ou tamanho divergente retorna `404`, `display_content_media_file_not_found`; mídia não associada retorna `display_content_media_not_found`. O SHA-256 do upload é enviado no manifesto e no header de download. **O servidor não recalcula o hash em cada leitura**: alteração do arquivo com o mesmo tamanho pode ser entregue com o hash anterior. O cliente confere SHA-256 ao preparar o cache de mídia. Uma verificação adicional no servidor precisa de avaliação própria de custo e compatibilidade.

`sendFile` mantém a entrega por intervalo: `Range: bytes=0-7` retorna `206` e `Content-Range`; intervalo fora do arquivo retorna `416`. O nome no `Content-Disposition` usa codificação UTF-8. MIME e cache continuam os do armazenamento existente. [Layout e operação dos arquivos](../operations/storage.md)

Para imagem de produto, a associação à TV deve estar ativa, a listagem deve ser `ACTIVE` e conter o produto. Só depois dessas verificações o serviço resolve a versão solicitada e aplica o ETag. Versão inexistente retorna `404`, `product_image_version_not_found`; associação/produto indisponíveis retornam `display_product_image_not_found`. Um ETag válido de outra tela não produz `304`.

O cache de imagem pode satisfazer a versão sem HTTP externo. A resposta `200` define `ETag`, `Content-Length` e `Cache-Control: private, max-age=<segundos>`; o padrão de `PRODUCT_IMAGE_CLIENT_CACHE_SECONDS` é 3600 s. O `304` não tem corpo. Falhas da resolução externa podem produzir os erros existentes `502`, `503` ou `504`; essa integração exige prova própria com o provedor. [Serviço de imagens](../../apps/api/src/display-product-listing/display-product-image.service.ts)

## Cache da TV e validação

O app mantém a programação em arquivos e os produtos em SQLite. A [continuidade de conteúdo](../applications/display/content-continuity.md) explica STAGING, ACTIVE, validação de arquivos, promoção e seleção do player. Produto indisponível (`null`) preserva o snapshot anterior; uma publicação vazia válida tem outro significado. A revogação impede novos acessos HTTP; não equivale a apagar instantaneamente arquivos já baixados ou encerrar toda transferência em andamento.

`pnpm test:contracts` inclui oito cenários com controllers, serviços, Prisma, adapter ERP, arquivos e cliente reais. O teste cria PostgreSQL 16 descartável com banco PDT migrado e outro banco de ERP sintético, acessado por role somente leitura. O mesmo ensaio ativa e reabre o cache/SQLite do app, verifica preços e tolera falha no ERP. Download, autorização, headers, intervalo e ETag são conferidos por HTTP. [Evidências e limites](../validation/2026-11-16-display-content.md)

`pnpm test:display:continuity` mantém os quatro cenários de falha do cache com servidor sintético. A fixture compartilhada também pode usar a API real em loopback; não aceita destino remoto. Os adapters substituem interfaces nativas do Expo por arquivos, SQLite e SHA locais, sem substituir a sincronização do app.

Em Android TV, sincronize playlists e preços, interrompa a rede/consulta ao ERP, reabra o app e confira o último conteúdo válido. Publique revisão vazia, altere um produto sem trocar a programação e revogue o vínculo. Confira decodificação, reprodução, limpeza e navegação com controle remoto. Registre APK/API e resultados no [roteiro de homologação](../human-actions.md#h-03); a prova Node não executa o sistema Android nem o decoder.
