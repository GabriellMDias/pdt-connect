# Lojas, opções por permissão e importação

O cadastro `Store` é compartilhado por filtros, permissões e domínios operacionais. A Web usa o cadastro administrativo e dois seletores compartilhados. A referência física e o significado das colunas permanecem no dicionário. [OpenAPI](../references/api/stores.openapi.json) · [Controller](../../apps/api/src/config/stores/stores.controller.ts) · [Dicionário](../references/database/finance.md#publicstore)

## Operações e acesso

| Rota | Acesso atual | Sucesso |
| --- | --- | --- |
| `POST /api/stores` | JWT e `stores:incluir` | `201`, loja criada |
| `GET /api/stores` | JWT e `stores:consultar` | `200`, lojas com ID positivo, em ordem crescente |
| `GET /api/stores/options` | JWT | `200`, opções conforme `permissionCode` |
| `GET /api/stores/:id` | JWT e `stores:consultar` | `200`, loja pelo ID |
| `PATCH /api/stores/:id` | JWT e `stores:editar` | `200` com a loja atualizada. A [renumeração](parameters.md#exclusão-e-troca-de-código-da-loja) pode falhar por vínculo incoerente ou colisão de chave. |
| `DELETE /api/stores/:id` | JWT e `stores:excluir` | `200` com o registro removido ou `400` se houver [permissões](#exclusão-com-permissões-vinculadas), [parâmetros da loja](parameters.md#exclusão-e-troca-de-código-da-loja) ou outros vínculos restritivos |
| `POST /api/stores/get-stores-vr` | JWT e `stores:editar` | `201`, array selecionado no VRMaster |

JWT ausente ou inválido e usuário inativo recebem `401`. Nas rotas administrativas, uma concessão ativa da permissão nomeada permite a operação globalmente; a concessão por loja não limita esse cadastro. Usuários sem a permissão recebem `403`. O usuário de ID zero mantém o bypass administrativo existente. [Guard](../../apps/api/src/auth/guards/permissions.guard.ts)

## Entrada e integridade

A criação exige `id`, `description`, `storeName`, `cnpj` e `activeStatus`. O ID usa `IsNumber` e `IsPositive`; strings numéricas são recusadas. Nome, descrição e CNPJ aceitam texto vazio e conservam espaços. O nome tem limite de 50 caracteres no DTO. O CNPJ não tem validação de formato ou normalização. Campos extras são descartados pelo pipe global. [DTO](../../apps/api/src/config/stores/dto/create-store.dto.ts)

O banco exige ID inteiro e CNPJ único. A combinação atual de DTO e adapter aceita IDs fracionários e os trunca na persistência. Um ID fora do intervalo persistível passa pelo DTO e pode receber `500`. A listagem inclui lojas inativas e os valores históricos nulos de descrição, nome e estado. Query strings como `onlyActive` e `storeId` não filtram essa listagem. A consulta individual aceita IDs inteiros zero e negativos existentes, embora eles não apareçam nas listas.

O PATCH deriva de `PartialType`, admite body vazio e pode trocar o ID. Descrição, nome e estado aceitam `null` no banco. ID ou CNPJ enviado como `null` passa pela validação opcional e recebe `500` na persistência, preservando a linha. O OpenAPI descreve os tipos válidos; os testes HTTP também registram essas falhas legadas. [DTO de edição](../../apps/api/src/config/stores/dto/update-store.dto.ts)

ID malformado no caminho recebe `400`. Registro inexistente recebe `404` em consulta, edição e exclusão. Duplicidade de ID ou CNPJ recebe `409`. Alterar o ID propaga a chave para as FKs com `ON UPDATE CASCADE`. Dependências restritivas, como o cache de imagens do Display, impedem a exclusão com `400` e preservam o cadastro.

### Exclusão com permissões vinculadas

Se houver uma concessão com `UserPermission.storeId` igual ao ID da loja, o banco impede a exclusão com `ON DELETE RESTRICT`. A API responde `400` e orienta a revisão dos vínculos. A loja e as permissões ficam intactas. A restrição também vale para o administrador, códigos inativos e códigos com `useStorePermission=false`. Concessões globais têm `storeId=null` e não vinculam uma loja.

Antes de repetir o DELETE, revise as dependências com os responsáveis. Para uma concessão ativa cuja retirada foi autorizada, use a [revogação por loja](permissions.md#atualização-e-falhas) com o código, `enable=false` e o ID da loja. Omitir o ID seleciona o escopo global. Códigos inativos não aparecem na visão agrupada e o PATCH não os aceita. Encaminhe esses vínculos à administração de acessos para análise. Revogar permissões não remove outras dependências restritivas.

**Atualização do banco.** Aplique a [migration de restrição](../../apps/api/prisma/migrations/20261219100000_restrict_store_deletion_with_grants/migration.sql) do PDT antes de liberar a API atualizada. Planeje a janela para a troca e validação da FK nas tabelas de concessões e lojas. A proteção depende do banco migrado e continua válida ao retornar à API anterior. Mantenha a restrição durante a reversão do código. A troca de ID conserva `ON UPDATE CASCADE`.

A [FK anterior](../../apps/api/prisma/migrations/20250819122309_user_permission_by_id/migration.sql) atribuía `NULL` ao excluir a loja. A migration preserva os dados atuais. Se houver histórico de exclusões, confira as concessões globais com evidências anteriores e com o responsável pelos acessos antes de qualquer correção. O valor `NULL` sozinho não identifica a origem da concessão. [ADR 0015](../adr/0015-preservar-escopo-na-exclusao-de-loja.md)

## Opções por permissão

`GET /api/stores/options` usa apenas o guard JWT. Começa pela lista de IDs positivos, ordenada por ID, incluindo lojas inativas e campos nulos. O parâmetro opcional `permissionCode` é uma string com espaços externos removidos.

| Condição | Opções retornadas |
| --- | --- |
| Código ausente/vazio ou usuário de ID zero | Todas as lojas da lista |
| Código inexistente ou usuário sem concessões para ele | `[]` |
| Concessão para permissão com `useStorePermission=false` | Todas as lojas da lista |
| Alguma concessão com `storeId=null` | Todas as lojas da lista |
| Apenas concessões vinculadas a lojas | Interseção dos IDs concedidos com a lista |

A consulta de opções não filtra `Permission.active`. Uma concessão de permissão inativa pode retornar opções, enquanto o guard administrativo recusa a mesma permissão inativa. Repetir o parâmetro na URL como `permissionCode=a&permissionCode=b` faz o pipe global convertê-lo para a string `a,b`, consultada como um único código. Use um único parâmetro; a rota não combina permissões. O plano acompanha a revisão dessa entrada. As opções auxiliam o seletor; cada endpoint de negócio precisa validar a autorização e o escopo aplicáveis. [Serviço](../../apps/api/src/config/stores/stores.service.ts)

## Importação do VRMaster

O SQL lê `loja`, com `JOIN fornecedor` por `id_fornecedor`, e seleciona ID, descrição e CNPJ. Loja sem fornecedor correspondente fica fora do lote. A role da fixture ERP tem somente leitura; a importação escreve no PostgreSQL do PDT.

Para cada ID já cadastrado, o upsert atualiza somente a descrição, preservando nome local, CNPJ e estado ativo. Para um ID novo, usa a descrição também como nome, converte o CNPJ com `toString()` e define `activeStatus=false`. Descrição nula na origem pode gerar nome e descrição nulos na loja nova. Lojas removidas da origem permanecem no PDT. A resposta contém as linhas da consulta ERP, sem ordenação declarada.

O CNPJ da resposta pode ser número ou string, conforme o tipo da origem e o parser do adapter. Uma origem textual preserva zeros iniciais na resposta e no novo cadastro. Uma origem numérica já não fornece essa representação textual. CNPJ nulo causa falha na conversão, inclusive porque o objeto de criação é montado antes do upsert. CNPJ duplicado de uma loja nova também faz a importação falhar. [Entidade de resposta](../../apps/api/src/config/stores/entities/store-vr.entity.ts) · [Adapter](../../apps/api/src/db/pg/pg.service.ts)

O lote confirma cada upsert separadamente. Uma falha recebe `500` com `Failed to update stores` e pode deixar linhas anteriores já gravadas. Depois de corrigir a causa, a repetição percorre os IDs novamente e conserva as configurações locais descritas acima. O ensaio induz uma falha após a primeira loja nova gravada e confere a conclusão após retirar a causa. Atomicidade do lote e evolução de erros ficam no plano.

## Seletores Web

`StoreSelect` e `StoreMultiSelect` consultam `/api/stores/options` com JWT e também filtram as opções pelas concessões do `AuthContext`. Precisam do Router existente. `onlyActive` é um filtro do componente; a API de opções retorna inativas. Os defaults e a seleção controlada diferem:

| Comportamento | `StoreSelect` | `StoreMultiSelect` |
| --- | --- | --- |
| `permissionCode` | Opcional | Obrigatório |
| `syncUrl` | `false` | `true` |
| Chave da URL / chave legada | `storeId` / `loja` | `storeIds` / `lojas`, separados por vírgula |
| `onlyActive` | `false` | `false` |
| `autoSelectIfSingle` | `true`; entrega ID | `true`; entrega array de IDs como strings |

No seletor simples, `onlyActive` preserva a loja inativa já selecionada, desde que permaneça permitida. A carga e a falha preservam a seleção controlada; a normalização espera opções carregadas e permissões disponíveis. No múltiplo, `onlyActive` exclui também inativas já selecionadas. Sua normalização espera carga/permissões, mas não tem o marcador de carga bem-sucedida do simples. Confira a preservação da seleção em falhas ao evoluir esse componente.

Os metadados dos componentes registram estados, uso e acessibilidade e são publicados no catálogo gerado. A revisão dos seletores nesta rodada é de código; a prova HTTP cobre a API de opções. Nome acessível, foco, teclado e estados visuais precisam de verificação na tela consumidora. [StoreSelect](../../apps/web/src/components/inputs/StoreSelect.tsx) · [StoreMultiSelect](../../apps/web/src/components/inputs/StoreMultiSelect.tsx) · [Catálogo Web](../references/components/web.md)

O cadastro Web usa `GridForm` para editar e importar; criação e exclusão ficam ocultas nessa tela, embora existam na API. [Hook do cadastro](../../apps/web/src/pages/configuracoes/cadastro/stores/hooks/useStoresCrud.ts)

## Verificação

`pnpm test:contracts` usa JWT, guards, controller, serviço, Prisma e `PgService` reais, com migrations do PDT e ERP sintético em bancos descartáveis. Verifica permissões, opções, integridade, efeitos das FKs, erros, importação parcial e repetição. A exportação OpenAPI roda sem conexões. O navegador do portal verifica o acesso direto à operação de opções. A prova não homologa uma instalação ERP ou a interação visual dos seletores. [Concorrência e upgrade](../testing.md#lojas-e-opções-dos-seletores) · [Evidência anterior à restrição](../validation/2026-11-17-stores.md)
