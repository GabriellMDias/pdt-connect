# Importação de centros de custo e tipos de rateio

As três rotas são POST com prefixo `/api/cost-centers`. O serviço seleciona as fontes e os filtros. As chamadas dispensam body e retornam uma lista JSON com status `201`, inclusive quando ela está vazia. [OpenAPI](../references/api/cost-centers.openapi.json) · [Controller](../../apps/api/src/adm/cost-centers/cost-centers.controller.ts) · [Serviço](../../apps/api/src/adm/cost-centers/cost-centers.service.ts)

| Operação | Acesso na API | Resposta `201` |
| --- | --- | --- |
| `POST /get-cost-center-vr` | Sem guard de autenticação | Centros de nível 3 do VRMaster com `id`, `description` e `activeStatus` |
| `POST /get-cost-center-type-vr` | JWT e `cost-center-types:editar` | Tipos agrupados com `id_costcentertype_vr`, `description`, `activeStatus` e `items` |
| `POST /get-cost-center-snk` | JWT e `cost-center-types:editar` | Centros novos do Sankhya com `CODCENCUS` inteiro e `DESCRCENCUS` textual |

O acesso das rotas protegidas é global. JWT ausente ou inválido retorna `401`, e a falta da permissão de edição retorna `403`. A rota sem guard altera o PDT mesmo sem JWT. O alcance pela infraestrutura de produção e a política para os consumidores existentes estão na H-05. [Ações humanas](../human-actions.md#h-05)

## VRMaster para PDT

A importação de centros lê `centrocusto` de nível 3. O estado ativo vem de `id_situacaocadastro = 1`. O PDT insere ou atualiza pela chave do ERP e conserva os centros que existem somente localmente.

A importação de tipos reúne as linhas por ID externo. O join exige correspondência dos três componentes do centro com um registro de nível 3, de modo que um cabeçalho ERP sem itens correspondentes fica fora da resposta. Cada item contém `costCenterId` inteiro, `storeId` inteiro ou nulo e `percentage` numérico ou nulo. O `PgService` converte `numeric` do PostgreSQL em número JSON.

O serviço atualiza descrição e situação do tipo local. Flags locais e o código Sankhya do tipo já existente são preservados. Para cada item, procura o primeiro correspondente à combinação tipo, centro e loja, grava o percentual da origem e define `participation=false`. Os itens que ficaram somente no PDT permanecem no cadastro.

As duas importações gravam em etapas sem uma transação por lote. Uma falha retorna `500`. Um item com loja inexistente, por exemplo, pode deixar o cabeçalho e as gravações anteriores no PDT. [Dicionário](../references/database/finance.md#publiccostcentertypeitem)

## Sankhya para VRMaster e PDT

A ação **Sincronizar tipos (SNK)** na Web chama a importação Sankhya. O adapter abre uma sessão, consulta `TSICUS` para o pai `201300` e situação ativa e encerra a sessão. O serviço exclui do lote os códigos já presentes em `CostCenterType.codcencus_sankhya`.

Para cada novo código, o serviço calcula `max(id) + 1` no VRMaster, insere um cabeçalho ativo que usa percentual e copia os itens do tipo ERP `21`. Em seguida importa os centros e os tipos do VRMaster no PDT, cria a notificação com o **ID do VRMaster** e grava o código Sankhya no tipo local. A repetição após uma associação completa retorna `[]` quando todos os códigos consultados já estão vinculados. [Cliente Web](../../apps/web/src/pages/configuracoes/cadastro/cost-center-types/hooks/useCostCenterTypesCrud.ts)

| Falha | Resposta e efeito |
| --- | --- |
| Login ou consulta recusados pelo Sankhya | `401` no login ou `400` na consulta. A resposta pode repassar a mensagem do provedor. A consulta recusada ainda tenta encerrar a sessão. |
| Cópia dos itens ERP falha após inserir o cabeçalho | `500`. O cabeçalho permanece sem os itens. A repetição depois de corrigida a falha pode criar outro ID ERP, deixando o cabeçalho anterior. |
| O tipo de referência está sem itens | A cópia aceita zero linhas, a importação ignora o cabeçalho sem itens correspondentes e a notificação pode ser persistida. A associação final retorna `404` por falta do tipo local. |
| A associação viola a unicidade do código Sankhya | O filtro Prisma retorna `409`. As etapas anteriores já podem ter gravado dados. |

O lote atravessa dois bancos e a notificação ocorre antes da associação do código. Após erro, confira o cabeçalho, os itens, o código e a notificação antes de repetir em um ambiente autorizado. A evolução da coordenação e do acesso segue o plano. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)

## Verificação

`pnpm test:contracts` exercita os controllers, o adapter Sankhya, o `PgService`, o Prisma e as notificações com PostgreSQL 16 descartável e um servidor Sankhya sintético em loopback. As respostas HTTP são validadas contra o OpenAPI gerado. [Evidência](../validation/2026-11-16-cost-center-imports.md)
