# Comparativo de vendas por centro de custo

A Gestão a Vista consulta `GET /api/cost-center-comparative` com JWT e `cost-center-comparative:consultar`. A resposta `200` é uma lista de vendas e indicadores por centro de custo e departamento. A consulta usa `PgService` e as tabelas `venda`, `produto` e `mercadologico` do VRMaster. [OpenAPI](../references/api/cost-center-comparative.openapi.json) · [Controller](../../apps/api/src/adm/cost-center-comparative/cost-center-comparative.controller.ts) · [Serviço](../../apps/api/src/adm/cost-center-comparative/cost-center-comparative.service.ts)

## Filtros e acesso

| Query obrigatória | Uso |
| --- | --- |
| `storeId` | Lista de números em parâmetros repetidos ou separados por vírgulas, como `storeId=1&storeId=2` ou `storeId=1,2` |
| `initialDate` | Data inicial, enviada pela Web como `YYYY-MM-DD` |
| `finalDate` | Data final, enviada pela Web como `YYYY-MM-DD` |
| `mode` | `range` ou `month`. O DTO converte para minúsculas. |

O guard verifica a existência da permissão ativa para o usuário. O serviço aplica as lojas informadas na query. A consulta atual aceita uma loja mesmo quando a concessão do operador está associada a outra loja, e pode consultar IDs sem cadastro no PDT. O seletor Web oferece as lojas permitidas ao usuário. A autorização efetiva da API e a seleção visual precisam ser avaliadas juntas ao evoluir o escopo. [Guard](../../apps/api/src/auth/guards/permissions.guard.ts) · [Tela](../../apps/web/src/pages/administrativo/gestao-a-vista/GestaoaVistaPage.tsx)

A validação exige array não vazio de números, datas ISO e modo conhecido. A forma canônica das datas é `YYYY-MM-DD`, usada na decomposição de ano, mês e dia do serviço. A conversão de `storeId=` resulta no array `[0]`. Lojas repetidas têm o mesmo efeito de uma ocorrência no filtro SQL. Os campos extras são descartados pelo pipe global. A Web envia as lojas separadas por vírgulas. [DTO](../../apps/api/src/adm/cost-center-comparative/dto/cost-center-comparative.query.dto.ts) · [Cliente Web](../../apps/web/src/pages/administrativo/gestao-a-vista/hooks/useGestaoaVista.tsx)

## Períodos

Em `range`, o intervalo atual usa as duas datas inclusivas. O SQL aceita vendas desde a meia-noite inicial até antes da meia-noite seguinte ao fim. A largura em meses é a diferença de mês/ano entre as duas datas. O intervalo anterior desloca ambas as datas em `largura + 1` meses, e o intervalo anual desloca ambas em 12 meses. De novembro a dezembro, por exemplo, o anterior vai de setembro a outubro.

O deslocamento usa o calendário JavaScript e preserva seu transbordamento. Em um intervalo de um dia em 31/03/2020, a comparação anterior consulta 02/03/2020 porque fevereiro de 2020 tem 29 dias. Datas finais anteriores às iniciais são aceitas e podem produzir uma lista vazia.

Em `month`, `initialDate` seleciona o mês completo, comparado com o mês anterior completo e o mesmo mês do ano anterior. `finalDate` continua obrigatória no DTO. A consulta considera o calendário do mês inicial, incluindo o dia 29 em fevereiro bissexto.

## Agrupamento e indicadores

O centro vem do mercadológico de nível 1. Um vínculo nulo vira centro `0`. Os centros `3`, `8`, `9` e `11` usam o departamento e a descrição de nível 2. Os demais usam o nível 1. O SQL exige correspondência de produto e mercadológico e soma `venda.valortotal`. A resposta é ordenada pelo centro, com a ordem interna dos departamentos determinada pelo banco.

A correspondência entre períodos usa centro, ID e descrição de departamento. A resposta contém as chaves presentes no período atual. Um departamento que teve vendas somente no ano anterior participa do total anual usado no denominador.

| Campo | Cálculo |
| --- | --- |
| `saleValue` | Venda atual da chave |
| `saleValuePastPeriodData`, `saleValuePastYearPeriodData` | Venda correspondente no período anterior e no ano anterior, com zero quando ausente |
| `percMA`, `percAA` | `(atual / anterior - 1) * 100`. Com base zero, o serviço retorna zero. |
| `part`, `partLastYear` | Participação no total atual e anual. Com total zero, retorna zero. |
| `tendencia` | Em `month`, venda do mês. Em `range`, `venda / dia da data final * dias daquele mês`. |

Os valores numéricos seguem o parser de `numeric` do `PgService` e os cálculos JavaScript. O serviço retorna os resultados sem arredondamento monetário. A Web formata as linhas e recalcula indicadores dos totais agrupados. [Tabela Web](../../apps/web/src/pages/administrativo/gestao-a-vista/components/GestaoaVistaTable.tsx)

## Erros e verificação

JWT ausente, inválido ou de usuário inativo retorna `401`, permissão insuficiente retorna `403` e query recusada pelo DTO retorna `400`. Uma falha SQL retorna `500` com a mensagem `Failed to retrieve cost center sales data. Please try again later.`.

`pnpm test:contracts` usa autenticação, guards, serviço e SQL reais com as migrations do PDT e um ERP mínimo descartável em PostgreSQL 16. A role externa possui somente leitura. O ensaio confere os indicadores, os limites de data e loja, os casos de calendário, os erros e a ausência de alterações nas tabelas consultadas. A homologação de volumes e relacionamentos do VRMaster instalado exige um ambiente representativo. [Evidência](../validation/2026-11-17-cost-center-comparative.md)
