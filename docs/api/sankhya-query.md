# Executor SQL Sankhya

`POST /api/snk-api/execute-query` recebe `{ "sql": "..." }`, abre uma sessão Sankhya e retorna o resultado com HTTP `201`. A rota atual aceita chamadas sem JWT e encaminha o texto usando as credenciais globais da integração. [OpenAPI](../references/api/snk-api.openapi.json) · [Controller](../../apps/api/src/snk-api/snk-api.controller.ts)

## Acesso e entrada

O DTO exige uma string de pelo menos cinco caracteres. O texto conserva espaços e campos extras do body são descartados. Cinco espaços passam na validação. O serviço encaminha inclusive comandos diferentes de SELECT e o alcance executável depende do usuário configurado no Sankhya. O ensaio desse comportamento usa somente o servidor sintético, que registra o texto sem executá-lo. [DTO](../../apps/api/src/snk-api/dto/execute-query.dto.ts) · [Decisão de acesso H-07](../human-actions.md#h-07)

Os parâmetros `sankhya.base_url`, `sankhya.port`, `sankhya.username` e `sankhya.password` são resolvidos sem loja. O endpoint usa protocolo, hostname e porta da configuração, com caminho `/mge/service.sbr?outputType=json`. O [adapter](../../apps/api/src/snk-api/snk-api.service.ts) lê usuário e senha internamente por `getRawEffectiveByCode` e remove espaços externos antes do login. As [respostas administrativas](parameters.md#segredos-e-falhas) mascaram a senha.

## Sessão do provedor

Cada execução faz login em `MobileLoginSP.login`, consulta `DbExplorerSP.executeQuery` e tenta logout em `MobileLoginSP.logout`. O login envia `KEEPCONNECTED=N`. O `JSESSIONID` vindo de Set-Cookie tem precedência sobre o valor no body. O fallback aceita string ou objeto `{ "$": "..." }`.

A consulta usa o cookie da sessão e prazo configurado de 30 segundos. O logout usa sete segundos e sua falha é absorvida. O login usa a configuração do HttpService, cujo módulo atual não define prazo próprio. A tentativa de logout ocorre depois de uma consulta aceita ou interrompida, desde que o login tenha fornecido uma sessão. Os testes de transporte induzem desconexão no provedor sintético.

O serviço lê o campo `status` do body como texto e exige `"1"` para sucesso. A resposta HTTP do provedor é aceita pelo Axios para inspeção do body. Assim, um body com sucesso em HTTP `503` pode produzir `201` na API.

## Resposta e conversão

| Campo | Conteúdo |
| --- | --- |
| `meta` | Metadados de coluna da origem, ordenados por `order` durante a conversão |
| `rows` | Matriz original enviada pelo provedor |
| `objects` | Objetos com as colunas nomeadas e valores convertidos |
| `timeQuery`, `timeResultSet` | Valores de tempo da origem, presentes quando fornecidos |

Metadados e linhas ausentes resultam em arrays vazios. As chaves de `objects` dependem da consulta. O mapper associa cada posição da linha à coluna ordenada. Valor nulo ou posição ausente vira `null`.

| `userType` | Conversão |
| --- | --- |
| `S`, `H` | String |
| `I` | Verifica conversão numérica e aplica `parseInt`. O exemplo `"12.75"` resulta em `12`. |
| `F` | Verifica conversão numérica e aplica `parseFloat` |
| `D`, `T` | Converte uma data válida em Date, serializada como string ISO. Valor inválido conserva sua representação textual. |
| Outros | Preserva o valor da origem, inclusive objetos e arrays |

Conversões numéricas inválidas e valores não finitos serializados podem resultar em `null`. Nomes de coluna repetidos sobrescrevem o valor anterior na mesma chave do objeto. `executeQueryTyped<T>()`, usado pelas importações de centros de custo, retorna somente `objects`. O tipo genérico TypeScript não acrescenta validação de conteúdo. [Importações ERP](cost-center-imports.md)

As respostas ordinárias do ensaio omitem usuário, senha e cookies do transporte. O conteúdo de uma consulta e as mensagens do provedor seguem seus caminhos próprios e exigem revisão de dados e acesso. O executor usa o resultado dinâmico da origem.

## Erros e verificação

| Condição | Resposta |
| --- | --- |
| Body inválido ou credencial configurada vazia | `400` antes da chamada ao provedor |
| Parâmetro ou valor global ausente | `404` |
| Login recusado | `401`, com a mensagem do provedor ou mensagem padrão |
| Login aceito sem identificador de sessão | `500` |
| Consulta recusada ou burst limit | `400`. A recusa usa a mensagem, o código do provedor ou o texto padrão. |
| Falha de transporte ou formato de resultado incompatível com o mapper | `500` |

`pnpm test:contracts` exercita controller, DTO, serviço de parâmetros, Prisma e adapter HTTP reais. O PostgreSQL mantém somente a configuração sintética e o servidor Sankhya está em loopback. A mesma fixture do provedor atende os ensaios de importação de centros de custo. A compatibilidade com uma versão instalada e o alcance do usuário de integração exigem homologação representativa. [Evidência](../validation/2026-11-17-sankhya-query.md)
