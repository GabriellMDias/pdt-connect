# Cadastro de centros de custo

O [OpenAPI parcial](../references/api/cost-centers.openapi.json) cobre dez operações: as cinco do cadastro persistido no PostgreSQL próprio, descritas aqui, e cinco de [tipos de rateio](cost-center-types.md). As descrições vêm do [controller](../../apps/api/src/adm/cost-centers/cost-centers.controller.ts), dos DTOs e das entidades de resposta. As importações ERP do [serviço](../../apps/api/src/adm/cost-centers/cost-centers.service.ts) continuam no inventário geral.

## Autenticação e alcance

As cinco operações usam o JWT existente. O usuário precisa existir, estar ativo e ter `codigoUsuarioVrMaster` vinculado. O cadastro atual tem alcance global para usuários autenticados e consulta as mesmas tabelas para operadores diferentes. Parâmetros extras de loja na query são ignorados por essas rotas.

O CRUD aplica `JwtAuthGuard`. As permissões de manutenção de tipos de centro de custo pertencem às outras operações do controller. Os testes usam dois operadores sem concessões específicas e verificam o acesso global, a rejeição de JWT inválido e a recusa de uma sessão cujo usuário foi desativado.

## Operações e payloads

| Operação | Sucesso | Comportamento |
| --- | --- | --- |
| `POST /api/cost-centers` | `201` | Cria o registro com o ID numérico informado, descrição e estado ativo |
| `GET /api/cost-centers` | `200` | Retorna a lista global |
| `GET /api/cost-centers/:id` | `200` | Retorna o registro pelo ID |
| `PATCH /api/cost-centers/:id` | `200` | Atualiza apenas os campos enviados e retorna o registro resultante |
| `DELETE /api/cost-centers/:id` | `200` | Retorna o registro removido |

A resposta contém `id`, `description` e `activeStatus`. O ID de resposta é inteiro. `activeStatus` aceita `boolean` ou `null`, conforme a [estrutura física existente](../references/database/finance.md#publiccostcenter).

Na criação, os três campos são obrigatórios. O DTO usa `IsNumber`, `IsString` e `IsBoolean`, sem conversão declarada de strings numéricas ou booleanas. A descrição conserva os espaços e aceita texto vazio. Os IDs zero e negativos são aceitos. Campos extras do body são removidos pelo pipe global.

O PATCH deriva de `PartialType`. Um body vazio retorna o estado atual. `activeStatus: null` é aceito e persiste o estado anulável. `id` também faz parte do payload de edição. Sua alteração pode renumerar a chave e atualizar dependências por FK, como `Department.costCenterId`.

O caminho `:id` usa `ParseIntPipe`. No body, a combinação atual de validação e persistência aceita números fracionários e trunca sua parte fracionária antes de persistir o ID. O ensaio registra `8107.75` persistido como `8107`. Outro valor com a mesma parte inteira conflita com essa chave.

## Erros e integridade

| Condição | Resposta atual |
| --- | --- |
| JWT ausente, inválido ou usuário desativado | `401` |
| Campo obrigatório ausente na criação, tipo inválido ou ID de caminho inválido | `400` |
| Registro ausente em consulta, edição ou remoção | `404` |
| ID duplicado na criação ou edição | `409` |
| Exclusão de um registro referenciado por departamento | `400` |
| `id: null` ou `description: null` no PATCH | `500`, rejeitado pela persistência após a validação opcional |

O payload de erro contém `statusCode` e `message`, como texto ou lista de mensagens de validação. `error` é opcional. O filtro Prisma existente mantém suas mensagens de persistência, cujo texto varia com a operação.

Os conflitos de chave e as restrições de FK são resolvidos pelo PostgreSQL. Duas criações concorrentes para o mesmo ID produzem um `201` e um `409`. Uma exclusão recusada por FK mantém o cadastro e sua dependência. A edição que conflita com outra chave também preserva o estado anterior.

## Verificação

`pnpm test:contracts` exporta o OpenAPI sem abrir conexões e executa a suíte HTTP sobre PostgreSQL 16 descartável, com login, JWT, controller, serviço, Prisma e filtro de exceções reais. A suíte bloqueia os adapters de ERP e notificações, exercita as cinco operações e confere as respostas com Ajv.

O ensaio cobre autenticação, dois operadores, DTOs, campos extras, estado legado anulável, conflitos simultâneos, edição de chave, integridade referencial e as conversões existentes. Os [tipos de rateio](cost-center-types.md) têm um ensaio próprio com dois bancos. As importações VRMaster/Sankhya seguem como expansão posterior do plano. [Evidência local do CRUD](../validation/2026-11-16-cost-centers.md)
