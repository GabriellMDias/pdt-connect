# Permissões de usuário

O domínio mantém o catálogo de permissões ativas e as concessões globais/por loja dos usuários. A API de Configuração é dona da persistência; Web de Permissões e Mobile consomem a visão agrupada. Este guia descreve o comportamento atual sem alterar a política de acesso. [Controller](../../apps/api/src/config/permissions/permissions.controller.ts) · [Serviço](../../apps/api/src/config/permissions/permissions.service.ts) · [OpenAPI gerado](../references/api/permissions.openapi.json) · [Tabelas de identidade](../references/database/identity.md)

## Rotas e acesso

Todas as rotas exigem JWT de um usuário existente, ativo e com `codigoUsuarioVrMaster` vinculado. O usuário de ID zero mantém o bypass administrativo. Os testes usam o bootstrap HTTP, autenticação, guards, serviço e Prisma reais em PostgreSQL 16 descartável.

| Rota | Acesso e resultado |
| --- | --- |
| `GET /api/permissions` | `permissions:consultar` **ou** `permissions:editar` ativa; catálogo ordenado por código, somente permissões ativas |
| `GET /api/permissions/:userId` | Leitura do próprio usuário; para outro usuário, exige uma das duas concessões administrativas ativas. Retorna `{ userId, permissions }` |
| `PATCH /api/permissions/:userId` | `permissions:editar` ativa; aplica um lote e retorna a mesma visão agrupada com **200**, sem array externo |

Os guards administrativos verificam o código ativo, independentemente do `storeId` da concessão. Assim, uma concessão administrativa associada à loja 9102 também permite alterar escopos da loja 9101 ou globais. Os IDs são exemplos sintéticos. A [H-09](../human-actions.md#h-09) acompanha a definição desse alcance antes de uma mudança de política. `useStorePermission` orienta os consumidores; o serviço não o valida para permitir ou recusar uma concessão por loja.

Sem JWT ou com identidade inativa, a resposta é `401`. Falta de concessão administrativa retorna `403`. IDs de caminho não inteiros retornam `400`. A leitura de um usuário inexistente retorna `200` com `permissions: []`; não verifica a existência do usuário alvo.

## Catálogo e visão agrupada

O catálogo inclui `id`, `code`, `label`, `useStorePermission`, `groupPath`, `sourceType`, `sourceId` e `active`. `sourceId` pode ser null. `groupPath` usa o valor persistido sem espaços externos ou o [fallback pelo prefixo](../../apps/api/src/config/permissions/permission-groups.ts). A consulta não altera a coluna física, que continua aceitando NULL no dicionário.

Na visão por usuário, cada entrada contém `code`, `global`, `stores`, `useStorePermission` e `groupPath`. Entradas são ordenadas por código; não dependa da ordem das lojas. Permissões inativas ou sem concessão não aparecem. Uma concessão com `storeId=null` ativa `global`; lojas concedidas explicitamente continuam em `stores`, mesmo quando existe acesso global. O agrupamento não expõe IDs das linhas de `UserPermission`.

## Atualização e falhas

O consumidor deve enviar explicitamente códigos e intenção, embora o [DTO de PATCH](../../apps/api/src/config/permissions/dto/update-user-permission.dto.ts) seja parcial:

```json
{ "permissionsCode": ["synthetic:alpha"], "enable": true, "storeId": 9101 }
```

| Entrada | Comportamento observado |
| --- | --- |
| `enable=true`, sem `storeId` ou com null | Cria concessão global se ainda não existir |
| `enable=true`, `storeId` inteiro positivo | Upsert no escopo da loja; strings numéricas são convertidas |
| `enable=false` | Remove somente o escopo informado; remover global preserva lojas e vice-versa |
| `enable` omitido ou null | O DTO aceita e o serviço segue o ramo de remoção |
| `permissionsCode` omitido/null ou array com item numérico | Chega ao serviço e retorna `500`, sem completar a operação |
| `permissionsCode=[]` | `200` sem mudanças, inclusive para alvo inexistente |
| Código ausente/inativo ou repetido | `404` antes da transação; códigos repetidos podem produzir a mensagem sem código após os dois-pontos |
| `storeId` zero, negativo, fracionário ou não numérico | `400` na validação |
| Habilitar para usuário ou loja inexistente | `400` pela FK; revogar de usuário inexistente retorna visão vazia |

Campos extras são descartados pelo pipe global. Strings em `enable`, como `"false"`, são recusadas com `400`. Os schemas descrevem os tipos esperados; não substituem a prova dos casos permissivos ou de erro acima.

O serviço resolve os códigos ativos antes de abrir uma transação Prisma e aplica todos os códigos do lote no mesmo client transacional. O ensaio injeta falha após a primeira inserção, confere o rollback integral e repete o lote com sucesso após remover a causa. A repetição sequencial da habilitação não duplica a concessão. O banco tem unicidade composta para lojas e um índice parcial para o escopo global. Isso não comprova todos os entrelaçamentos concorrentes nem determina a resposta de dois escritores simultâneos.

## Consumidores e limites da prova

O [AuthProvider Web](../../apps/web/src/context/AuthProvider.tsx) lê as próprias concessões; a [tela de permissões](../../apps/web/src/pages/configuracoes/permissions/hooks/usePermissionsData.ts) carrega o catálogo e salva lotes separados por escopo, em paralelo. A transação da API cobre um PATCH, não o conjunto de requisições do botão Salvar. Uma falha entre esses PATCHs pode deixar parte das alterações confirmada; a recuperação deve reconciliar o estado recebido antes de repetir.

O [bootstrap Mobile](../../apps/mobile/src/features/bootstrap/api/bootstrap-api.ts) lê a mesma estrutura de objetos para o cache local. A rodada não altera esses clientes, permissões, payloads, schema físico, migrations ou seeds. O `UserPermissionEntity` do Swagger passa a representar os objetos realmente retornados e o PATCH deixa de anunciar `201`/array, mantendo o HTTP existente.

`pnpm test:contracts` executa os testes de exportação sem conexões e os dez cenários HTTP. O portal verifica o link direto para o PATCH e seu schema. A prova não exercita a tela de administração, o bootstrap do app em aparelho, a gravação concorrente nem o comportamento de todos os endpoints que consomem essas concessões. [Evidência](../validation/2026-11-17-permissions.md) · [Evoluções no plano](../implementation-plan.md#próximos-incrementos-de-documentação)
