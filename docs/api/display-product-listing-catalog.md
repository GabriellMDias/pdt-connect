# Cadastro de listas de produtos do Display

A API grava listas e seleções no PDT. O VRMaster fornece, em leitura, os produtos, preços e a hierarquia mercadológica da loja. A Web opera o cadastro pelo cliente HTTP da feature. A atribuição a uma tela e a entrega à TV têm contratos próprios. [OpenAPI](../references/api/display-product-listing-catalog.openapi.json) · [Cliente Web](../../apps/web/src/pages/configuracoes/display-product-listings/api.ts) · [Vínculos por tela](display-product-listing-assignments.md) · [Entrega à TV](display-content.md)

## Operações

Os caminhos partem de `/api/display-product-listings`. `:id` identifica a lista por UUID. Todas as rotas exigem JWT. Para leitura, basta `display-product-listings:consultar` ou `displays:consultar`. Para escrita, basta `display-product-listings:gerenciar` ou `displays:editar`. Falta de autenticação retorna `401` e falta de concessão retorna `403`.

| Método e caminho | Resultado |
| --- | --- |
| `GET /` | `200` com página de resumos PDT |
| `POST /` | `201` com resumo da lista vazia |
| `GET /:id` | `200` com resumo ou detalhe |
| `PATCH /:id` | `200` com resumo atualizado |
| `DELETE /:id` | `200` com ID e `deleted: true` |
| `GET /products/search` | `200` com página de produtos ativos no ERP |
| `GET /merchandising` | `200` com opções de um nível na loja |
| `POST /:id/products` | `201` com total solicitado, adicionado e já selecionado |
| `DELETE /:id/products` | `200` com total solicitado e removido |
| `POST /:id/products/select-filtered` | `201` com total encontrado, adicionado e já selecionado |
| `GET /:id/products/:productId/image` | Imagem binária com cache privado |
| `PATCH /:id/products/:productId` | `200` com o destaque gravado |

## Cadastro e detalhe

A criação exige uma loja cadastrada. A descrição tem de 1 a 200 caracteres após o corte de espaços. O padrão da situação é `ACTIVE`. O catálogo filtra por loja, situação e trecho da descrição sem distinção de maiúsculas. Ordena por atualização e ID decrescentes. As páginas começam em 1, com padrão 20 e limite de 100 registros. A projeção da loja traz `id`, `description`, `storeName` e `activeStatus`.

`GET /:id?includeProducts=false` consulta somente o PDT. O detalhe padrão resolve a seleção no ERP. Para um produto que perdeu disponibilidade na loja, devolve somente `idProduto`, `selected: true`, `highlight` e `availableForStore: false`. A contagem inclui esses itens.

Trocar loja com seleção retorna `409 display_product_listing_store_change_requires_clear` com `productCount`. Após confirmação com `clearProductsOnStoreChange: true`, a API troca a loja e limpa os itens na mesma transação, preservando os vínculos da lista. A exclusão retorna `409 display_product_listing_in_use` enquanto houver qualquer vínculo, inclusive inativo. Após desvincular, a exclusão remove os itens em cascata. [Tabela de listas](../references/database/display.md#publicdisplayproductlisting) · [Tabela de itens](../references/database/display.md#publicdisplayproductlistingitem)

## Busca e seleção

A busca retorna produtos com complemento ativo na loja. Filtros aceitam ID, trecho da descrição, código de barras textual e caminhos mercadológicos dos níveis 1 a 5. O filtro de código de barras compara o texto informado e a variante sem zeros à esquerda. Os preços regular, de oferta e Connect são textos decimais ou nulos. A paginação usa padrão 50 e máximo 100. Com `listingId`, a loja precisa coincidir e o resultado indica seleção e destaque. `selectedOnly` exige essa lista e restringe os resultados aos selecionados que continuam disponíveis.

A consulta mercadológica exige exatamente os pais do nível solicitado e retorna somente opções usadas por produtos ativos naquela loja. A seleção por filtro usa a mesma loja da lista e inclui todos os resultados correspondentes em uma transação, independentemente da página visível na Web.

Os lotes explícitos aceitam de 1 a 1.000 IDs positivos de 32 bits, distintos após a conversão para número. Se um ID estiver indisponível, a inclusão inteira recebe `400 display_product_listing_products_unavailable` com `invalidProductIds`. A inclusão repetida conta os já selecionados. A remoção procura os itens no PDT e pode retirar seleções indisponíveis no ERP. Repetir a remoção retorna zero itens removidos.

## Imagem e destaque

A prévia usa a loja da lista e pode consultar produtos ainda fora da seleção. O serviço tenta o cache por loja e produto e pode buscar a imagem no provedor. A resposta binária fornece tamanho, `ETag` e cache privado. Um `If-None-Match` igual ao ETag retorna `304`. `Range` retorna `206` para um intervalo atendido ou `416` para um intervalo fora do arquivo.

O destaque exige item selecionado. Ativar exige imagem disponível. Falha de imagem nesse passo retorna `400 display_product_highlight_requires_image`. Desativar o destaque grava a preferência sem consultar a imagem. [Ensaio HTTP](../validation/2026-11-19-display-product-catalog.md)
