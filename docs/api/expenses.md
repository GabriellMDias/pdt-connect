# Despesas, pré-despesas e limites do rateio

`ExpensesController` declara dez operações para `Expense` e `PreExpense`. O cadastro tem autenticação JWT global, sem permissões nomeadas ou restrição por loja. A prova HTTP distingue as operações utilizáveis com registros existentes das falhas de criação e roteamento. [OpenAPI](../references/api/expenses.openapi.json) · [Controller](../../apps/api/src/adm/expenses/expenses.controller.ts) · [Serviço](../../apps/api/src/adm/expenses/expenses.service.ts)

## Operações e acesso

| Rota | Comportamento atual para usuário ativo com JWT |
| --- | --- |
| `POST /api/expenses` | DTO inválido recebe `400`; corpo válido com `apportionments` recebe `500`, sem criar a despesa |
| `GET /api/expenses` | `200`, lista global dos campos escalares, sem ordenação ou paginação declaradas |
| `GET /api/expenses/:id` | `200`, campos escalares e `store` expandida, sem rateios |
| `PATCH /api/expenses/:id` | `200` ao editar campos escalares; enviar `apportionments` recebe `500` |
| `DELETE /api/expenses/:id` | `200`, registro removido; rateios existentes impedem a exclusão com `400` |
| `POST /api/expenses/pre-expenses` | DTO inválido recebe `400`; corpo válido com `apportionments` recebe `500`, sem criar o modelo |
| `GET /api/expenses/pre-expenses` | `400`: a rota `GET /expenses/:id`, registrada antes, interpreta `pre-expenses` como ID |
| `GET /api/expenses/pre-expenses/:id` | `200`, campos escalares do modelo, incluindo `isActived`, sem loja expandida ou rateios |
| `PATCH /api/expenses/pre-expenses/:id` | `200` ao editar campos escalares; enviar `apportionments` recebe `500` |
| `DELETE /api/expenses/pre-expenses/:id` | `200`, registro removido; rateios existentes impedem a exclusão com `400` |

JWT ausente ou inválido e usuário inativo recebem `401`. Usuário ativo sem concessões nomeadas mantém leitura e escrita globais. A query da listagem não aplica `storeId`, período ou paginação. Esses campos identificam o lançamento; não autorizam o acesso. A política de acesso deve ser definida antes de acrescentar guards ou filtros em uma mudança funcional. [Ações humanas](../human-actions.md#h-08)

O OpenAPI mantém o `201` padrão declarado dos dois POSTs e o `200` declarado do método de listagem de pré-despesas, com descrições explícitas de que esses sucessos não são alcançados pelo contrato atual. Os erros observados também têm schemas. O contrato não apresenta essas rotas como fluxos concluídos.

## Entrada e persistência

O DTO de despesa exige loja, data ISO 8601, descrição, valor positivo, tipo de despesa e array `apportionments`. O de pré-despesa exige loja, descrição, tipo, `isActived` booleano e o mesmo array. Os campos numéricos usam `Type(() => Number)`, `IsNumber` e `IsPositive`. Strings numéricas são convertidas. O array pode ser vazio; seus itens exigem centro de custo, loja, percentual positivo e `useParticipation` booleano. Não há validação de soma em 100 ou teto do percentual. [Despesa](../../apps/api/src/adm/expenses/dto/create-expense.dto.ts) · [Pré-despesa](../../apps/api/src/adm/expenses/dto/create-pre-expense.dto.ts)

Os serviços encaminham o DTO diretamente a `prisma.expense.create` ou `prisma.preExpense.create`. O campo `apportionments` não corresponde às relações Prisma `ExpenseApportionment`/`PreExpenseApportionment`. O Prisma recusa o argumento e o HTTP recebe `500`, tanto com array vazio quanto preenchido. Omiti-lo recebe `400` no DTO. O ensaio confere ausência de gravações nos pais e filhos em todos esses casos. Resolver a criação exige desenhar a gravação dos rateios e sua transação em mudança própria.

Os PATCHs usam `PartialType`: body vazio mantém o registro e campos extras são descartados, inclusive `id` e nomes das relações Prisma. Omitir `apportionments` permite editar escalares; enviá-lo como array ou `null` recebe `500` e preserva pai e rateios. Um valor que não seja array nem `null` recebe `400` no DTO.

A descrição conserva espaços e aceita texto vazio. O banco mantém valor monetário como `double precision`, sem escala decimal fixa. Valores históricos não positivos podem existir e são retornados; a entrada de criação/edição exige valor positivo. Os IDs das FKs são inteiros: frações aceitas pelo DTO são truncadas na persistência. A edição escalar admite associação a tipo inativo e a loja sem estado ativo informado.

A data com horário e deslocamento é normalizada na resposta ISO, como `2026-02-01T02:00:00+02:00` → `2026-02-01T00:00:00.000Z`. Uma data sem horário passa em `IsDateString`, mas o Prisma atual a recusa com `500`. Campos obrigatórios enviados como `null` no PATCH passam pela validação opcional e falham na persistência com `500`, sem alterar o registro.

ID malformado no caminho recebe `400`; consulta, edição escalar ou exclusão de registro inexistente recebem `404`. Loja ou tipo inexistente na edição recebe `400` por FK e preserva a linha. As FKs de rateios usam `ON DELETE RESTRICT`: remover o pai não apaga os filhos. Os métodos de rateio presentes no serviço não possuem rotas nesse controller.

## Dicionário e consumidores

| Tabela | Responsabilidade |
| --- | --- |
| [Expense](../references/database/finance.md#publicexpense) | Lançamento por loja, instante, tipo e valor |
| [PreExpense](../references/database/finance.md#publicpreexpense) | Modelo por loja e tipo, com estado `isActived` |
| [ExpenseApportionment](../references/database/finance.md#publicexpenseapportionment) | Destinos de uma despesa por loja/centro e percentual ou participação opcionais |
| [PreExpenseApportionment](../references/database/finance.md#publicpreexpenseapportionment) | Destinos de um modelo, com os mesmos campos opcionais |

O dicionário mantém tipos físicos, significado, ausência e ciclo de vida, derivados das migrations e dos metadados. As relações são distintas dos [tipos de rateio de centros de custo](cost-center-types.md). Este controller não calcula participação, gera lançamentos recorrentes, grava no ERP ou coordena os rateios com o pai.

A busca nas fontes versionadas de Web, Mobile e Display não encontrou consumo direto dessas rotas. Isso não comprova ausência de clientes externos ou consumidores de versões anteriores; a H-08 acompanha a identificação antes de mudar acesso ou comportamento. O fluxo de [Resultado Diário](../features/daily-result.md) possui regras e fontes próprias.

## Verificação

`pnpm test:contracts` usa JWT, guards, controller, serviço, Prisma e PostgreSQL 16 reais em fixture descartável. Os testes semeiam registros pela conexão Prisma da fixture para verificar consulta/edição/exclusão, já que o POST atual não os cria. As respostas são validadas contra os schemas exportados sem conexões. O navegador do portal verifica o link direto para a listagem interceptada e sua explicação. A prova não homologa clientes externos nem transforma as falhas legadas em comportamento desejado. [Estratégia](../testing.md) · [Evidência](../validation/2026-11-17-expenses.md)
