# Tipos de rateio de centros de custo

O [OpenAPI de centros de custo](../references/api/cost-centers.openapi.json) inclui as cinco operações de manutenção de tipos de rateio. O [controller](../../apps/api/src/adm/cost-centers/cost-centers.controller.ts), os [DTOs](../../apps/api/src/adm/cost-centers/dto/create-cost-center-type.dto.ts) e o [serviço](../../apps/api/src/adm/cost-centers/cost-centers.service.ts) são as fontes do contrato. A Web usa o [cliente da feature](../../apps/web/src/pages/configuracoes/cadastro/cost-center-types/hooks/useCostCenterTypesCrud.ts). As rotas de sincronização ficam no [guia de importações ERP](cost-center-imports.md).

## Autorização e respostas

Todas as rotas abaixo têm o prefixo `/api/cost-centers`, JWT de usuário e `PermissionsGuard`. As concessões são independentes; ter consulta não permite manter o cadastro. Os guards atuais verificam a permissão global, sem restringir os itens às lojas do operador.

| Operação | Permissão `cost-center-types:` | Sucesso |
| --- | --- | --- |
| `POST /create-cost-center-type` | `incluir` | `201`, registro criado |
| `PATCH /update-cost-center-type/:id` | `editar` | `200`, registro atualizado |
| `DELETE /delete-cost-center-type/:id` | `excluir` | `200`, registro removido do PDT |
| `GET /find-all-cost-center-types` | `consultar` | `200`, lista com `costCenterTypeItems` |
| `GET /find-one-cost-center-type/:id` | `consultar` | `200`, registro; corpo vazio quando ausente |

POST, PATCH, DELETE e consulta individual retornam somente os campos do tipo: `id`, `description`, `activeStatus`, `id_costcentertype_vr`, `codcencus_sankhya`, `useParticipationStore`, `useParticipationCostCenter` e `verified`. A listagem acrescenta os itens, cada um com `id`, `costCenterTypeId`, `costCenterId`, `storeId`, `percentage` e `participation`. A consulta individual ausente conserva o HTTP `200` sem corpo e sem Content-Type JSON; não há objeto a validar nesse caso.

`activeStatus` e `codcencus_sankhya` aceitam NULL na persistência. Os quatro campos de conteúdo dos itens também aceitam NULL em dados históricos. Consulte as referências de [CostCenterType](../references/database/finance.md#publiccostcentertype) e [CostCenterTypeItem](../references/database/finance.md#publiccostcentertypeitem).

## Entrada e regras de rateio

A criação exige descrição, os três booleanos `verified`, `useParticipationStore`, `useParticipationCostCenter` e uma lista não vazia de itens. Cada item precisa de centro e loja positivos. Por percentual, todos os itens devem informar `percentage >= 0`; a soma arredondada para duas casas deve ser 100. Por participação, todos omitem ou anulam `percentage` e informam `participation`; tanto `true` como `false` são válidos. Misturar itens percentuais com itens sem percentual gera `400`.

Os DTOs usam conversão explícita: números em strings são convertidos, e `@Type(() => Boolean)` segue a conversão JavaScript. Assim, a string `"false"` é convertida para `true`. Clientes devem enviar booleanos JSON. O exemplo percentual `33.333 + 66.667` é aceito pelo arredondamento atual. Os schemas descrevem a forma tipada; regras agregadas e coerção são verificadas pelo HTTP e pelo serviço.

`activeStatus` omitido ou NULL na criação resulta em `true` no PDT. `id_costcentertype_vr` positivo reaproveita o ID informado no ERP; quando ausente, o serviço calcula `max(id) + 1`. `codcencus_sankhya` é opcional. Campos extras do body são removidos pelo pipe global.

O PATCH usa `PartialType`. Um body vazio preserva o registro. `costCenterTypeItems` omitido ou NULL preserva os itens; um array vazio gera `400`. Um array válido substitui integralmente os itens no PDT, gerando novos IDs. `activeStatus: null` persiste NULL no PDT e envia situação ativa (`1`) ao ERP. O ID no caminho usa `ParseIntPipe`.

## Gravação entre PDT e ERP

Na criação, a sequência é: criar/atualizar cabeçalho `tipocentrocusto` no ERP, criar tipo e itens aninhados no PDT, substituir itens `centrocustoitem` no ERP e criar a notificação interna. A notificação usa o ID do PDT e contempla usuários ativos com `notifyCostCenterType`, mais o usuário administrativo de ID zero quando presente.

Na edição, remoção e recriação dos itens e atualização do tipo ocorrem em uma transação Prisma. A sincronização do cabeçalho e dos itens ERP ocorre depois do commit local. O envio de itens apaga os anteriores e insere os novos um a um, sem transação que reúna todos esses passos. A exclusão do tipo atua somente no PDT; a FK dos itens impede excluir tipos ainda referenciados.

No ERP, percentual ausente vira zero. O centro é localizado por ID e `nivel = 3` para obter sua hierarquia. Quando não há correspondência, o serviço pula o item externo e mantém o item local, podendo retornar sucesso com listas diferentes.

| Falha observada | Estado e possibilidade de recuperação |
| --- | --- |
| FK local inválida durante criação | `400`; cabeçalho ERP pode permanecer sem tipo no PDT. Corrigir o item e informar aquele `id_costcentertype_vr` reaproveita o cabeçalho na fixture. |
| FK local inválida durante edição | `400`; transação local restaura tipo e itens anteriores antes de qualquer sincronização ERP. |
| Inserção de item ERP falha após criação local | `500`; tipo e itens permanecem no PDT, com cabeçalho e possível prefixo de itens no ERP. A notificação ainda não foi criada. |
| Repetir POST para um ID ERP já vinculado no PDT | `409` de unicidade, após a etapa de atualização do cabeçalho ERP. Não é um retry idempotente. |
| PATCH de itens após corrigir a falha externa | Substitui os itens locais e reenvia os externos; a fixture confirma convergência. Não recria a notificação da criação interrompida. |
| Exclusão de tipo com itens | `400`, mantém os registros. Tipo histórico sem itens pode ser excluído, mantendo o cabeçalho ERP. |

JWT ausente/inválido retorna `401`; concessão insuficiente, `403`; IDs malformados e rateios inválidos, `400`; edição/exclusão ausente, `404`. Conflitos únicos retornam `409`, falhas externas não tratadas retornam `500`. Os erros JSON têm `statusCode`, `message` textual ou array e `error` opcional.

Não há atomicidade distribuída nem recuperação automática nessas rotas. Coordenação, idempotência, concorrência de `max(id) + 1`, correspondência ERP e política de exclusão exigem avaliação própria no [plano](../implementation-plan.md#próximos-incrementos-de-documentação). Antes de qualquer recuperação real, conferir os dois bancos e obter autorização para o ambiente e a ação.

## Verificação e limites

`pnpm test:contracts` executa [nove cenários HTTP](../../apps/api/test/cost-center-types.http.cjs), com JWT, permissões, serviço, notificações, Prisma e `PgService` reais. O helper descartável aplica as migrations do PDT e cria um segundo banco PostgreSQL 16 para o ERP. A [estrutura sintética mínima](../../apps/api/test/support/cost-center-allocation.sql) cobre somente as consultas desse fluxo; a role de runtime não tem CREATE. As respostas JSON são confrontadas com o OpenAPI, e o corpo vazio da consulta ausente é verificado separadamente.

Os testes conferem os dois bancos, rollback, gravação parcial induzida por CHECK temporário, reutilização de cabeçalho e reconciliação por PATCH. Sankhya e e-mail externos são bloqueados; o parâmetro de e-mail está desativado na fixture. A prova não homologa o schema completo do ERP, concorrência de alocação de IDs, dispositivos ou a jornada inteira da Web. [Evidência local](../validation/2026-11-16-cost-center-types.md)
