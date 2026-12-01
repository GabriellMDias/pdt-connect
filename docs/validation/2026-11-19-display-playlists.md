# Playlists associadas ao Display — 2026-11-19

Rodada a partir de `62390b0` na `main`, com Node 24.13.0 e pnpm 10.34.9. O OpenAPI vem dos decorators do controller, os tipos de resposta registram o JSON efetivo e o dicionário descreve a regra de cada coluna. [Contrato](../api/display-playlists.md)

## Evidência

A fixture usa PostgreSQL 16, migrations, Prisma, login, guards e a configuração HTTP real. O arquivo de mídia é representado por um registro sintético. Seis cenários exercitam os seguintes pontos.

1. Permissões distintas de consulta e edição, UUID inválido, Display ausente e listagem sem fuso.
2. Posições de criação, atividade por padrão, ordenação de dias, playlist vazia, contagem de itens repetidos e soma de bytes por mídia distinta. Vínculo duplicado recebe `409`.
3. Os três tipos de agenda, calendário inválido, fuso ausente, substituição da regra e ativação separada.
4. Reordenação completa, inclusive inativos, compactação de lacunas e recusa de um conjunto incompleto ou de outra tela.
5. Desvinculação isolada e rollback de posição, vínculo e revisões após erro induzido no PostgreSQL. Playlists, itens e mídias permanecem disponíveis.
6. Duas associações concorrentes ao mesmo Display resultam em posições únicas e dois incrementos de cada revisão.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Contrato focal | Oito testes aprovados. Inclui exportação, seis cenários HTTP e o agrupador |
| `pnpm --filter ./apps/api run test:display-playlists` | Sete suítes Jest com 37 testes e seis testes PGlite aprovados |
| Agenda do PDT Display em `src/content/schedule.test.ts` | Sete testes aprovados, incluindo contorno de meia-noite, fuso, vigência e ordem |
| Lint focal da API | Cinco arquivos aprovados com zero avisos |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 108 referências, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 19 testes OpenAPI e 221 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 19 contratos e 119 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. Build de produto exclui portal e referências e rejeita imports internos |

O inventário manteve 63 controllers, 365 rotas e 211 DTOs, com 179 resumos de operação.

A primeira execução do portal esperava ver o campo `assignmentIds` dentro do corpo da operação. A asserção passou a verificar a referência ao DTO que o portal exibe, e a repetição passou. O lint geral da API manteve 27 avisos fora dos arquivos alterados. Os resultados se referem ao ambiente local.

## Limites

A fixture verifica um par de associações concorrentes e uma falha na atualização de revisão. Edição concorrente fora desse controller, execução em TV e entrega dos arquivos ficam nas provas dos respectivos fluxos. O plano acompanha a extensão para o catálogo de mídia. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação) · [Operação da TV](../applications/display/content-continuity.md)

Uma sonda sintética gravou `9007199254740993` bytes em uma mídia. O PostgreSQL retornou o inteiro exato ao consultar a coluna como texto. A leitura pelo Prisma e a resposta do controller devolveram `9007199254740992`. Esse tamanho por arquivo excede o maior inteiro seguro aceito pela configuração de upload. O cenário permanente usa tamanho dentro da faixa de upload e comprova a deduplicação, sem assumir precisão para registros fora dessa faixa.
