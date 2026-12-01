# Ações por teclado do MultiSelect — 2026-11-18

Rodada a partir de `b5c4a96` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [guia canônico](../components/multi-select.md#teclado-foco-e-limites-atuais) agora distingue o teclado das opções da ativação nativa dos botões de lote, limpeza, carga e retry. O handler do menu entrega Enter/Espaço ao botão auxiliar em foco, sem ativar a opção destacada.

O ensaio anterior à correção falhou nos dois modos porque a ativação por teclado de Carregar mais não disparava a consulta sintética. O handler tratava Enter/Espaço como seleção de opção, inclusive quando o evento vinha de um botão auxiliar. A correção preserva os callbacks e a coordenação de carga existentes.

Dois novos cenários do exemplo vivo verificam seleção/desmarcação em lote e limpeza com Enter e Espaço. Dois adicionais da fixture de estado existente verificam carga, falha/retry e lote remoto por teclado, inline e portal virtualizado. Conferem uma chamada de carga/retry por ativação, seleção sem mudanças durante a carga/falha e preservação do ID sintético ausente das páginas. O portal exercita lote e limpeza por teclado no iframe do exemplo existente.

Os testes usam React, MUI, TanStack Virtual e CSS PDT reais, com páginas novas e rede externa/API bloqueada. O runner apenas muda props ou conclui I/O sintética no protocolo privado já existente; as ações dos botões usam foco e teclado reais. Não foi criada outra fixture ou protocolo.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 35 testes aprovados: 31 cenários e quatro agrupadores, sem skips |
| Lint focal do MultiSelect | Aprovado sem avisos |
| `pnpm docs:generate` | 103 artefatos gerados; referências alteradas apenas nos metadados do MultiSelect e no hash correspondente |
| `pnpm validate:foundation` | 103 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; lote e limpeza conferidos por teclado no iframe |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; documentação fora do produto e imports internos bloqueados |

O lint geral mantém o aviso preexistente de dependência de `useCallback` em `useRestExcTop.ts`; o build mantém o aviso de tamanho dos chunks Vite. O lint focal terminou sem avisos. Os guias passaram na checagem de links e o diff em `git diff --check`.

## Limites

O escopo é o despacho de Enter/Espaço dos botões auxiliares. A navegação e o destaque de opções continuam com o comportamento descrito no guia, incluindo a diferença entre destaque e foco DOM. Coordenação de concorrência, deduplicação, cancelamento e recuperação HTTP permanecem com os consumidores; não há novo lock de requisição ou garantia de processamento único no servidor. Foco ativo, restauração ao desativar e leitor de tela seguem no plano.

API, bancos, apps nativos, dependências, CI e implantação permanecem fora da mudança. As referências de UI são regeneradas a partir dos metadados canônicos.
