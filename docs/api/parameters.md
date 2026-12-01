# Parâmetros da aplicação

O domínio consulta definições existentes e edita seus valores no PostgreSQL próprio. A API de Configuração mantém a resolução; a Web de Parâmetros é o consumidor administrativo. [Controller](../../apps/api/src/config/parameters/parameters.controller.ts) · [Serviço](../../apps/api/src/config/parameters/parameters.service.ts) · [OpenAPI gerado](../references/api/parameters.openapi.json) · [Dicionário das três tabelas](../references/database/configuration.md#publicparameterdefinition)

## Rotas e acesso

| Rota | Contrato atual |
| --- | --- |
| `GET /api/parameters?storeId=...` | `parameters:consultar`; lista definições e valor efetivo, ordenadas por `groupId`/`code` no PostgreSQL |
| `GET /api/parameters/:code?storeId=...` | `parameters:consultar`; retorna `code`, `type`, `scope`, `value` e `source` |
| `PATCH /api/parameters/:code` | `parameters:editar`; grava um valor e retorna a projeção efetiva do escopo gravado com `200` |

Todas exigem JWT de usuário ativo. Consulta e edição são permissões independentes; uma não concede a outra. O usuário zero mantém o bypass administrativo. Os guards consultam códigos ativos sem limitar a operação ao `storeId` da concessão: uma concessão associada a uma loja também permite consultar/editar outra e o escopo global. A [H-09](../human-actions.md#h-09) acompanha a definição do alcance administrativo; esta rodada preserva a política atual.

Não existem POST de definição nem DELETE de valor neste controller. O teste de e-mail é de outro controller e não integra este OpenAPI parcial. A [Web](../../apps/web/src/pages/configuracoes/parameters/services/parametersApi.ts) envia valores como string; seu [hook de listagem](../../apps/web/src/pages/configuracoes/parameters/hooks/useParameters.ts) descarta respostas antigas ao trocar a loja. A prova desta rodada cobre HTTP, não a tela ou os efeitos dos serviços consumidores.

## Resolução e ausência

`ParameterDefinition` identifica código sensível a maiúsculas, tipo, escopo e grupo opcional. `ParameterGroup` organiza a apresentação. `ParameterValue.value` é texto bruto; a unicidade é por definição e `tenantKey`, que recebe `GLOBAL` ou `STORE:<id>`. `storeId` é o vínculo físico opcional com a loja. Não há CHECK físico que alinhe esses campos ao escopo da definição.

A leitura procura `STORE:<id>` quando o ID convertido é truthy, depois `GLOBAL`. Não aplica as restrições de gravação de `scope`: um valor global legado de definição STORE pode servir de fallback; um override legado de definição GLOBAL pode ser escolhido. A listagem inclui grupo/código e nome de grupo anuláveis. Sem valor aplicável, retorna `value=null` e `source=null`; a consulta individual retorna `404`. JSON cujo valor é null tem `source=GLOBAL` ou `STORE`, distinguindo-o da ausência.

Na query, o controller usa `Number(storeId)` sem DTO nem validação de existência. Zero, vazio, texto inválido e códigos de query repetidos que se tornam NaN usam fallback global. IDs negativos/fracionários são aceitos na consulta; um ID sem override também cai no global. No body do PATCH, `storeId` precisa ser inteiro JSON e não é convertido de string.

Excluir uma loja aplica `ON DELETE SET NULL` no vínculo físico, sem reescrever `tenantKey`. Um override pode continuar sendo retornado ao consultar o ID antigo, ainda com `source=STORE`. A prova usa apenas uma loja sintética para conferir esse efeito; não altera a FK ou limpa registros instalados.

## Tipos e escrita

O PATCH recebe `{ "value": "texto obrigatório", "storeId": 9101 }`. Sem `storeId` ou com null, grava GLOBAL. Definições GLOBAL recusam loja e STORE a exigem; BOTH aceita ambos. O DTO admite zero/negativos se a loja correspondente existir, embora a query com zero faça fallback global. Campos extras são descartados.

| Tipo | Persistência e resposta atuais |
| --- | --- |
| STRING | Preserva texto, sem trim geral |
| INT | Usa `Number` e exige inteiro; normaliza notação científica, zeros e espaços. Uma string só de espaços torna-se zero. Retorna número JavaScript |
| BOOL | Aceita `true`, `false`, `1` ou `0`, sem distinguir caixa e com trim; armazena e retorna **string** `"true"`/`"false"` |
| DECIMAL | Preserva texto; não valida decimal nem converte em número |
| JSON | Exige texto JSON válido; persiste o texto e retorna objeto, array ou escalar, inclusive null |

O upsert atualiza só o valor da chave escolhida. Repetição sequencial não duplica a linha e gravação global preserva os overrides. O serviço não cria a definição. Esta prova não garante ausência de conflito entre escritores simultâneos nem preservação exata de inteiros além da precisão de `Number`.

## Segredos e falhas

O [serviço](../../apps/api/src/config/parameters/parameters.service.ts) reconhece somente `SMTP_PASSWORD` e `WEATHER_API_KEY` como secretos. GET/listagem/PATCH retornam `********` quando o texto bruto não está vazio e `""` quando vazio. Enviar a máscara, com espaços externos opcionais, preserva o registro **do escopo escolhido**; se só existe o fallback de outro escopo, retorna `400`. O serviço interno `getRawEffectiveByCode` entrega o valor bruto ao backend; não há rota raw neste controller.

O mascaramento não criptografa a coluna nem cobre automaticamente outras credenciais ou campos dentro de JSON. A classificação `RESTRICTED` do dicionário permanece. Qualquer ampliação precisa revisar os consumidores internos e a forma de editar/limpar a configuração. Não copie valores de parâmetros, tokens ou respostas reais para documentação, testes ou logs.

JWT ausente/inválido/inativo recebe `401`; falta de concessão ativa, `403`; código/valor efetivo inexistente, `404`. Body inválido, escopo incompatível, máscara sem registro e conversão recusada recebem `400`. Loja inexistente falha por FK com `400`. JSON legado inválido pode tornar a consulta individual e a listagem inteira `500`, sem reescrever o banco. Uma gravação recusada pelo PostgreSQL mantém o valor anterior e permite retry explícito após remover a causa.

`pnpm test:contracts` inclui exportação determinística sem conexões e onze cenários HTTP com autenticação, guards, Prisma e PostgreSQL 16 reais. O ensaio usa apenas parâmetros/segredos sintéticos, compara persistência e injeta uma falha SQL. Não acessa provedores de e-mail/clima/ERP, configurações reais ou aparelhos. [Evidência](../validation/2026-11-18-parameters.md) · [Próximas avaliações](../implementation-plan.md#próximos-incrementos-de-documentação)
