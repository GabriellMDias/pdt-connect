# Comparativo de vendas por centro de custo — 2026-11-17

Rodada a partir de `2ad7be0` na `main`, com Node 24.13.0 e pnpm 10.34.9. O comparativo da Gestão a Vista passa a ter OpenAPI gerado com filtros, campos numéricos, permissão e erros. Excluídos os decorators Swagger, a comparação da AST confirmou as mesmas declarações do controller e da entidade de resposta da base. [Contrato](../api/cost-center-comparative.md)

O ensaio executa as migrations do PDT e cria um segundo PostgreSQL 16 com as três tabelas mínimas usadas pelo SQL do serviço. Login, JWT, guards, serviço, consultas parametrizadas e parser numérico são reais. A role ERP possui somente leitura.

Os nove cenários HTTP cobrem validação e coerção, lojas selecionadas, limites inclusivos de data, exclusão de produtos sem correspondência, agrupamento de nível 1 e 2, bases zero e departamentos históricos. As provas de calendário incluem mês completo bissexto, intervalo de vários meses e transbordamento de 31/03 para 02/03. A comparação das tabelas antes e depois das consultas confirma a preservação dos registros. A retirada temporária do SELECT confirma o erro HTTP e a recuperação após restaurar a permissão.

Uma concessão associada à loja 9201 permite consultar a 9202 na implementação atual. A fixture registra esse comportamento e a H-06 acompanha a decisão do alcance esperado. [Ações humanas](../human-actions.md#h-06)

| Verificação | Resultado local |
| --- | --- |
| Exportação e HTTP focados em comparativo | 11 testes aprovados, incluindo os nove cenários HTTP |
| `pnpm docs:generate` | 97 artefatos gerados e 125 resumos `ApiOperation` no inventário de 364 rotas |
| `pnpm test:contracts` | Oito testes de exportação e 117 testes HTTP aprovados |
| `pnpm build:api` e lint dos arquivos TypeScript alterados | Aprovados |
| `pnpm validate:foundation` | 97 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build e 108 testes aprovados. Um aviso preexistente de dependência de `useCallback` |
| `test:documentation` e `test:documentation:build` no app Web | Cinco testes de navegador e três testes de isolamento do build aprovados |

O primeiro teste de navegador buscou um campo da entidade dentro da operação. O portal exibe ali a referência ao modelo e mantém os campos no painel de schemas. O teste foi ajustado para abrir esse painel.

A prova usa um ERP sintético mínimo e a leitura HTTP. A renderização da Gestão a Vista e o volume do VRMaster instalado dependem dos ensaios dos respectivos ambientes.
