# Departamentos e hierarquia mercadológica

O cadastro `Department` guarda o centro de custo, a descrição, os dois componentes da hierarquia VRMaster e o nível. O cadastro manual e a importação externa usam a mesma tabela. [OpenAPI](../references/api/departments.openapi.json) · [Controller](../../apps/api/src/adm/departments/departments.controller.ts) · [Dicionário](../references/database/finance.md#publicdepartment)

## Operações e acesso

| Rota | Acesso atual | Sucesso |
| --- | --- | --- |
| `POST /api/departments` | JWT de usuário | `201`, registro criado com ID automático |
| `GET /api/departments` | JWT de usuário | `200`, lista global, vazia como `[]` |
| `GET /api/departments/:id` | JWT de usuário | `200`, registro pelo ID local |
| `PATCH /api/departments/:id` | JWT de usuário | `200`, registro atualizado |
| `DELETE /api/departments/:id` | JWT de usuário | `200`, registro removido |
| `POST /api/departments/get-departments-vr` | Sem guard de autenticação | `201`, array dos departamentos selecionados no ERP |

As cinco operações de cadastro exigem usuário ativo e têm alcance global, sem permissões nomeadas adicionais ou filtro de loja. A importação altera o PDT mesmo sem JWT ou com Bearer inválido. A H-05 acompanha a decisão de acesso das importações legadas. [Ações humanas](../human-actions.md#h-05)

## Entrada e integridade

A criação exige `costCenterId`, `description`, `departmentVrId1`, `departmentVrId2` e `level`. Os IDs e o nível usam `IsNumber`, sem conversão de strings. O nível precisa ser positivo na validação de entrada. O cadastro manual aceita níveis além de 1 e 2, e a descrição conserva espaços ou texto vazio.

O PostgreSQL exige centro de custo existente e mantém os campos numéricos como inteiros. A combinação atual de DTO e adapter aceita frações e trunca sua parte fracionária na persistência. No ensaio, `level=0.5` passa na validação e é gravado como `0`. Os componentes hierárquicos também aceitam números negativos na entrada. [DTO](../../apps/api/src/adm/departments/dto/create-department.dto.ts) · [Schema](../../apps/api/prisma/schema.prisma)

O PATCH deriva de `PartialType`. Um body vazio mantém o registro. Campo obrigatório enviado como `null` passa pela validação opcional e falha na persistência com `500`. Uma FK inexistente recebe `400` e preserva a linha anterior. O ID do cadastro vem do caminho e campos extras como `id` no body são descartados. A hierarquia não possui unicidade própria, de modo que criações com os mesmos valores podem produzir IDs distintos.

JWT ausente ou inválido e usuário inativo recebem `401`. Um ID de caminho malformado recebe `400`. Consulta, edição ou remoção de um registro inexistente recebem `404`.

## Importação do VRMaster

O SQL lê `mercadologico` de níveis 1 e 2 e exige a correspondência com um registro de nível 1 do mesmo `mercadologico1`. O centro de custo usado é o do nível 1. Quando esse vínculo é nulo, a consulta usa o ID `0`. O centro correspondente precisa existir no PDT, inclusive o zero.

Cada linha é inserida ou atualizada por `mercadologico.id`. A importação substitui os campos da linha local que já possui aquele ID, incluindo um cadastro manual. As linhas que desapareceram da origem permanecem no PDT. O retorno contém as linhas selecionadas do ERP, sem ordenação declarada. [Serviço](../../apps/api/src/adm/departments/departments.service.ts)

O lote grava cada upsert separadamente. Uma falha retorna `500` com `Failed to update departments` e pode deixar linhas anteriores já gravadas. O ensaio induz falha depois de um upsert confirmado e verifica a conclusão do lote após retirar a causa.

IDs explícitos da importação preservam o contador da sequência automática. Quando uma criação manual gera um ID já importado, o PostgreSQL recusa a duplicidade e o HTTP retorna `409`. A avaliação da coordenação do lote e da sequência fica no plano. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)

## Consumo na Web e verificação

O seletor mercadológico da Curva ABC consulta a listagem com JWT. Ele monta os pais a partir de `level=1` e associa filhos de `level=2` pelo primeiro componente hierárquico. Seus códigos de seleção são os componentes VRMaster. [Componente consumidor](../../apps/web/src/pages/administrativo/curva-abc/components/MercadologicoHierarchyMultiSelect.tsx)

`pnpm test:contracts` usa JWT, controller, serviço, Prisma e SQL reais, com as migrations do PDT e uma tabela VRMaster sintética em outro PostgreSQL descartável. A role ERP possui somente leitura. Os testes conferem integridade, coerções, falhas parciais, repetição e colisão da sequência. A prova cobre HTTP e persistência. A apresentação do seletor e os volumes do ERP instalado têm seus ensaios próprios. [Evidência](../validation/2026-11-17-departments.md)
