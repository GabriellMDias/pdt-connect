# Cadastro do Resultado Diário

O cadastro grava a definição das linhas no PostgreSQL do PDT. A consulta de opções lê DREs e contas no VRMaster. A apuração, a consolidação e o detalhamento consomem as configurações gravadas. [OpenAPI](../references/api/daily-result-config.openapi.json) · [Dicionário](../references/database/finance.md#publicdailyresultlineconfig) · [Fluxo na Web](../features/daily-result.md)

## Operações e acesso

O prefixo é `/api/dre/daily-result-config`. As seis operações exigem JWT e a permissão ativa `dre:configurar-dre`. O cadastro é global e o controller usa a checagem por código do guard. Credencial ausente ou inválida recebe `401`, e falta de concessão recebe `403`.

| Método e caminho | Resultado |
| --- | --- |
| `GET /` | `200` com linhas por `order` e `id` crescentes |
| `GET /vrmaster-dre-options` | `200` com DREs, contagens e contas fiscais |
| `POST /` | `201` com a linha criada |
| `PATCH /:id` | `200` com a linha atualizada |
| `DELETE /:id` | `200` com a linha desativada e oculta |
| `POST /seed-default` | `201` com `count` e `lines` dos padrões restaurados |

## Linhas e validação

Por padrão, a listagem inclui linhas com `active: true`, inclusive as ocultas. Somente `includeInactive=true` em minúsculas inclui as inativas. A criação exige `lineId` único, rótulo, ordem inteira e tipo de fonte. Identificador e rótulo precisam conter texto além dos espaços. A resposta preserva o texto gravado. O padrão é linha ativa e visível, com `bold` e `shade` desabilitados.

| Fonte | Validação específica |
| --- | --- |
| `GROUP` | Pode omitir o formato |
| `DIRECT_FIELD` | Campo suportado e ao menos um DRE ou grupo de conciliação da linha. Os termos usam multiplicador `1` ou `-1` |
| `PARTICIPATION` | Formato `percent`, referências de numerador, denominador e base, e modo de totalização |
| `SUM` | Lista de termos com chave de linha e multiplicador opcional `1` ou `-1` |
| `DRE_VRMASTER` | ID de DRE positivo quando informado |

O PATCH valida a combinação dos valores atuais e recebidos. Campos omitidos ficam como estavam. Quando informado, cada campo JSON substitui seu valor inteiro. `null` limpa campos opcionais conforme a validação da fonte. Por exemplo, um grupo aceita formato nulo e um campo direto precisa manter um objeto `sourceConfig` válido. Por regra do serviço, exceções de contas pertencem a `DIRECT_FIELD` e aceitam apenas códigos inteiros positivos até `2147483647`. [Exceções por linha](../features/daily-result.md#exceções-de-contas-do-vrmaster)

Falha de validação ou chave já existente na checagem do serviço retorna `400`. A restrição de unicidade do banco retorna `409` se o conflito for detectado na gravação. PATCH e DELETE retornam `404` para ID ausente. DELETE grava `active: false` e `visible: false` e mantém os demais campos.

## Opções do VRMaster

O SQL lê `contabilidade.dre`, `contabilidade.dreitem` e `contacontabilfiscal`. Ordena DREs pela ordem configurada, usando o ID na ausência de ordem e como desempate. As contagens somam itens do DRE, referências de conta e referências de grupo. `accounts` contém contas fiscais distintas ordenadas pelo ID, com descrição possivelmente nula. Um DRE sem contas retorna uma lista vazia. Os rótulos são derivados dos códigos de tipo e totalização. Falha de leitura do ERP retorna `500`; o catálogo local usa a conexão PDT.

## Inicialização e restauração explícita

O módulo `daily-result-config` do seed de inicialização cria chaves padrão ausentes e preserva integralmente registros existentes. A ação **Restaurar seed padrão** da Web chama `POST /seed-default`, que atualiza ou cria todas as chaves padrão em uma transação. Registros com chaves próprias permanecem. A resposta contém apenas as linhas padrão, e uma falha cancela a restauração inteira. [Seed de inicialização](../../apps/api/prisma/seed/modules/06-daily-result-config.ts) · [Evidência](../validation/2026-11-19-daily-result-config.md)
