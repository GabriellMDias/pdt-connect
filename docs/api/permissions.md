# Permissões de usuário

O domínio mantém o catálogo de permissões ativas e as concessões globais ou por loja. A API de Configuração grava os lotes enviados pela Web. A sincronização Mobile consulta as concessões persistidas para montar os acessos no dispositivo. [Controller](../../apps/api/src/config/permissions/permissions.controller.ts) · [Serviço](../../apps/api/src/config/permissions/permissions.service.ts) · [OpenAPI gerado](../references/api/permissions.openapi.json) · [Tabelas de identidade](../references/database/identity.md)

## Rotas e acesso

Todas as rotas exigem JWT de um usuário existente, ativo e com `codigoUsuarioVrMaster` vinculado. O usuário de ID zero mantém o bypass administrativo. Os testes usam o bootstrap HTTP, autenticação, guards, serviço e Prisma reais em PostgreSQL 16 descartável.

| Rota | Acesso e resultado |
| --- | --- |
| `GET /api/permissions` | `permissions:consultar` **ou** `permissions:editar` ativa; catálogo ordenado por código, somente permissões ativas |
| `GET /api/permissions/:userId` | Leitura do próprio usuário; para outro usuário, exige uma das duas concessões administrativas ativas. Retorna `{ userId, permissions }` |
| `PATCH /api/permissions/:userId` | `permissions:editar` ativa; aplica um lote e retorna a mesma visão agrupada com **200**, sem array externo |

Os guards administrativos verificam o código ativo, independentemente do `storeId` da concessão. Assim, uma concessão administrativa associada à loja 9102 também permite alterar escopos da loja 9101 ou globais. Os IDs são exemplos sintéticos. A [H-09](../human-actions.md#h-09) acompanha a definição desse alcance antes de uma mudança de política. `useStorePermission` orienta os consumidores; o serviço não o valida para permitir ou recusar uma concessão por loja.

Sem JWT ou com identidade inativa, a resposta é `401`. Quem não tem acesso a outro usuário recebe `403` antes da consulta de existência. O ID do caminho deve ser inteiro de 32 bits com sinal. Formato ou intervalo inválido retorna `400`.

Um usuário existente sem concessões ativas retorna `200` com `permissions: []`, inclusive quando a conta consultada está inativa. Se o usuário não existir, GET e PATCH válidos retornam `404` com `code: "permission_user_not_found"`. Ao copiar acessos, trate essa resposta como origem indisponível. Interpretá-la como uma lista vazia poderia preparar revogações no destino.

## Cadastro na inicialização

Antes de atender requisições, o [módulo de permissões](../../apps/api/src/config/permissions/permissions.module.ts) lê o [catálogo estático](../../apps/api/prisma/seed/jsons/permissions.json) e inclui no PostgreSQL do PDT os códigos ausentes. As novas permissões ficam ativas e sem concessões. O escopo por loja exige `useStorePermission: true`. O log de inicialização informa a quantidade inserida.

O [seed de permissões](../../apps/api/prisma/seed/modules/02-permissions.ts) usa a [mesma operação](../../apps/api/src/permissions/permission-catalog.ts). Repetir a inicialização preserva IDs, rótulos, grupos, escopos, permissões inativas e todos os vínculos de usuário. Retirar uma entrada do JSON mantém o registro no banco. Mudanças de escopo, desativações e exclusões exigem uma alteração explícita e revisada.

Se o arquivo estiver ausente, inválido ou contiver códigos repetidos, a inicialização falha. Confira o arquivo incluído na imagem e a aplicação das migrations antes de tentar novamente. [Procedimento de release](../operations/versioning.md#releases-com-novas-permissões)

## Catálogo e visão agrupada

O catálogo inclui `id`, `code`, `label`, `useStorePermission`, `groupPath`, `sourceType`, `sourceId` e `active`. `sourceId` pode ser null. `groupPath` usa o valor persistido sem espaços externos ou o [fallback pelo prefixo](../../apps/api/src/config/permissions/permission-groups.ts). A consulta não altera a coluna física, que continua aceitando NULL no dicionário.

Na visão por usuário, cada entrada contém `code`, `global`, `stores`, `useStorePermission` e `groupPath`. Entradas são ordenadas por código; não dependa da ordem das lojas. Permissões inativas ou sem concessão não aparecem. Uma concessão com `storeId=null` ativa `global`; lojas concedidas explicitamente continuam em `stores`, mesmo quando existe acesso global. O agrupamento não expõe IDs das linhas de `UserPermission`.

Enquanto uma concessão referenciar uma loja, a [exclusão da loja](stores.md#exclusão-com-permissões-vinculadas) fica bloqueada. Isso também vale para códigos inativos omitidos na consulta. A troca do ID da loja atualiza a referência na concessão.

Com `useStorePermission=false`, a Web mostra os IDs já vinculados em modo de leitura, inclusive o zero reservado caso exista. Uma concessão por loja pode continuar dando acesso mesmo com **Global** desligado. A API preserva a concessão e a revogação explícitas para códigos ativos e lojas de ID positivo. Para remover um desses vínculos, envie `enable=false` com a loja correspondente. A loja zero fica fora do seletor e do PATCH. Converter um vínculo em global pode alterar o conjunto de dispositivos Mobile que recebem o acesso.

## Atualização e falhas

O [DTO de PATCH](../../apps/api/src/config/permissions/dto/update-user-permission.dto.ts) exige uma lista de códigos distintos e uma decisão booleana para um único escopo. Para conceder acesso à loja de exemplo, envie o seguinte corpo.

```json
{ "permissionsCode": ["synthetic:alpha"], "enable": true, "storeId": 9101 }
```

| Entrada | Comportamento observado |
| --- | --- |
| `enable=true`, sem `storeId` ou com null | Cria concessão global se ainda não existir |
| `enable=true`, `storeId` inteiro positivo | Concede somente para a loja informada. Repetir a concessão preserva a linha existente. |
| `enable=false` | Revoga somente no escopo informado. Remover o global preserva as lojas e vice-versa. |
| `enable` omitido, null, número ou texto, inclusive `"false"` | `400` sem alterar as concessões |
| `permissionsCode` ausente, null ou fora de uma lista de strings | `400` |
| Código vazio, só com espaços ou repetido | `400` para o lote inteiro |
| `permissionsCode=[]` | `200` sem mudanças para um usuário existente |
| Código desconhecido ou inativo | `404` antes da transação |
| `storeId` booleano, array, fracionário ou fora de 1 a 2147483647 | `400` |
| Usuário inexistente | `404` com `permission_user_not_found` inclusive ao revogar ou enviar lista vazia |
| Conceder para loja inexistente | `400` pela FK |
| Conflito de unicidade que deixa uma concessão faltando | `409` com rollback do lote |

Envie `storeId` como número. Por compatibilidade, a API também converte strings de dígitos decimais como `"9101"`, tolerando espaços externos. Notação científica, hexadecimal ou fracionária em texto retorna `400`. Campos extras são descartados. Os códigos são comparados como enviados, sem normalização.

### Concorrência e compatibilidade

Após resolver os códigos ativos, o serviço ordena os lotes de escrita pelo lock transacional `user-permissions:<userId>:<storeId ou global>`. Omitir a loja e enviar null disputam a mesma chave. Uma revogação que aguarda uma concessão vê o lote confirmado inteiro. O índice parcial protege o escopo global e a unicidade composta protege cada loja. Se o banco ignorar inserções por conflito, a API verifica a presença de todos os códigos solicitados antes do commit. [ADR 0017](../adr/0017-lotes-de-permissoes.md)

GET e PATCH mantêm o usuário protegido contra exclusão até montar a resposta agrupada na mesma transação. A [exclusão de usuário](../../apps/api/src/config/users/users.service.ts) bloqueia a conta antes de remover os vínculos. Se a exclusão terminar primeiro, o editor recebe `404`. Se o PATCH terminar primeiro, a exclusão remove também as novas concessões. A resposta do PATCH descreve o lote naquele momento. Outros pedidos podem modificar o estado em seguida.

Ao atualizar, confira se integrações próprias enviam `enable` e `permissionsCode` válidos e tratam o novo `404`. Conclua a atualização de todas as instâncias da API antes de retomar cópias, edições e exclusões de usuários. Uma versão antiga pode devolver lista vazia para origem excluída, aceitar revogação implícita ou ignorar a ordem dos bloqueios. Essa alteração usa os índices existentes e dispensa migration.

## Salvamento e recuperação na Web

O [AuthProvider Web](../../apps/web/src/context/AuthProvider.tsx) lê as próprias concessões. A [página de permissões](../../apps/web/src/pages/configuracoes/permissions/PermissionsPage.tsx) agrupa os códigos por decisão e escopo. A [modal de permissões da tela](../../apps/web/src/components/modals/ScreenPermissionsModal.tsx) separa os pedidos por usuário, código e escopo. Filtrar a lista da modal mantém as edições dos demais usuários. O operador e o usuário zero ficam bloqueados nessa grade.

Um clique em **Salvar** pode gerar vários PATCHs independentes. O [editor compartilhado](../../apps/web/src/pages/configuracoes/permissions/hooks/usePermissionEditor.ts) aguarda todos, inclusive se algum falhar, e consulta de novo cada usuário alterado. A edição permanece bloqueada até concluir a conferência.

| Situação | Como proceder |
| --- | --- |
| A consulta confirma as mudanças | O editor atualiza a base usada para calcular novas alterações. Salvar fica desabilitado até outra edição. |
| Parte das mudanças continua pendente | Confira os itens marcados como alterados. Salve novamente para enviar apenas as diferenças. Na modal, limpe o filtro de usuários para revisar a lista inteira. |
| O servidor confirmou o estado solicitado apesar de erro em um dos pedidos | O aviso informa que não é preciso reenviar. |
| A origem da cópia foi excluída | O aviso preserva o rascunho do destino. Escolha outra origem. |
| O GET confirma que o usuário foi excluído | A página libera a escolha de outra pessoa. A modal retira apenas a linha afetada e conserva os demais rascunhos. O salvamento não exibe sucesso para um usuário removido. |
| A confirmação falhou por outro motivo, inclusive um `404` sem o código esperado | O rascunho fica visível e bloqueado. Use **Recarregar** para consultar novamente sem gravar. Se o acesso tiver sido revogado, regularize a autorização antes de tentar outra vez. |

O [cálculo das diferenças](../../apps/web/src/pages/configuracoes/permissions/services/permissionChanges.ts) reaplica ao resultado confirmado apenas os códigos e escopos solicitados. Assim, uma atualização de outra loja ou permissão por outro administrador não entra no reenvio. Uma resposta tardia de leitura ou cópia não pode preencher o editor de outro usuário.

Ligar **Global** em um código por loja prepara a retirada dos vínculos explícitos. Desfazer essa seleção antes de gravar restaura as lojas do rascunho. A cópia preserva os vínculos do destino em códigos sem edição por loja. O rascunho existe somente em memória. Fechar a modal, sair da página ou atualizar o navegador pode descartá-lo. As gravações já confirmadas permanecem no servidor.

## Outros consumidores e limites da prova

O [Mobile](../../apps/mobile/src/features/device-auth/services/device-bootstrap.service.ts) chama `/mobile/sync/bootstrap`. O [serviço do dispositivo](../../apps/api/src/mobile-device/mobile-device.service.ts) lê as concessões e monta os acessos por usuário considerando as lojas do aparelho. Esse fluxo não envia o PATCH administrativo.

`pnpm test:contracts` verifica a exportação OpenAPI e o [comportamento HTTP e concorrente](../testing.md#permissões-de-usuário). O [ensaio da Web](../testing.md#recuperação-das-permissões-na-web) usa os formulários reais e uma API local. O bootstrap em aparelho exige validação própria. [Evidência do contrato anterior](../validation/2026-11-17-permissions.md) · [Evoluções no plano](../implementation-plan.md#próximos-incrementos-de-documentação)
