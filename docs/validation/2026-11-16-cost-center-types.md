# Contrato dos tipos de rateio — 2026-11-16

Rodada a partir de `1d36b48`, diretamente na `main`, com Node 24.13.0 e pnpm 10.34.9. O OpenAPI de centros de custo passa a incluir cinco operações de tipos de rateio, totalizando dez operações nesse contrato e 43 nos cinco contratos parciais. DTOs, entidades e controller mantêm as descrições junto à implementação; a geração conserva 94 artefatos e registra 103 resumos para 364 rotas.

A execução focal `pnpm --filter ./apps/api exec node --test test/cost-centers-openapi.test.cjs test/cost-center-types.http.cjs` aprovou 11 testes, incluindo nove cenários HTTP e a exportação determinística sem conexões. A suíte usa PostgreSQL 16 descartável, com banco PDT migrado e banco ERP independente, JWT, permissões, Prisma, `PgService` e notificações reais.

| Verificação | Resultado local |
| --- | --- |
| `pnpm validate:api` | Aprovada em 462 segundos, com build, lint, 127 suítes/879 testes unitários e seis testes do generator |
| `pnpm test:contracts` | Repetição completa aprovada, com cinco testes de exportação OpenAPI e 75 testes HTTP; falha inicial descrita abaixo |
| `pnpm validate:foundation` | Aprovada em 78 segundos, com 94 artefatos, links, 11 testes de documentação e sete de política |
| `pnpm validate:web` | Aprovada em 127 segundos, com lint, build, tipos dos exemplos e 108 testes locais |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados, incluindo as dez operações do contrato de centros de custo/rateio |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados, incluindo isolamento das referências no build de produto |
| `pnpm --filter ./apps/api exec nest build` | Aprovado depois de completar os metadados de NULL dos itens no PATCH |

A comparação da AST confirmou a preservação dos corpos dos métodos do controller e dos decorators de validação, transformação, rotas e autorização existentes. `CostCentersService` também coincide com a revisão inicial. As mudanças de produção descrevem contratos Swagger; o comportamento de negócio segue como observado nos testes.

Na primeira execução de `pnpm test:contracts`, simultânea a builds e à suíte unitária, os cinco testes OpenAPI passaram e o HTTP teve 72 aprovações e três falhas contadas pelo runner: dois cenários das sondas de saúde mais seu teste pai. A primeira consulta `ready` retornou `503` em vez de `200`; o cenário seguinte não encontrou o pool Prisma esperado entre as conexões terminadas. Todos os cenários de rateio passaram nessa execução. A repetição isolada `pnpm --filter ./apps/api exec node --test test/health.http.cjs` aprovou os quatro testes. Após encerrar os builds e a suíte unitária, a repetição completa de `pnpm test:contracts` aprovou as cinco exportações e os 75 testes HTTP, sem skips. O resultado identifica sensibilidade da preparação/primeira sondagem sob aquela execução concorrente; não comprova uma causa única nem justifica aumentar o prazo do produto. Os prazos e os testes de saúde foram preservados.

Os cenários confirmam regras percentuais/participação, conversões existentes, nulls históricos, consulta ausente sem corpo, exclusão local e integridade referencial. Há provas de rollback local, cabeçalho ERP sem registro PDT após falha de FK, gravação parcial de itens externos após commit local, conflito ao repetir POST e reconciliação por PATCH depois de remover a causa da falha. Um centro sem correspondência ERP também mantém o item local e recebe sucesso. Esses limites seguem no [contrato](../api/cost-center-types.md) e no [plano](../implementation-plan.md) para avaliação funcional separada.

A fixture ERP cobre somente o SQL desse fluxo; não representa o catálogo completo do VRMaster nem homologa a concorrência da alocação de IDs. Sankhya e envio externo de e-mail são bloqueados. A recuperação de notificação interrompida e a jornada completa da Web não fazem parte desta prova.

Permanecem 29 avisos de lint da API, um da Web e os avisos de tamanho de chunks Vite. Não houve erro de lint nos perfis executados. Evidência local, com dados sintéticos e bancos criados e removidos pelos testes.

[Fontes e geração](../living-documentation.md) · [Validação reproduzível](../testing.md)
