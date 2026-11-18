# Foco no retorno à grade do GridForm — 2026-11-18

Rodada a partir de `49437f6` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [guia canônico](../components/grid-form.md#formulário-e-permissões) registra o fallback de foco na região nomeada da grade ao cancelar ou voltar após escrita e recarga. Os contratos de CRUD, busca, permissões e tratamento de erros permanecem os mesmos.

O ensaio anterior à correção falhou nos dois novos cenários que esperam foco na grade após cancelar ou gravar. Os três cenários anteriores de abertura e o novo cenário de foco externo durante I/O passaram. A mudança reaproveita o efeito de transição por modo: registra o foco da saída e escolhe a ref da região montada, sem temporizador ou query global de controles.

O retorno só pede foco se ele estava no formulário, no body ou sem elemento conectado. Foco externo do usuário/consumidor é preservado antes de cancelar, durante a escrita/recarga e após montar a grade. A região “Grade: título” usa `tabIndex=-1`, foco visível e Tab nativo para seus controles. Não seleciona uma linha, não tenta recuperar um botão removido e não pede foco na montagem inicial da grade.

## Prova de comportamento

- Cancelamento de criação, edição e montagem direta em formulário, seguido de região da grade e Tab na busca; foco externo escolhido pelo consumidor prevalece e não há mutações.
- Criação e edição aguardam escrita e recarga antes do retorno. Uma escrita recusada mantém o formulário/valores e permite retry explícito, com contagem de tentativas e efeitos.
- Um controle externo focado durante cada fase pendente mantém foco e recebe digitação depois do retorno.

Os três cenários ampliam a fixture de foco existente, com Promises sintéticas concluídas/rejeitadas pelo runner. O protocolo privado não altera foco; ações e navegação usam cliques/teclas reais. O exemplo vivo e o portal também verificam cancelar, foco na grade e Tab na busca dentro do iframe. Os testes usam React, MUI e CSS PDT reais, página nova por cenário e rede externa/API bloqueada. A fixture continua tipada e fora do produto/portal.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Ensaio focal anterior à correção | Dois novos cenários falharam no retorno à grade; quatro cenários passaram |
| Lint focal do GridForm e da fixture | Aprovado sem avisos |
| `pnpm test:components` | Tipos e 49 testes aprovados: 44 cenários e cinco agrupadores, sem skips |
| `pnpm docs:generate` | 103 artefatos gerados; referências alteradas apenas nos metadados Web do GridForm e no hash correspondente |
| `pnpm validate:foundation` | 103 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; cancelamento, foco na grade e Tab na busca conferidos no iframe |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; documentação e fixtures fora do produto, com imports internos bloqueados |

São 23 cenários dos oito exemplos vivos e 21 das fixtures privadas existentes. O lint geral mantém o aviso preexistente de dependência de `useCallback` em `useRestExcTop.ts`; o build mantém o aviso de tamanho dos chunks Vite. O lint focal terminou sem avisos. O diff passou em `git diff --check`. Nenhuma CI remota, publicação ou operação de produção foi executada.

## Limites e continuidade

A política é um fallback na região da própria instância. Não define o campo seguinte do domínio ou restauração por registro. Foco após exclusão/reconsulta ou perda do gate e leitores de tela continuam no [plano](../implementation-plan.md#próximos-incrementos-de-documentação).

O tratamento legado de recarga é preservado: `load` registra a falha sem relançá-la e a escrita concluída ainda pode voltar à grade com erro de consulta. Os ensaios de foco não certificam autorização HTTP, recuperação/idempotência no backend ou todas as composições de formulário.

API, bancos, apps nativos, dependências, CI e implantação ficam fora desta mudança. A referência de UI é regenerada dos metadados canônicos, preservando as evidências históricas anteriores.
