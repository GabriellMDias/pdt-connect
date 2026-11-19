# Listas de produtos vinculadas ao Display

A Web vincula listas de produtos existentes ao Display lógico. A lista tem loja e situação próprias. O vínculo define sua posição e sua atividade naquela tela. A entrega à TV consulta os vínculos elegíveis e gera uma revisão própria de produtos. [Cadastro das listas](display-product-listing-catalog.md) · [OpenAPI](../references/api/display-product-listing-assignment.openapi.json) · [Dicionário](../references/database/display.md#publicdisplayproductlistingassignment) · [Entrega à TV](display-content.md)

## Operações e concessões

Os caminhos abaixo partem de `/api/displays/:displayId/product-listings`. O UUID `displayId` identifica a tela lógica. O UUID `assignmentId` identifica o vínculo e `listingId` identifica a lista. As combinações de concessões da tabela exigem os dois códigos.

| Método e caminho | Concessões | Resultado |
| --- | --- | --- |
| `GET /` | `displays:consultar` | `200` com todos os vínculos ordenados |
| `GET /available` | `displays:consultar` e `display-product-listings:consultar` | `200` com página de listas elegíveis para novo vínculo |
| `POST /` | `displays:editar` e `display-product-listings:consultar` | `201` com os vínculos após acrescentar uma lista ativa ao fim |
| `PATCH /order` | `displays:editar` | `200` com os vínculos reordenados |
| `PATCH /:assignmentId/active` | `displays:editar` | `200` após alterar a atividade do vínculo |
| `DELETE /:assignmentId` | `displays:editar` | `200` com os vínculos restantes e posições compactadas |

Falta de JWT válido retorna `401`. A falta de uma concessão exigida retorna `403`. UUID inválido e corpo inválido retornam `400`. Sem tela, lista ou vínculo no escopo da operação, a API retorna `404`. [Cliente Web](../../apps/web/src/pages/configuracoes/displays/api.ts)

## Disponibilidade e loja

`available` retorna listas em situação `ACTIVE` que ainda não têm vínculo com a tela consultada. Vínculo inativo também exclui a lista dessa seleção. O filtro opcional `description` recebe um trecho de até 160 caracteres após o corte de espaços. A busca ignora maiúsculas e minúsculas. A ordenação usa descrição e ID crescentes. `page` começa em 1. `pageSize` aceita 1 a 50, com padrão 10.

A disponibilidade e a criação admitem uma lista de outra loja, inclusive quando essa loja está inativa. `displayStoreId` informa a loja da tela e pode ser nulo. `storeId` e `store` informam a loja da lista. A resposta da loja preserva `description`, `storeName` e `activeStatus` do cadastro, inclusive quando nulos. Uma lista pode ser vinculada a mais de um Display.

Na criação, `active` omitido ou nulo assume `true`. Lista inativa retorna `400 display_product_listing_inactive`. Duplicar a lista dentro da mesma tela retorna `409 display_product_listing_already_assigned`. Uma lista que foi desativada após a criação do vínculo continua visível no GET administrativo.

## Ordem, atividade e revisão

`assignmentIds` precisa conter todos os UUIDs v4 atuais da tela exatamente uma vez, inclusive os inativos. Lista vazia ou duplicada falha na validação. ID de outra tela ou conjunto incompleto recebe `400 display_product_listing_invalid_order`. Reordenar e desvincular compactam a ordem a partir de zero. As mutações usam um lock transacional por Display. Cada resposta de mutação consulta a coleção após a gravação.

A listagem administrativa retorna `productCount` e `highlightCount` da lista. O seletor de disponíveis retorna `productCount`. Alterar `active` no vínculo não altera `status` no catálogo. Desvincular preserva a lista e seus itens.

Essas mutações deixam `configurationRevision` e `contentRevision` do Display intactas. O snapshot de produtos inclui apenas vínculos ativos com listas ativas. Seu hash incorpora os vínculos elegíveis, suas posições e a revisão das listas. O teste HTTP aciona o serviço real de snapshot com listas vazias e verifica o hash após vincular, reordenar e desativar. [Evidência](../validation/2026-11-19-display-product-assignment.md)
